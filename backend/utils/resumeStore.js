/**
 * Resume file + document lifecycle, shared by the Resume Analyzer upload and
 * the "attach a CV" option on the apply form.
 *
 * Rules:
 *  - User.resume always points at the seeker's CURRENT resume.
 *  - Uploading a new CV makes it current. The previous one is only deleted
 *    if no application references it; otherwise it is kept, so a recruiter
 *    can still open the exact CV a candidate applied with.
 */
const { resumeTypes, saveResume, readResume, removeResume } = require("./blobStorage");
const path = require("path");
const Resume = require("../models/Resume");
const User = require("../models/User");
const Application = require("../models/Application");
const { analyzeResume } = require("./resumeAnalyzer");
const { analyzeExperience } = require("./experienceAnalyzer");
const { analyzeResumeWithAI, applyAnalysisToResume } = require("./aiResume");
const { isConfigured } = require("./llm");

// The seeker's current resume (falls back to the newest one for accounts
// created before User.resume was kept in sync).
const getCurrentResume = async (userId) => {
  const user = await User.findById(userId).select("resume");
  if (user?.resume) {
    const current = await Resume.findById(user.resume);
    if (current) return current;
  }
  return Resume.findOne({ user: userId }).sort("-createdAt");
};

const runAnalysis = async (buffer, ext) => {
  try {
    return await analyzeResume(buffer, resumeTypes[ext]);
  } catch (err) {
    console.error("Resume analysis error:", err.message);
    return {
      extractedText: "",
      extractedSkills: [],
      score: 0,
      suggestions: ["Analysis could not be completed automatically - please review manually."],
      experience: undefined,
    };
  }
};

// Deletes a resume (document + file) unless an application still uses it.
const retireResume = async (resume) => {
  if (!resume) return;
  const inUse = await Application.exists({ resume: resume._id });
  if (inUse) return;
  await resume.deleteOne();
  await removeResume(resume);
};

/**
 * Stores a freshly uploaded multer file as the user's current resume,
 * analyzes it, and retires the previous one.
 */
const saveUploadedResume = async (userId, file, { aiInBackground = false } = {}) => {
  const ext = path.extname(file.originalname).toLowerCase().replace(".", "");
  const analysis = await runAnalysis(file.buffer, ext);
  const previous = await getCurrentResume(userId);

  const resume = await saveResume(file, {
    user: userId,
    fileName: file.originalname,
    fileType: ext,
    extractedText: analysis.extractedText,
    extractedSkills: analysis.extractedSkills,
    score: analysis.score,
    suggestions: analysis.suggestions,
    experience: analysis.experience,
    analyzedAt: new Date(),
  });

  await User.findByIdAndUpdate(userId, { resume: resume._id });
  if (previous && String(previous._id) !== String(resume._id)) await retireResume(previous);

  // Uploads that aren't watching a live stream (e.g. the "attach CV" step of
  // applying) still get the full AI analysis, just without waiting for it.
  if (aiInBackground) runAiAnalysis(resume).catch(() => {});

  return resume;
};

/**
 * Runs the LLM analysis on a resume document and saves it. Resolves to the
 * updated document, or null when AI is off / fails (the rule-based result
 * already stored on the document stays in place either way).
 */
const runAiAnalysis = async (resume, { onReview } = {}) => {
  if (!isConfigured() || !resume.extractedText) return null;
  try {
    const ai = await analyzeResumeWithAI(resume.extractedText, { onReview });
    applyAnalysisToResume(resume, ai);
    await resume.save();
    return resume;
  } catch (err) {
    console.error("AI resume analysis failed:", err.message);
    return null;
  }
};

/**
 * Resumes uploaded before experience analysis existed have no `experience`.
 * Compute it from the text we already extracted (no need to re-upload),
 * store it for next time, and return it. `resume` may be a document or a
 * plain object; it needs `_id` and `extractedText` (or `experience`).
 */
const ensureExperience = async (resume) => {
  if (!resume) return null;
  if (resume.experience && resume.experience.source) return resume.experience;
  if (!resume.extractedText) return null;
  const experience = analyzeExperience(resume.extractedText);
  Resume.updateOne({ _id: resume._id }, { experience }).catch(() => {});
  return experience;
};

// Re-runs the analyzer on an existing resume document.
const reanalyze = async (resume) => {
  const buffer = await readResume(resume);
  if (!buffer) return null;
  const analysis = await runAnalysis(buffer, resume.fileType);
  Object.assign(resume, {
    extractedText: analysis.extractedText,
    extractedSkills: analysis.extractedSkills,
    score: analysis.score,
    suggestions: analysis.suggestions,
    experience: analysis.experience,
    analyzedAt: new Date(),
  });
  await resume.save();
  // Upgrade the rule-based result to the AI one when AI is available.
  await runAiAnalysis(resume);
  return resume;
};

module.exports = {
  runAiAnalysis,
  readResume,
  getCurrentResume,
  saveUploadedResume,
  retireResume,
  reanalyze,
  ensureExperience,
};
