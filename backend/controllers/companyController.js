const { saveImage, removeUploadedImage } = require("../utils/blobStorage");
const asyncHandler = require("express-async-handler");
const Company = require("../models/Company");
const User = require("../models/User");
const Job = require("../models/Job");

const COMPANY_SIZES = ["", "1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"];

// Accepts "example.com" or "https://example.com"; rejects anything that isn't
// an http(s) URL (e.g. "javascript:..."), since these are rendered as links
// on public pages.
const cleanUrl = (value, label) => {
  const v = String(value || "").trim();
  if (!v) return "";
  const withProtocol = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withProtocol);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) throw new Error();
    return u.toString();
  } catch (e) {
    const err = new Error(`${label} doesn't look like a valid web address`);
    err.status = 400;
    throw err;
  }
};

// Validates + normalises the editable profile fields. Only fields present in
// the request are returned, so partial updates (e.g. just the logo) keep
// working.
const cleanCompanyBody = (body, res) => {
  const out = {};
  const fail = (msg) => {
    res.status(400);
    throw new Error(msg);
  };
  const text = (k, max) => {
    if (body[k] === undefined) return;
    const v = String(body[k]).trim();
    if (v.length > max) fail(`${k} must be ${max} characters or fewer`);
    out[k] = v;
  };

  text("name", 100);
  text("location", 120);
  text("industry", 80);
  text("tagline", 120);
  text("description", 3000);
  if (out.name !== undefined && !out.name) fail("Company name is required");
  if (out.location !== undefined && !out.location) fail("Company location is required");
  if (out.description !== undefined && out.description.length < 20) fail("Please write a company description of at least 20 characters");

  try {
    if (body.website !== undefined) out.website = cleanUrl(body.website, "Website");
    if (body.linkedin !== undefined) out.linkedin = cleanUrl(body.linkedin, "LinkedIn link");
    if (body.twitter !== undefined) out.twitter = cleanUrl(body.twitter, "X / Twitter link");
    if (body.facebook !== undefined) out.facebook = cleanUrl(body.facebook, "Facebook link");
  } catch (e) {
    fail(e.message);
  }

  if (body.companySize !== undefined) {
    if (!COMPANY_SIZES.includes(body.companySize)) fail("Invalid company size");
    out.companySize = body.companySize;
  }
  if (body.foundedYear !== undefined) {
    if (body.foundedYear === "" || body.foundedYear === null) out.foundedYear = null;
    else {
      const y = Number(body.foundedYear);
      if (!Number.isInteger(y) || y < 1800 || y > new Date().getFullYear()) fail("Founded year must be a real year");
      out.foundedYear = y;
    }
  }
  if (body.benefits !== undefined) {
    if (!Array.isArray(body.benefits)) fail("Benefits must be a list");
    const list = [...new Set(body.benefits.map((b) => String(b).trim()).filter(Boolean))];
    if (list.length > 12) fail("Please list at most 12 benefits");
    if (list.some((b) => b.length > 40)) fail("Each benefit must be 40 characters or fewer");
    out.benefits = list;
  }

  const stringList = (key, label, maxItems, maxLen) => {
    if (body[key] === undefined) return;
    if (!Array.isArray(body[key])) fail(`${label} must be a list`);
    const list = [...new Set(body[key].map((v) => String(v).trim()).filter(Boolean))];
    if (list.length > maxItems) fail(`Please list at most ${maxItems} ${label.toLowerCase()}`);
    if (list.some((v) => v.length > maxLen)) fail(`Each item in ${label.toLowerCase()} must be ${maxLen} characters or fewer`);
    out[key] = list;
  };
  stringList("values", "Values", 8, 60);
  stringList("techStack", "Technologies", 15, 30);

  if (body.teamMembers !== undefined) {
    if (!Array.isArray(body.teamMembers)) fail("Team members must be a list");
    if (body.teamMembers.length > 12) fail("Please list at most 12 team members");
    out.teamMembers = body.teamMembers
      .filter((m) => m && String(m.name || "").trim())
      .map((m) => {
        const name = String(m.name).trim();
        const role = String(m.role || "").trim();
        const bio = String(m.bio || "").trim();
        if (name.length > 60) fail("Team member names must be 60 characters or fewer");
        if (role.length > 80) fail("Team member roles must be 80 characters or fewer");
        if (bio.length > 200) fail("Team member bios must be 200 characters or fewer");
        let linkedin = "";
        try {
          linkedin = cleanUrl(m.linkedin, `${name}'s LinkedIn link`);
        } catch (e) {
          fail(e.message);
        }
        return { name, role, bio, linkedin };
      });
  }
  return out;
};

// @desc    Create a company profile (Recruiter only)
// @route   POST /api/companies
// @access  Private/Recruiter
const createCompany = asyncHandler(async (req, res) => {
  const { name, description, location } = req.body;

  if (!name || !description || !location) {
    res.status(400);
    throw new Error("Company name, description, and location are required");
  }
  const fields = cleanCompanyBody(req.body, res);

  const existing = await Company.findOne({ recruiter: req.user._id });
  if (existing) {
    res.status(400);
    throw new Error("You already have a company profile");
  }

  const company = await Company.create({ ...fields, recruiter: req.user._id });

  await User.findByIdAndUpdate(req.user._id, { company: company._id });

  res.status(201).json({ success: true, message: "Company created successfully", company });
});

// @desc    Update the recruiter's company profile
// @route   PUT /api/companies/:id
// @access  Private/Recruiter
const updateCompany = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id);

  if (!company) {
    res.status(404);
    throw new Error("Company not found");
  }

  if (company.recruiter.toString() !== req.user._id.toString()) {
    res.status(403);
    throw new Error("Not authorized to update this company");
  }

  const fields = cleanCompanyBody(req.body, res);
  Object.assign(company, fields);
  // The logo is only ever set through the upload endpoint (or cleared); never
  // accept an arbitrary URL for it from the form.
  const previousLogo = company.logo;
  if (req.body.logo === "") company.logo = "";

  await company.save();
  if (req.body.logo === "") await removeUploadedImage(previousLogo);
  res.json({ success: true, message: "Company updated successfully", company });
});

const topCounts = (items, limit) => {
  const map = new Map();
  items.forEach((raw) => {
    const label = String(raw || "").trim();
    if (!label) return;
    const key = label.toLowerCase();
    const cur = map.get(key) || { label, count: 0 };
    cur.count += 1;
    map.set(key, cur);
  });
  return [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, limit);
};

// @desc    Get a single company (with its active jobs)
// @route   GET /api/companies/:id
// @access  Public
const getCompany = asyncHandler(async (req, res) => {
  // Only the recruiter's name is public - never their email.
  const company = await Company.findById(req.params.id).populate("recruiter", "name");
  if (!company) {
    res.status(404);
    throw new Error("Company not found");
  }
  const jobs = await Job.find({ company: company._id, isActive: true }).sort("-createdAt");

  // What the company is hiring for, derived from its live jobs so it can
  // never go stale the way hand-written text would.
  const summary = {
    openRoles: jobs.length,
    hiringFor: topCounts(jobs.map((j) => j.title), 8),
    jobTypes: topCounts(jobs.map((j) => j.jobType), 5),
    levels: topCounts(jobs.map((j) => j.experienceLevel), 3),
    locations: topCounts(jobs.map((j) => j.location), 6),
    skillsInDemand: topCounts(jobs.flatMap((j) => j.skillsRequired || []), 12),
    latestPosted: jobs[0]?.createdAt || null,
  };

  res.json({ success: true, company, jobs, summary });
});

// @desc    Get the logged-in recruiter's own company
// @route   GET /api/companies/mine
// @access  Private/Recruiter
const getMyCompany = asyncHandler(async (req, res) => {
  const company = await Company.findOne({ recruiter: req.user._id });
  res.json({ success: true, company });
});

// @desc    List all companies
// @route   GET /api/companies
// @access  Public
const listCompanies = asyncHandler(async (req, res) => {
  // Public listing: only what the cards need (no recruiter id / team data).
  const companies = await Company.find()
    .select("name tagline description location industry logo companySize createdAt")
    .sort("-createdAt");
  res.json({ success: true, count: companies.length, companies });
});

// @desc    Upload / replace the logged-in recruiter's company logo
// @route   POST /api/companies/logo
// @access  Private/Recruiter
const uploadCompanyLogo = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error("No image uploaded, or the file format is unsupported");
  }

  const company = await Company.findOne({ recruiter: req.user._id });
  if (!company) {
    res.status(404);
    throw new Error("Create a company profile before uploading a logo");
  }

  const previousLogo = company.logo;
  await saveImage(company, "logo", req.file);
  await removeUploadedImage(previousLogo);

  res.json({ success: true, message: "Company logo updated", company });
});

module.exports = {
  createCompany,
  updateCompany,
  getCompany,
  getMyCompany,
  listCompanies,
  uploadCompanyLogo,
  cleanCompanyBody,
};
