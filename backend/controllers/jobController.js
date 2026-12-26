const asyncHandler = require("express-async-handler");
const Job = require("../models/Job");
const Company = require("../models/Company");
const User = require("../models/User");
const { matchJobs } = require("../utils/resumeAnalyzer");
const { recommendJobsWithAI } = require("../utils/aiResume");
const { isConfigured } = require("../utils/llm");
const { notifyJobMatches } = require("../utils/notify");
const { removeJobs } = require("../utils/cleanup");
const { getCurrentResume } = require("../utils/resumeStore");
const { containsRegex, escapeRegex, str, CATEGORY_PATTERNS } = require("../utils/text");

const JOB_TYPES = ["Full-time", "Part-time", "Contract", "Internship", "Remote"];
const MAX_PAGE_SIZE = 50;

// Validates and normalises the editable job fields. Only fields present in the
// body are returned, so it works for both create and partial update.
const cleanJobBody = (body, res) => {
  const fail = (msg) => {
    res.status(400);
    throw new Error(msg);
  };
  const out = {};

  const text = (key, label, max) => {
    if (body[key] === undefined) return;
    const v = str(body[key]);
    if (!v) fail(`${label} is required`);
    if (v.length > max) fail(`${label} must be ${max} characters or fewer`);
    out[key] = v;
  };
  text("title", "Job title", 120);
  text("location", "Location", 120);
  text("description", "Job description", 8000);

  if (body.skillsRequired !== undefined) {
    const raw = Array.isArray(body.skillsRequired) ? body.skillsRequired : String(body.skillsRequired).split(",");
    const skills = [...new Set(raw.map((s) => str(s)).filter(Boolean))];
    if (!skills.length) fail("Add at least one required skill");
    if (skills.length > 25) fail("Please list at most 25 skills");
    if (skills.some((s) => s.length > 40)) fail("Each skill must be 40 characters or fewer");
    out.skillsRequired = skills;
  }

  if (body.jobType !== undefined) out.jobType = str(body.jobType);
  if (body.experienceLevel !== undefined) out.experienceLevel = str(body.experienceLevel);

  ["salaryMin", "salaryMax"].forEach((key) => {
    if (body[key] === undefined) return;
    const n = body[key] === "" || body[key] === null ? 0 : Number(body[key]);
    if (!Number.isFinite(n) || n < 0) fail("Salary must be a positive number");
    out[key] = Math.round(n);
  });

  if (body.isActive !== undefined) out.isActive = Boolean(body.isActive);
  return out;
};

const assertSalaryRange = (min, max, res) => {
  if (min > 0 && max > 0 && min > max) {
    res.status(400);
    throw new Error("Minimum salary can't be higher than the maximum salary");
  }
};

// @desc    Recruiter creates a new job (requires an existing company)
// @route   POST /api/jobs
// @access  Private/Recruiter
const createJob = asyncHandler(async (req, res) => {
  const { title, description, location, skillsRequired } = req.body;

  if (!title || !description || !location || !skillsRequired || !skillsRequired.length) {
    res.status(400);
    throw new Error("Title, description, location, and skillsRequired are required");
  }

  const fields = cleanJobBody(req.body, res);
  delete fields.isActive;
  assertSalaryRange(fields.salaryMin || 0, fields.salaryMax || 0, res);

  const company = await Company.findOne({ recruiter: req.user._id });
  if (!company) {
    res.status(400);
    throw new Error("Create a company profile before posting a job");
  }

  const job = await Job.create({ ...fields, company: company._id, recruiter: req.user._id });

  // Tell seekers whose saved alerts match, then everyone whose profile or CV
  // skills fit this job (fire-and-forget: the recruiter shouldn't wait on
  // emails going out).
  notifyJobMatches(job, company.name).catch(() => {});

  res.status(201).json({ success: true, message: "Job posted successfully", job });
});

// @desc    Update a job
// @route   PUT /api/jobs/:id
// @access  Private/Recruiter
const updateJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) {
    res.status(404);
    throw new Error("Job not found");
  }
  if (job.recruiter.toString() !== req.user._id.toString()) {
    res.status(403);
    throw new Error("Not authorized to update this job");
  }

  Object.assign(job, cleanJobBody(req.body, res));
  assertSalaryRange(job.salaryMin, job.salaryMax, res);

  await job.save();
  res.json({ success: true, message: "Job updated successfully", job });
});

// @desc    Delete a job
// @route   DELETE /api/jobs/:id
// @access  Private/Recruiter
const deleteJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) {
    res.status(404);
    throw new Error("Job not found");
  }
  if (job.recruiter.toString() !== req.user._id.toString()) {
    res.status(403);
    throw new Error("Not authorized to delete this job");
  }
  // Keeps the candidates' application history (title/company are stamped
  // onto each application), removes bookmarks and cancels open interviews.
  await removeJobs([job._id]);
  res.json({ success: true, message: "Job deleted successfully" });
});

// @desc    Browse / search jobs with optional filters (title, location, skills, type, category)
// @route   GET /api/jobs
// @access  Public
const searchJobs = asyncHandler(async (req, res) => {
  const title = str(req.query.title, 100);
  const location = str(req.query.location, 100);
  const skills = str(req.query.skills, 300);
  const jobType = str(req.query.jobType);
  const category = str(req.query.category);

  // Clamp paging input: page=0, negative or non-numeric values previously
  // produced a negative skip (a 500 error) or "Infinity" pages.
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, parseInt(req.query.limit, 10) || 10));

  const and = [{ isActive: true }];

  // User input is escaped before it goes into a regex.
  if (title) {
    const re = containsRegex(title);
    and.push({ $or: [{ title: re }, { skillsRequired: re }] });
  }
  if (location) and.push({ location: containsRegex(location) });
  if (JOB_TYPES.includes(jobType)) and.push({ jobType });
  if (skills) {
    const skillList = skills.split(",").map((s) => s.trim()).filter(Boolean);
    if (skillList.length) {
      and.push({ skillsRequired: { $in: skillList.map((s) => new RegExp(`^${escapeRegex(s)}$`, "i")) } });
    }
  }
  if (CATEGORY_PATTERNS[category]) {
    const re = CATEGORY_PATTERNS[category];
    and.push({ $or: [{ title: re }, { skillsRequired: re }] });
  }

  const query = and.length === 1 ? and[0] : { $and: and };

  const [jobs, total] = await Promise.all([
    Job.find(query)
      .populate("company", "name location logo")
      .sort("-createdAt")
      .skip((page - 1) * limit)
      .limit(limit),
    Job.countDocuments(query),
  ]);

  res.json({
    success: true,
    ...(jobs.length ? {} : { message: "No jobs found" }),
    jobs,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

// @desc    Get a single job by ID
// @route   GET /api/jobs/:id
// @access  Public
const getJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id).populate("company", "name location description logo");
  if (!job) {
    res.status(404);
    throw new Error("Job not found");
  }
  // Count the view for analytics - but not the recruiter looking at their own post.
  if (!req.user || req.user._id.toString() !== job.recruiter.toString()) {
    Job.updateOne({ _id: job._id }, { $inc: { views: 1 } }).catch(() => {});
  }
  res.json({ success: true, job });
});

// @desc    Get all jobs posted by the logged-in recruiter
// @route   GET /api/jobs/mine
// @access  Private/Recruiter
const getMyJobs = asyncHandler(async (req, res) => {
  const jobs = await Job.find({ recruiter: req.user._id }).sort("-createdAt");
  res.json({ success: true, count: jobs.length, jobs });
});

// @desc    AI-powered job recommendations based on the seeker's skills / resume
// @route   GET /api/jobs/recommendations
// @access  Private/JobSeeker
// Nothing matched this seeker. Rather than an empty panel, tell them why and
// give them somewhere to go: the newest openings, plus the skills employers
// are actually asking for that they don't list yet.
const noMatchPayload = (activeJobs, seekerSkills) => {
  const have = new Set(seekerSkills.map((s) => String(s).toLowerCase()));

  const demand = new Map();
  activeJobs.forEach((job) => {
    new Set((job.skillsRequired || []).map((s) => String(s).toLowerCase())).forEach((skill) => {
      if (!have.has(skill)) demand.set(skill, (demand.get(skill) || 0) + 1);
    });
  });

  const inDemandSkills = [...demand.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([skill, jobs]) => ({ skill, jobs }));

  const latestJobs = [...activeJobs]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 6);

  return {
    recommendations: [],
    latestJobs,
    inDemandSkills,
    message: activeJobs.length
      ? "No open job currently matches your skills closely enough to recommend. Here's what's newest on the site, and the skills employers are asking for most right now."
      : "There are no active job postings on the site yet. As soon as recruiters start posting, matches will appear here.",
  };
};

const getRecommendations = asyncHandler(async (req, res) => {
  const [user, resume] = await Promise.all([
    User.findById(req.user._id).select("skills"),
    getCurrentResume(req.user._id),
  ]);

  const seekerSkills = [...(user?.skills || []), ...(resume?.extractedSkills || [])];
  const activeJobs = await Job.find({ isActive: true }).populate("company", "name location logo");

  // Nothing to match against yet - this is the only case where asking the
  // seeker to add skills or a CV is the right advice.
  if (!seekerSkills.length) {
    return res.json({
      success: true,
      aiPowered: false,
      needsProfile: true,
      recommendations: [],
      latestJobs: [...activeJobs].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 6),
      message: "Add skills to your profile or upload a CV and we'll start recommending jobs that fit you.",
    });
  }

  // AI ranking first (reads the whole CV, explains each match); the
  // skill-overlap ranking is the fallback if AI is off or errors.
  let ranked = null;
  let aiPowered = false;
  if (resume?.extractedText && isConfigured() && activeJobs.length) {
    try {
      ranked = await recommendJobsWithAI(resume, activeJobs, user?.skills || [], { force: req.query.refresh === "1" });
      aiPowered = true;
    } catch (err) {
      console.error("AI recommendations failed, using rule-based:", err.message);
    }
  }
  if (!ranked) ranked = matchJobs(activeJobs, seekerSkills).slice(0, 10);

  if (!ranked.length) {
    return res.json({ success: true, aiPowered, ...noMatchPayload(activeJobs, seekerSkills) });
  }

  res.json({ success: true, aiPowered, recommendations: ranked });
});

module.exports = {
  createJob,
  updateJob,
  deleteJob,
  searchJobs,
  getJob,
  getMyJobs,
  getRecommendations,
};
