const asyncHandler = require("express-async-handler");
const SavedJob = require("../models/SavedJob");
const JobAlert = require("../models/JobAlert");
const Job = require("../models/Job");

// ---------------- Saved jobs ----------------

// @route GET /api/saved-jobs  - full jobs, newest saved first
const listSavedJobs = asyncHandler(async (req, res) => {
  const saved = await SavedJob.find({ user: req.user._id })
    .sort("-createdAt")
    .populate({ path: "job", populate: { path: "company", select: "name location logo" } });
  // A saved job may have been deleted since - drop those quietly.
  const jobs = saved.filter((s) => s.job).map((s) => s.job);
  res.json({ success: true, count: jobs.length, jobs });
});

// @route GET /api/saved-jobs/ids  - just the ids, so every card can show its heart state
const savedIds = asyncHandler(async (req, res) => {
  const saved = await SavedJob.find({ user: req.user._id }).select("job");
  res.json({ success: true, ids: saved.map((s) => s.job.toString()) });
});

// @route POST /api/saved-jobs/:jobId
const saveJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.jobId).select("_id");
  if (!job) {
    res.status(404);
    throw new Error("Job not found");
  }
  // upsert keeps this idempotent (a double-click can't create duplicates or error out)
  await SavedJob.updateOne({ user: req.user._id, job: job._id }, { $setOnInsert: { user: req.user._id, job: job._id } }, { upsert: true });
  res.status(201).json({ success: true });
});

// @route DELETE /api/saved-jobs/:jobId
const unsaveJob = asyncHandler(async (req, res) => {
  await SavedJob.deleteOne({ user: req.user._id, job: req.params.jobId });
  res.json({ success: true });
});

// ---------------- Job alerts ----------------

const MAX_ALERTS = 5;
const JOB_TYPES = ["", "Full-time", "Part-time", "Contract", "Internship", "Remote"];

// @route GET /api/alerts
const listAlerts = asyncHandler(async (req, res) => {
  const alerts = await JobAlert.find({ user: req.user._id }).sort("-createdAt");
  res.json({ success: true, alerts });
});

// @route POST /api/alerts  { keyword, location, jobType }
const createAlert = asyncHandler(async (req, res) => {
  const keyword = String(req.body.keyword || "").trim().slice(0, 60);
  const location = String(req.body.location || "").trim().slice(0, 60);
  const jobType = JOB_TYPES.includes(req.body.jobType) ? req.body.jobType : "";

  if (!keyword && !location && !jobType) {
    res.status(400);
    throw new Error("Add at least a keyword, a location or a job type for the alert");
  }
  if ((await JobAlert.countDocuments({ user: req.user._id })) >= MAX_ALERTS) {
    res.status(400);
    throw new Error(`You can have up to ${MAX_ALERTS} job alerts. Delete one to add another.`);
  }
  const dup = await JobAlert.findOne({ user: req.user._id, keyword, location, jobType });
  if (dup) {
    res.status(400);
    throw new Error("You already have this alert");
  }
  const alert = await JobAlert.create({ user: req.user._id, keyword, location, jobType });
  res.status(201).json({ success: true, alert });
});

// @route PUT /api/alerts/:id/toggle
const toggleAlert = asyncHandler(async (req, res) => {
  const alert = await JobAlert.findOne({ _id: req.params.id, user: req.user._id });
  if (!alert) {
    res.status(404);
    throw new Error("Alert not found");
  }
  alert.enabled = !alert.enabled;
  await alert.save();
  res.json({ success: true, alert });
});

// @route DELETE /api/alerts/:id
const deleteAlert = asyncHandler(async (req, res) => {
  await JobAlert.deleteOne({ _id: req.params.id, user: req.user._id });
  res.json({ success: true });
});

module.exports = { listSavedJobs, savedIds, saveJob, unsaveJob, listAlerts, createAlert, toggleAlert, deleteAlert };
