const Notification = require("../models/Notification");
const JobAlert = require("../models/JobAlert");
const User = require("../models/User");
const Resume = require("../models/Resume");
const sendEmail = require("./sendEmail");
const { emitToUser } = require("./realtime");

const clientBase = () => (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const emailShell = (heading, bodyHtml, ctaLabel, ctaUrl) => `
  <div style="font-family: sans-serif; max-width: 480px; margin: auto;">
    <h2 style="color:#111;">${escapeHtml(heading)}</h2>
    ${bodyHtml}
    ${ctaUrl ? `<p style="margin:24px 0;"><a href="${ctaUrl}" style="background:#4338ca;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">${escapeHtml(ctaLabel)}</a></p>` : ""}
    <p style="color:#999; font-size:12px; margin-top:24px;">Sent by Aurelius AI.</p>
  </div>`;

/**
 * Create an in-app notification and (optionally) email the user.
 * Always best-effort: a failed notification or email must never break the
 * action that triggered it, so errors are logged and swallowed. Callers
 * should not await it (fire-and-forget) so slow SMTP never delays a response.
 *
 *   notify(userId, { type, title, message, link, email: { subject, html, text, replyTo } })
 */
const notify = async (userId, { type = "system", title, message = "", link = "", email } = {}) => {
  try {
    const notification = await Notification.create({ user: userId, type, title, message, link });
    // Real-time: the bell updates instantly in every open tab.
    emitToUser(userId, "notification:new", notification.toObject());
  } catch (err) {
    console.error("Notification error:", err.message);
  }
  if (email) {
    try {
      const u = await User.findById(userId).select("email isActive");
      if (u?.email && u.isActive !== false) await sendEmail({ to: u.email, ...email });
    } catch (err) {
      console.error("Notification email error:", err.message);
    }
  }
};

// Does a newly posted job match a saved alert?
const jobMatchesAlert = (job, alert) => {
  if (alert.jobType && alert.jobType !== job.jobType) return false;
  if (alert.location && !new RegExp(alert.location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(job.location)) return false;
  if (alert.keyword) {
    const hay = `${job.title} ${(job.skillsRequired || []).join(" ")}`.toLowerCase();
    if (!hay.includes(alert.keyword.toLowerCase())) return false;
  }
  return true;
};

// Called after a job is created: notifies every seeker whose alert matches.
// Returns the set of user ids notified, so the skill matcher below doesn't
// send the same person a second email about the same job.
const notifyMatchingAlerts = async (job, companyName) => {
  const seen = new Set();
  try {
    const alerts = await JobAlert.find({ enabled: true }).populate("user", "role isActive").limit(2000);
    for (const alert of alerts) {
      const uid = alert.user?._id?.toString();
      if (!uid || seen.has(uid)) continue;
      if (alert.user.role !== "jobseeker" || alert.user.isActive === false) continue;
      if (!jobMatchesAlert(job, alert)) continue;
      seen.add(uid);

      const url = `${clientBase()}/jobs/${job._id}`;
      await notify(alert.user._id, {
        type: "alert",
        title: `New job: ${job.title}`,
        message: `${companyName ? companyName + " · " : ""}${job.location} — matches your job alert`,
        link: `/jobs/${job._id}`,
        email: {
          subject: `New job alert: ${job.title}${companyName ? " at " + companyName : ""}`,
          text: `A new job matches your alert: ${job.title}${companyName ? " at " + companyName : ""} (${job.location}).\n\n${url}`,
          html: emailShell(
            "A new job matches your alert",
            `<p><b>${escapeHtml(job.title)}</b>${companyName ? ` at <b>${escapeHtml(companyName)}</b>` : ""}<br/>${escapeHtml(job.location)} · ${escapeHtml(job.jobType || "")}</p>`,
            "View job",
            url
          ),
        },
      });
    }
  } catch (err) {
    console.error("Job alert matching error:", err.message);
  }
  return seen;
};

// ---------------------------------------------------------------------------
// Skill matching
// ---------------------------------------------------------------------------
// A seeker shouldn't have to set up an alert to hear about a job they're
// obviously right for. When a job is posted, every job seeker whose profile
// skills - or the skills our analyzer pulled out of their CV - line up with
// what the job asks for is notified and emailed.

// Enough overlap to be worth interrupting someone: at least two of the job's
// required skills (or its only one), and either a third of everything it asks
// for or four skills outright. That keeps a 20-skill job from emailing anyone
// who happens to know "git".
const MIN_OVERLAP = (matched, total) =>
  matched >= Math.min(2, total) && (matched / total >= 0.3 || matched >= 4);

// Nobody gets spammed and no single job post can blast the whole database -
// note that free SMTP accounts (e.g. Gmail) also cap daily sends.
const MAX_SKILL_MATCHES = 200;

const norm = (s) => String(s || "").trim().toLowerCase();
const exactInsensitive = (s) => new RegExp(`^${String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

const notifySkillMatches = async (job, companyName, skip = new Set()) => {
  try {
    const jobSkills = [...new Set((job.skillsRequired || []).map(norm).filter(Boolean))];
    if (!jobSkills.length) return;

    const jobSkillSet = new Set(jobSkills);
    const patterns = jobSkills.map(exactInsensitive);

    // Two sources of a seeker's skills: what they typed on their profile, and
    // what the resume analyzer found in their CV. Either one can match.
    const [profileMatches, resumeMatches] = await Promise.all([
      User.find({ role: "jobseeker", isActive: true, skills: { $in: patterns } })
        .select("skills")
        .limit(2000),
      Resume.find({ extractedSkills: { $in: patterns } })
        .select("user extractedSkills")
        .sort("-createdAt")
        .limit(2000),
    ]);

    // skills per candidate user id
    const skillsByUser = new Map();
    const add = (userId, skills) => {
      const id = String(userId);
      if (!id || skip.has(id)) return;
      const set = skillsByUser.get(id) || new Set();
      (skills || []).forEach((s) => set.add(norm(s)));
      skillsByUser.set(id, set);
    };
    profileMatches.forEach((u) => add(u._id, u.skills));
    resumeMatches.forEach((r) => add(r.user, r.extractedSkills));
    if (!skillsByUser.size) return;

    // Only users who can actually be emailed, and never the recruiter who
    // posted the job.
    const recruiterId = String(job.recruiter || "");
    const users = await User.find({
      _id: { $in: [...skillsByUser.keys()] },
      role: "jobseeker",
      isActive: true,
      emailVerified: true,
    }).select("_id jobMatchEmails");

    const ranked = users
      .map((u) => {
        const has = skillsByUser.get(String(u._id)) || new Set();
        const matched = jobSkills.filter((s) => has.has(s));
        // Seekers who turned the emails off still get the bell notification.
        return { id: u._id, matched, wantsEmail: u.jobMatchEmails !== false };
      })
      .filter((c) => String(c.id) !== recruiterId && MIN_OVERLAP(c.matched.length, jobSkillSet.size))
      .sort((a, b) => b.matched.length - a.matched.length)
      .slice(0, MAX_SKILL_MATCHES);

    const url = `${clientBase()}/jobs/${job._id}`;
    for (const { id, matched, wantsEmail } of ranked) {
      const list = matched.join(", ");
      await notify(id, {
        type: "alert",
        title: `New job for you: ${job.title}`,
        message: `${companyName ? companyName + " · " : ""}${job.location} — matches your ${list} skill${matched.length > 1 ? "s" : ""}`,
        link: `/jobs/${job._id}`,
        email: !wantsEmail ? undefined : {
          subject: `New ${job.title} job matches your skills${companyName ? " — " + companyName : ""}`,
          text:
            `A new job on Aurelius AI matches your skills (${list}):\n\n` +
            `${job.title}${companyName ? " at " + companyName : ""}\n${job.location}${job.jobType ? " · " + job.jobType : ""}\n\n${url}`,
          html: emailShell(
            "A new job matches your skills",
            `<p><b>${escapeHtml(job.title)}</b>${companyName ? ` at <b>${escapeHtml(companyName)}</b>` : ""}<br/>` +
              `${escapeHtml(job.location)}${job.jobType ? ` · ${escapeHtml(job.jobType)}` : ""}</p>` +
              `<p style="color:#555;">It asks for <b>${escapeHtml(list)}</b>, which is on your profile.</p>`,
            "View job",
            url
          ),
        },
      });
    }
  } catch (err) {
    console.error("Job skill matching error:", err.message);
  }
};

// Everything a newly posted job should trigger: saved alerts first, then
// skill matches for everyone else who fits.
const notifyJobMatches = async (job, companyName) => {
  const alerted = await notifyMatchingAlerts(job, companyName);
  await notifySkillMatches(job, companyName, alerted);
};

module.exports = { notify, notifyMatchingAlerts, notifySkillMatches, notifyJobMatches, clientBase, emailShell, escapeHtml };
