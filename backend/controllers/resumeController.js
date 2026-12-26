const asyncHandler = require("express-async-handler");
const { getCurrentResume, saveUploadedResume, reanalyze, ensureExperience, runAiAnalysis } = require("../utils/resumeStore");
const { refreshExperience } = require("../utils/experienceAnalyzer");
const { isConfigured } = require("../utils/llm");

// The raw extracted text, server file path and cached ranking are internal -
// never send them to the browser.
const shape = (resume, experience) => {
  const { extractedText, filePath, aiRecommendations, ...safe } = resume.toObject();
  return { ...safe, experience: refreshExperience(experience ?? safe.experience) };
};

// @desc    Upload a resume (text extraction + instant rule-based score).
//          The client then calls /analyze/stream for the live AI analysis.
// @route   POST /api/resumes/upload
// @access  Private/JobSeeker
const uploadResume = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error("No resume file uploaded, or the file format is unsupported");
  }

  const resume = await saveUploadedResume(req.user._id, req.file);

  res.status(201).json({
    success: true,
    message: "Resume uploaded",
    aiAvailable: isConfigured(),
    resume: shape(resume),
  });
});

// @desc    Get the logged-in user's resume + AI analysis
// @route   GET /api/resumes/mine
// @access  Private/JobSeeker
const getMyResume = asyncHandler(async (req, res) => {
  const resume = await getCurrentResume(req.user._id);
  if (!resume) {
    return res.json({ success: true, resume: null, message: "No resume uploaded yet" });
  }
  // Older CVs get their experience analysed from the stored text on first view.
  const experience = await ensureExperience(resume);
  res.json({ success: true, aiAvailable: isConfigured(), resume: shape(resume, experience) });
});

// @desc    Re-run analysis on the current resume (non-streaming)
// @route   POST /api/resumes/analyze
// @access  Private/JobSeeker
const reanalyzeResume = asyncHandler(async (req, res) => {
  const resume = await getCurrentResume(req.user._id);
  if (!resume) {
    res.status(404);
    throw new Error("Upload a resume first");
  }

  const updated = await reanalyze(resume);
  if (!updated) {
    res.status(404);
    throw new Error("Your resume file is missing on the server. Please upload it again.");
  }

  res.json({ success: true, message: "Resume re-analyzed", resume: shape(updated) });
});

// @desc    Live AI analysis, streamed token-by-token (Server-Sent Events)
//          events: {type:"token",text} ... then {type:"done",resume,aiUsed}
//          or {type:"error",message}
// @route   POST /api/resumes/analyze/stream
// @access  Private/JobSeeker
const streamAnalysis = asyncHandler(async (req, res) => {
  const resume = await getCurrentResume(req.user._id);
  if (!resume) {
    res.status(404);
    throw new Error("Upload a resume first");
  }

  res.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // tell nginx-style proxies not to buffer
  });
  res.flushHeaders();

  let closed = false;
  res.on("close", () => {
    closed = true;
  });
  const send = (obj) => {
    if (!closed) res.write(`data: ${JSON.stringify(obj)}\n\n`);
  };

  try {
    if (!isConfigured()) {
      send({ type: "done", aiUsed: false, reason: "AI is not configured on the server", resume: shape(resume) });
      return res.end();
    }

    const updated = await runAiAnalysis(resume, { onReview: (text) => send({ type: "token", text }) });
    if (!updated) {
      send({ type: "done", aiUsed: false, reason: "The AI service is unavailable right now - showing the standard analysis.", resume: shape(resume) });
    } else {
      send({ type: "done", aiUsed: true, resume: shape(updated) });
    }
  } catch (err) {
    send({ type: "error", message: err.message || "Analysis failed" });
  }
  res.end();
});

module.exports = { uploadResume, getMyResume, reanalyzeResume, streamAnalysis };
