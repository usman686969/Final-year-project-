const asyncHandler = require("express-async-handler");
const Job = require("../models/Job");
const Application = require("../models/Application");
const Interview = require("../models/Interview");

const DAY = 24 * 60 * 60 * 1000;
const dayKey = (d) => new Date(d).toISOString().slice(0, 10);

// @desc    Recruiter hiring analytics: funnel, per-job performance, trends
// @route   GET /api/analytics/recruiter
// @access  Private/Recruiter
const recruiterAnalytics = asyncHandler(async (req, res) => {
  const jobs = await Job.find({ recruiter: req.user._id }).select("title isActive views createdAt").lean();
  const jobIds = jobs.map((j) => j._id);

  const [applications, interviews] = await Promise.all([
    Application.find({ job: { $in: jobIds } })
      .select("job status createdAt seeker resume")
      .populate("seeker", "skills")
      .populate("resume", "score extractedSkills")
      .lean(),
    Interview.find({ recruiter: req.user._id })
      .populate("job", "title")
      .populate("seeker", "name")
      .lean(),
  ]);

  // ---- Funnel ----
  const interviewedApps = new Set(interviews.filter((i) => i.status !== "Cancelled").map((i) => i.application.toString()));
  const count = (status) => applications.filter((a) => a.status === status).length;
  const funnel = [
    { stage: "Applied", value: applications.length },
    { stage: "Shortlisted", value: applications.filter((a) => ["Shortlisted", "Accepted"].includes(a.status) || interviewedApps.has(a._id.toString())).length },
    { stage: "Interviewing", value: interviewedApps.size },
    { stage: "Hired", value: count("Accepted") },
  ];

  // ---- Per-job table ----
  const perJob = jobs
    .map((job) => {
      const apps = applications.filter((a) => a.job.toString() === job._id.toString());
      const scored = apps.filter((a) => a.resume?.score != null);
      return {
        _id: job._id,
        title: job.title,
        isActive: job.isActive,
        views: job.views || 0,
        applicants: apps.length,
        shortlisted: apps.filter((a) => a.status === "Shortlisted").length,
        accepted: apps.filter((a) => a.status === "Accepted").length,
        // views -> applications; only meaningful once the job has been viewed
        conversion: job.views ? Math.round((apps.length / job.views) * 1000) / 10 : null,
        avgResumeScore: scored.length ? Math.round(scored.reduce((s, a) => s + a.resume.score, 0) / scored.length) : null,
      };
    })
    .sort((a, b) => b.applicants - a.applicants);

  // ---- Applications per day, last 14 days (zero-filled) ----
  const today = new Date();
  const timeline = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(today.getTime() - (13 - i) * DAY);
    return { date: dayKey(d), count: 0 };
  });
  const byDay = new Map(timeline.map((t) => [t.date, t]));
  applications.forEach((a) => {
    const slot = byDay.get(dayKey(a.createdAt));
    if (slot) slot.count += 1;
  });

  // ---- What skills do my applicants have? ----
  const skillCount = new Map();
  applications.forEach((a) => {
    const set = new Set([...(a.seeker?.skills || []), ...(a.resume?.extractedSkills || [])].map((s) => s.toLowerCase()));
    set.forEach((s) => skillCount.set(s, (skillCount.get(s) || 0) + 1));
  });
  const topSkills = [...skillCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([skill, n]) => ({ skill, count: n }));

  const scoredApps = applications.filter((a) => a.resume?.score != null);
  const now = Date.now();

  res.json({
    success: true,
    totals: {
      jobs: jobs.length,
      activeJobs: jobs.filter((j) => j.isActive).length,
      views: jobs.reduce((s, j) => s + (j.views || 0), 0),
      applicants: applications.length,
      hired: count("Accepted"),
      pendingReview: count("Pending"),
      avgResumeScore: scoredApps.length ? Math.round(scoredApps.reduce((s, a) => s + a.resume.score, 0) / scoredApps.length) : null,
      awaitingConfirmation: interviews.filter((i) => i.status === "Proposed").length,
    },
    funnel,
    perJob,
    timeline,
    topSkills,
    upcomingInterviews: interviews
      .filter((i) => i.status === "Confirmed" && i.selectedSlot && new Date(i.selectedSlot).getTime() >= now)
      .sort((a, b) => new Date(a.selectedSlot) - new Date(b.selectedSlot))
      .slice(0, 6)
      .map((i) => ({ _id: i._id, job: i.job?.title, seeker: i.seeker?.name, when: i.selectedSlot, timeZone: i.timeZone, mode: i.mode, location: i.location })),
  });
});

module.exports = { recruiterAnalytics };
