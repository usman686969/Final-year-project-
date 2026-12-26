/**
 * Resume file + document lifecycle, shared by the Resume Analyzer upload and
 * the "attach a CV" option on the apply form.
 *
 * Rules:
 *  - User.resume always points at the seeker's CURRENT resume.
 *  - Uploading a new CV makes it current. The previous one is only deleted
 *    if no application references it; otherwise it is kept, so a recruiter
 *    can still open the exact CV a candidate applied with.
 *  - Files are always located by file name inside uploads/resumes, never by
 *    the absolute path stored at upload time - that path breaks as soon as
 *    the project folder is moved, renamed or deployed elsewhere.
 */
const fs = require("fs");
const path = require("path");
const Resume = require("../models/Resume");
const User = require("../models/User");
const Application = require("../models/Application");
const { analyzeResume } = require("./resumeAnalyzer");
const { analyzeExperience } = require("./experienceAnalyzer");
const { analyzeResumeWithAI, applyAnalysisToResume } = require("./aiResume");
const { isConfigured } = require("./llm");

const RESUME_DIR = path.join(__dirname, "..", "uploads", "resumes");

const MIME_BY_EXT = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

const resumeFilePath = (resume) => path.join(RESUME_DIR, path.basename(String(resume?.filePath || "")));

const removeFile = (filePath) => {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (err) {
    console.error("Could not delete file:", err.message);
  }
};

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

const runAnalysis = async (filePath, ext) => {
  try {
    return await analyzeResume(fs.readFileSync(filePath), MIME_BY_EXT[ext]);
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
  removeFile(resumeFilePath(resume));
  await resume.deleteOne();
};

/**
 * Stores a freshly uploaded multer file as the user's current resume,
 * analyzes it, and retires the previous one.
 */
const saveUploadedResume = async (userId, file, { aiInBackground = false } = {}) => {
  const ext = path.extname(file.originalname).toLowerCase().replace(".", "");
  const analysis = await runAnalysis(file.path, ext);
  const previous = await getCurrentResume(userId);

  const resume = await Resume.create({
    user: userId,
    fileName: file.originalname,
    filePath: path.basename(file.path),
    fileType: ext,
    extractedText: analysis.extractedText,
    extractedSkills: analysis.extractedSkills,
    score: analysis.score,
    suggestions: analysis.suggestions,
    experience: analysis.experience,
    analyzedAt: new Date(),
  });
  // From here on the file belongs to a saved document - the error handler
  // must not clean it up if something later in the request fails.
  file.persisted = true;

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
  const filePath = resumeFilePath(resume);
  if (!fs.existsSync(filePath)) return null;
  const analysis = await runAnalysis(filePath, resume.fileType);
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
  RESUME_DIR,
  resumeFilePath,
  removeFile,
  getCurrentResume,
  saveUploadedResume,
  retireResume,
  reanalyze,
  ensureExperience,
};
