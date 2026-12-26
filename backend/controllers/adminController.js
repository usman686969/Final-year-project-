const asyncHandler = require("express-async-handler");
const User = require("../models/User");
const Company = require("../models/Company");
const Job = require("../models/Job");
const Application = require("../models/Application");
const { removeJobs, removeCompany, removeUser } = require("../utils/cleanup");
const { cleanCompanyBody } = require("./companyController");
const { containsRegex, str } = require("../utils/text");
const { disconnectUser } = require("../utils/realtime");

// @desc    Platform-wide stats for the admin dashboard
// @route   GET /api/admin/stats
// @access  Private/Admin
const getStats = asyncHandler(async (req, res) => {
  const [totalUsers, jobSeekers, recruiters, totalCompanies, totalJobs, activeJobs, totalApplications] =
    await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: "jobseeker" }),
      User.countDocuments({ role: "recruiter" }),
      Company.countDocuments(),
      Job.countDocuments(),
      Job.countDocuments({ isActive: true }),
      Application.countDocuments(),
    ]);

  res.json({
    success: true,
    stats: {
      totalUsers,
      jobSeekers,
      recruiters,
      totalCompanies,
      totalJobs,
      activeJobs,
      totalApplications,
    },
  });
});

// ---------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------

// @desc    List all users (optionally filtered by role or search term)
// @route   GET /api/admin/users
// @access  Private/Admin
const getAllUsers = asyncHandler(async (req, res) => {
  const role = str(req.query.role);
  const search = str(req.query.search, 100);
  const query = {};

  if (["jobseeker", "recruiter", "admin"].includes(role)) {
    query.role = role;
  }
  if (search) {
    // Escaped: a raw RegExp from the query string could throw (500) or be
    // used for a catastrophic-backtracking (ReDoS) attack.
    const re = containsRegex(search);
    query.$or = [{ name: re }, { email: re }];
  }

  const users = await User.find(query).sort("-createdAt");
  res.json({ success: true, count: users.length, users });
});

// @desc    Activate or deactivate a user account
// @route   PUT /api/admin/users/:id/status
// @access  Private/Admin
const toggleUserStatus = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }
  if (user._id.toString() === req.user._id.toString()) {
    res.status(400);
    throw new Error("You can't deactivate your own admin account");
  }

  user.isActive = !user.isActive;
  await user.save();
  // A deactivated account loses its live connection immediately.
  if (!user.isActive) disconnectUser(user._id);

  res.json({
    success: true,
    message: `User ${user.isActive ? "activated" : "deactivated"}`,
    user: user.toSafeObject(),
  });
});

// @desc    Permanently delete a user account
// @route   DELETE /api/admin/users/:id
// @access  Private/Admin
const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }
  if (user._id.toString() === req.user._id.toString()) {
    res.status(400);
    throw new Error("You can't delete your own admin account");
  }

  // Cascades to everything the account owns (company, jobs, applications,
  // resumes, chats, notifications...) so nothing is left orphaned.
  await removeUser(user);
  disconnectUser(user._id);
  res.json({ success: true, message: "User deleted" });
});

// ---------------------------------------------------------------------
// Companies
// ---------------------------------------------------------------------

// @desc    List every company on the platform
// @route   GET /api/admin/companies
// @access  Private/Admin
const getAllCompanies = asyncHandler(async (req, res) => {
  const companies = await Company.find().populate("recruiter", "name email").sort("-createdAt");

  // Attach a live job count per company so the admin table doesn't need N extra requests
  const jobCounts = await Job.aggregate([{ $group: { _id: "$company", count: { $sum: 1 } } }]);
  const countMap = Object.fromEntries(jobCounts.filter((c) => c._id).map((c) => [c._id.toString(), c.count]));

  const withCounts = companies.map((c) => ({
    ...c.toObject(),
    jobCount: countMap[c._id.toString()] || 0,
  }));

  res.json({ success: true, count: withCounts.length, companies: withCounts });
});

// @desc    Admin updates any company's details
// @route   PUT /api/admin/companies/:id
// @access  Private/Admin
const adminUpdateCompany = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id);
  if (!company) {
    res.status(404);
    throw new Error("Company not found");
  }

  // Same validation as the recruiter's own form (lengths, http(s)-only
  // website - a "javascript:" URL here would run on the public company page).
  const allowed = ["name", "description", "location", "website", "industry"];
  const body = Object.fromEntries(allowed.filter((k) => req.body[k] !== undefined).map((k) => [k, req.body[k]]));
  Object.assign(company, cleanCompanyBody(body, res));

  await company.save();
  res.json({ success: true, message: "Company updated", company });
});

// @desc    Admin deletes a company and its job postings
// @route   DELETE /api/admin/companies/:id
// @access  Private/Admin
const adminDeleteCompany = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id);
  if (!company) {
    res.status(404);
    throw new Error("Company not found");
  }

  await removeCompany(company);

  res.json({ success: true, message: "Company and its job postings deleted" });
});

// ---------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------

// @desc    List every job posting on the platform
// @route   GET /api/admin/jobs
// @access  Private/Admin
const getAllJobs = asyncHandler(async (req, res) => {
  const jobs = await Job.find()
    .populate("company", "name location logo")
    .populate("recruiter", "name email")
    .sort("-createdAt");
  res.json({ success: true, count: jobs.length, jobs });
});

// @desc    Admin activates/deactivates any job posting
// @route   PUT /api/admin/jobs/:id/status
// @access  Private/Admin
const adminToggleJobStatus = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) {
    res.status(404);
    throw new Error("Job not found");
  }
  job.isActive = !job.isActive;
  await job.save();
  res.json({ success: true, message: `Job ${job.isActive ? "activated" : "deactivated"}`, job });
});

// @desc    Admin deletes any job posting
// @route   DELETE /api/admin/jobs/:id
// @access  Private/Admin
const adminDeleteJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) {
    res.status(404);
    throw new Error("Job not found");
  }
  // Same behaviour as a recruiter deleting their own job: candidates keep
  // their application history, bookmarks are removed, interviews cancelled.
  await removeJobs([job._id]);
  res.json({ success: true, message: "Job deleted" });
});

module.exports = {
  getStats,
  getAllUsers,
  toggleUserStatus,
  deleteUser,
  getAllCompanies,
  adminUpdateCompany,
  adminDeleteCompany,
  getAllJobs,
  adminToggleJobStatus,
  adminDeleteJob,
};
