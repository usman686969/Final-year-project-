const asyncHandler = require("express-async-handler");
const path = require("path");
const Application = require("../models/Application");
const Job = require("../models/Job");
const Interview = require("../models/Interview");
const User = require("../models/User");
const { notify, escapeHtml } = require("../utils/notify");
const { scoreApplicant } = require("../utils/resumeAnalyzer");
const { scoreApplicantWithAI } = require("../utils/aiResume");
const { isConfigured } = require("../utils/llm");
const { getCurrentResume, saveUploadedResume, readResume, ensureExperience } = require("../utils/resumeStore");
const { experienceFit, refreshExperience } = require("../utils/experienceAnalyzer");
const { ACTIVE_INTERVIEW } = require("../utils/cleanup");
const { str } = require("../utils/text");
const sendEmail = require("../utils/sendEmail");

// Loads an application and verifies the logged-in recruiter owns its job.
// Responds 404 when the job has since been deleted (populate gives null),
// instead of crashing on application.job.recruiter.
const loadOwnedApplication = async (req, res, query) => {
  const application = await query;
  if (!application || !application.job) {
    res.status(404);
    throw new Error("Application not found, or the job has been removed");
  }
  if (String(application.job.recruiter?._id || application.job.recruiter) !== String(req.user._id)) {
    res.status(403);
    throw new Error("Not authorized to access this application");
  }
  return application;
};

// ---------------------------------------------------------------------------
// Applicant ranking
// ---------------------------------------------------------------------------
// When dozens of people apply to one job, "skill match" alone isn't enough to
// pick a hire - a perfect skills match with no relevant experience, a weak CV
// and no cover letter is a riskier hire. The Hire Score blends four signals:
//   50%  skill match against the job's requirements
//   20%  experience fit: years / internships / projects / recency vs the
//        job's experience level (utils/experienceAnalyzer.js)
//   20%  resume quality score (from the resume analyzer)
//   10%  effort shown in the cover letter
// (If the job lists no skills, skill match can't be judged, so that weight
// is redistributed to the other three.)
const WEIGHTS = { skills: 0.5, experience: 0.2, resume: 0.2, cover: 0.1 };
const WEIGHTS_NO_SKILLS = { skills: 0, experience: 0.4, resume: 0.4, cover: 0.2 };

// The last three signals say nothing about whether the candidate suits THIS
// job: experience fit measures how much experience there is, not whether it is
// relevant; resume quality measures how well the CV is written; the cover
// letter only measures effort. Left as a plain sum, a MERN developer applying
// for a sales role would collect ~40 points for free and be labelled a "Good
// fit". So the supporting signals are scaled by how relevant the candidate
// actually is - they can lift a relevant candidate, but never carry an
// irrelevant one.
const relevanceFactor = (fitScore) => 0.4 + 0.6 * (Math.max(0, Math.min(100, fitScore)) / 100);

const coverLetterScore = (text) => {
  const len = (text || "").trim().length;
  if (!len) return 0;
  return len >= 80 ? 100 : 50;
};

const fitLabel = (score) => (score >= 75 ? "Strong fit" : score >= 55 ? "Good fit" : score >= 35 ? "Possible fit" : "Weak fit");

// Applications made before the resume-retention fix can point at a CV that
// was deleted when the candidate later uploaded a new one. For those, fall
// back to the candidate's current resume (flagged so the UI can say so)
// instead of showing "no resume".
// Fields of a resume the recruiter list needs (extractedText only so that
// experience can be computed for CVs analysed before that feature existed;
// it is stripped before the response is sent).
const RESUME_FIELDS = "fileName score extractedSkills experience extractedText";

const withResumeFallback = async (applications) => {
  const objects = applications.map((a) => a.toObject());
  const missing = [...new Set(objects.filter((o) => !o.resume && o.seeker?._id).map((o) => String(o.seeker._id)))];

  const current = await Promise.all(missing.map((id) => getCurrentResume(id)));
  const bySeeker = new Map(missing.map((id, i) => [id, current[i]]));
  const withResume = objects.map((o) => {
    if (o.resume || !o.seeker?._id) return o;
    const r = bySeeker.get(String(o.seeker._id));
    if (!r) return o;
    return {
      ...o,
      resume: { _id: r._id, fileName: r.fileName, score: r.score, extractedSkills: r.extractedSkills, experience: r.experience, extractedText: r.extractedText },
      resumeIsCurrent: true,
    };
  });

  // Make sure every resume has an experience analysis, and never send the
  // full CV text to the browser.
  return Promise.all(
    withResume.map(async (o) => {
      if (!o.resume) return o;
      const experience = await ensureExperience(o.resume);
      const { extractedText, ...resume } = o.resume;
      return { ...o, resume: { ...resume, experience: refreshExperience(experience) } };
    })
  );
};

// ---------------------------------------------------------------------------
// AI fit score (LLM reads the CV against the job). Computed in the background
// when someone applies, and for older applications the first time a recruiter
// opens them. It replaces the keyword "skill match" part of the Hire Score;
// until it exists (or if AI is off) the keyword match is used instead.
// ---------------------------------------------------------------------------
const aiInFlight = new Set();

const runAiMatch = async (applicationId) => {
  const id = String(applicationId);
  if (!isConfigured() || aiInFlight.has(id)) return;
  aiInFlight.add(id);
  try {
    const application = await Application.findById(id)
      .populate("job")
      .populate("seeker", "skills")
      .populate("resume", "extractedText extractedSkills aiAnalysis experience");
    if (!application?.job) return;
    // Fall back to the candidate's current CV if the applied one was retired.
    const resume = application.resume || (application.seeker ? await getCurrentResume(application.seeker._id) : null);
    if (!resume) return;

    const aiMatch = await scoreApplicantWithAI({
      job: application.job,
      resume,
      coverLetter: application.coverLetter,
      userSkills: application.seeker?.skills || [],
    });
    await Application.updateOne({ _id: id }, { aiMatch });
  } catch (err) {
    console.error(`AI applicant score failed for ${id}:`, err.message);
  } finally {
    aiInFlight.delete(id);
  }
};

// Kicks off scoring for a few not-yet-scored applications (fire and forget).
const backfillAiMatches = (applications) => {
  if (!isConfigured()) return;
  applications
    .filter((a) => !a.aiMatch?.score && a.aiMatch?.score !== 0)
    .slice(0, 5)
    .forEach((a) => runAiMatch(a._id).catch(() => {}));
};

const enrichApplications = (applications, jobFor) => {
  const enriched = applications.map((app) => {
    const job = jobFor(app);
    const { matchScore, matchedSkills, missingSkills } = scoreApplicant(
      job,
      app.seeker?.skills || [],
      app.resume?.extractedSkills || []
    );
    const aiFit = typeof app.aiMatch?.score === "number" ? app.aiMatch.score : null;
    const fitScore = aiFit ?? matchScore;
    const resumeScore = app.resume?.score ?? 0;
    const coverScore = coverLetterScore(app.coverLetter);
    const expFit = experienceFit(app.resume?.experience, job?.experienceLevel || "Entry Level");
    const judgedOnFit = aiFit !== null || (job?.skillsRequired || []).length > 0;
    const w = judgedOnFit ? WEIGHTS : WEIGHTS_NO_SKILLS;
    // Supporting signals only count in proportion to how well the candidate
    // fits the role (see relevanceFactor above).
    const relevance = judgedOnFit ? relevanceFactor(fitScore) : 1;
    const support = expFit.score * w.experience + resumeScore * w.resume + coverScore * w.cover;
    const hireScore = Math.round(fitScore * w.skills + support * relevance);
    return {
      ...app,
      matchScore,
      matchedSkills,
      missingSkills,
      aiScore: aiFit,
      hireScore,
      fitLabel: fitLabel(hireScore),
      // < 1 when a weak fit is holding the supporting signals back, so the UI
      // can explain why a polished CV didn't produce a high score.
      relevanceFactor: Math.round(relevance * 100),
      experienceFit: { ...expFit, requiredLevel: job?.experienceLevel || "Entry Level" },
      scoreBreakdown: { skills: fitScore, experience: expFit.score, resume: resumeScore, coverLetter: coverScore },
      scoreWeights: {
        skills: Math.round(w.skills * 100),
        experience: Math.round(w.experience * 100),
        resume: Math.round(w.resume * 100),
        coverLetter: Math.round(w.cover * 100),
      },
    };
  });

  // Rank within each job ("#2 of 24 applicants"), then return best first.
  const byJob = new Map();
  enriched.forEach((a) => {
    const key = (a.job?._id || a.job).toString();
    if (!byJob.has(key)) byJob.set(key, []);
    byJob.get(key).push(a);
  });
  byJob.forEach((list) => {
    list.sort((a, b) => b.hireScore - a.hireScore || new Date(a.createdAt) - new Date(b.createdAt));
    list.forEach((a, i) => {
      a.jobRank = i + 1;
      a.jobApplicants = list.length;
    });
  });

  return enriched.sort((a, b) => b.hireScore - a.hireScore || new Date(b.createdAt) - new Date(a.createdAt));
};

// @desc    Job seeker applies for a job
// @route   POST /api/applications
// @access  Private/JobSeeker
const applyForJob = asyncHandler(async (req, res) => {
  const jobId = str(req.body.jobId);
  const coverLetter = str(req.body.coverLetter);

  if (!jobId) {
    res.status(400);
    throw new Error("jobId is required");
  }

  if (coverLetter.length > 4000) {
    res.status(400);
    throw new Error("Cover letter must be under 4000 characters");
  }

  const job = await Job.findById(jobId).populate("company", "name");
  if (!job || !job.isActive) {
    res.status(404);
    throw new Error("Job not found or no longer active");
  }

  const alreadyApplied = await Application.exists({ job: job._id, seeker: req.user._id });
  if (alreadyApplied) {
    res.status(400);
    throw new Error("You have already applied for this job");
  }

  // A CV attached right here on the apply form becomes the seeker's profile
  // resume (so future applications use it too), exactly like a fresh upload
  // on the Resume Analyzer page. Earlier applications keep the CV they were
  // sent with.
  const resume = req.file
    ? await saveUploadedResume(req.user._id, req.file, { aiInBackground: true })
    : await getCurrentResume(req.user._id);

  if (!resume) {
    res.status(400);
    throw new Error("Attach a CV to apply, or upload one to your profile first");
  }

  let application;
  try {
    application = await Application.create({
      job: job._id,
      seeker: req.user._id,
      resume: resume._id,
      jobTitle: job.title,
      companyName: job.company?.name || "",
      coverLetter,
    });
  } catch (err) {
    // Guards against a race condition (e.g. a fast double-click on Apply)
    // where two requests both pass the check above before either has
    // written to the database â€” the second insert then hits the unique
    // {job, seeker} index and would otherwise surface as a confusing raw
    // "job already exists" error instead of this friendly message.
    if (err.code === 11000) {
      res.status(400);
      throw new Error("You have already applied for this job");
    }
    throw err;
  }

  // Let the recruiter know straight away (in-app; no email per applicant -
  // that would flood a busy recruiter's inbox).
  notify(job.recruiter, {
    type: "application",
    title: `New applicant for ${job.title}`,
    message: `${req.user.name} just applied.`,
    link: "/recruiter/applications",
  }).catch(() => {});

  runAiMatch(application._id).catch(() => {});

  res.status(201).json({ success: true, message: "Application submitted", application });
});

// @desc    Suggest cover letter drafts tailored to a job and the seeker's own skills
// @route   POST /api/applications/cover-letter-suggestions
// @access  Private/JobSeeker
const suggestCoverLetter = asyncHandler(async (req, res) => {
  const jobId = str(req.body.jobId);
  if (!jobId) {
    res.status(400);
    throw new Error("jobId is required");
  }

  const job = await Job.findById(jobId).populate("company", "name");
  if (!job || !job.isActive) {
    res.status(404);
    throw new Error("Job not found or no longer active");
  }

  const me = await User.findById(req.user._id).select("name skills");
  const myResume = await getCurrentResume(req.user._id);
  const { matchedSkills, missingSkills } = scoreApplicant(job, me.skills || [], myResume?.extractedSkills || []);

  const company = job.company?.name || "your company";
  const list = (arr) => (arr.length > 1 ? `${arr.slice(0, -1).join(", ")} and ${arr[arr.length - 1]}` : arr[0] || "");
  const strong = matchedSkills.slice(0, 4);
  const skillLine = strong.length
    ? `My experience with ${list(strong)} lines up closely with what you're looking for.`
    : "I'm a quick learner who builds new skills fast and takes ownership of my work.";
  const growLine = missingSkills.length
    ? ` I'm also keen to deepen my ${list(missingSkills.slice(0, 2))}.`
    : "";
  const sign = `Kind regards,\n${me.name}`;

  // Only claims made are ones backed by the seeker's profile/CV; everything
  // we can't know (projects, results) is left as a clearly marked blank to
  // fill in, so nothing untrue is submitted by accident.
  const suggestions = [
    {
      label: "Professional",
      text:
        `Dear Hiring Manager,\n\n` +
        `I am excited to apply for the ${job.title} position at ${company}. ${skillLine}${growLine}\n\n` +
        `[Add one project or achievement that shows this skill in action, ideally with a result.]\n\n` +
        `I would welcome the chance to discuss how I can contribute to ${company}. Thank you for your time and consideration.\n\n${sign}`,
    },
    {
      label: "Short & direct",
      text:
        `Hello,\n\n` +
        `I'd like to be considered for the ${job.title} role at ${company}. ${skillLine}\n\n` +
        `My CV is attached â€” I'd be glad to talk whenever suits you.\n\n${sign}`,
    },
    {
      label: "Enthusiastic",
      text:
        `Hi there,\n\n` +
        `${job.title} at ${company} is exactly the kind of role I've been looking for, and I'd love to be part of the team. ${skillLine}${growLine}\n\n` +
        `[Say in one sentence why this company or role excites you.]\n\n` +
        `Thank you for reading â€” I'd be thrilled to chat further.\n\n${sign}`,
    },
  ];

  const tips = [];
  if (!matchedSkills.length) tips.push("None of your saved skills match this job yet â€” add relevant skills to your profile, or mention related experience in your own words.");
  if (missingSkills.length) tips.push(`This job also asks for ${list(missingSkills.slice(0, 3))}. If you have any experience with these, mention it.`);
  tips.push("Replace the [bracketed] lines with something specific to you â€” real examples are what recruiters remember.");
  tips.push("Keep it under 200 words; recruiters skim.");

  res.json({ success: true, matchedSkills, missingSkills, suggestions, tips });
});

// @desc    Get logged-in job seeker's applications
// @route   GET /api/applications/mine
// @access  Private/JobSeeker
const getMyApplications = asyncHandler(async (req, res) => {
  const applications = await Application.find({ seeker: req.user._id })
    .populate({
      path: "job",
      select: "title location jobType company",
      populate: { path: "company", select: "name logo" },
    })
    .sort("-createdAt");

  // If the employer deleted the job, populate gives null; fall back to the
  // title/company saved at apply time so the row is never blank.
  const shaped = applications.map((a) => {
    const o = a.toObject();
    if (!o.job) o.job = null;
    o.jobRemoved = !o.job;
    return o;
  });

  res.json({ success: true, count: shaped.length, applications: shaped });
});

// @desc    Recruiter: get all applications for a specific job
// @route   GET /api/applications/job/:jobId
// @access  Private/Recruiter
const getApplicationsForJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.jobId);
  if (!job) {
    res.status(404);
    throw new Error("Job not found");
  }
  if (job.recruiter.toString() !== req.user._id.toString()) {
    res.status(403);
    throw new Error("Not authorized to view applications for this job");
  }

  const applications = await Application.find({ job: req.params.jobId })
    .select("+rating +recruiterNote +aiMatch")
    .populate("seeker", "name email phone skills profilePicture")
    .populate("resume", RESUME_FIELDS)
    .sort("-createdAt");
  backfillAiMatches(applications);

  const ranked = enrichApplications(await withResumeFallback(applications), () => job);

  res.json({ success: true, aiEnabled: isConfigured(), count: ranked.length, applications: ranked });
});

// @desc    Recruiter: get all applications across all of their jobs
// @route   GET /api/applications/recruiter
// @access  Private/Recruiter
const getApplicationsForRecruiter = asyncHandler(async (req, res) => {
  const jobs = await Job.find({ recruiter: req.user._id }).select("_id title skillsRequired experienceLevel");
  const jobsById = new Map(jobs.map((j) => [j._id.toString(), j]));

  const applications = await Application.find({ job: { $in: [...jobsById.keys()] } })
    .select("+rating +recruiterNote +aiMatch")
    .populate("seeker", "name email phone profilePicture skills")
    .populate("resume", RESUME_FIELDS)
    .populate("job", "title skillsRequired experienceLevel")
    .sort("-createdAt");
  backfillAiMatches(applications);

  const ranked = enrichApplications(await withResumeFallback(applications), (app) => jobsById.get(app.job?._id?.toString()));

  res.json({ success: true, aiEnabled: isConfigured(), count: ranked.length, applications: ranked });
});

// @desc    Recruiter accepts or rejects an application
// @route   PUT /api/applications/:id/status
// @access  Private/Recruiter
const updateApplicationStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!["Accepted", "Rejected", "Pending", "Shortlisted"].includes(status)) {
    res.status(400);
    throw new Error("Status must be 'Pending', 'Shortlisted', 'Accepted' or 'Rejected'");
  }

  const application = await loadOwnedApplication(
    req,
    res,
    Application.findById(req.params.id)
      .populate({ path: "job", populate: { path: "company", select: "name" } })
      .populate("seeker", "name email")
  );

  // Clicking the same status twice (or a bulk action that includes rows
  // already in that state) must not re-send emails and notifications.
  if (application.status === status) {
    return res.json({ success: true, message: `Application already ${status.toLowerCase()}`, application });
  }

  application.status = status;
  await application.save();

  // A rejected candidate shouldn't keep an open interview invitation.
  if (status === "Rejected") {
    await Interview.updateMany(
      { application: application._id, status: { $in: ACTIVE_INTERVIEW } },
      { status: "Cancelled" }
    );
  }

  // Values interpolated into email HTML are escaped - names, job titles and
  // company names are all user-entered text.
  const companyName = application.job.company?.name || "the company";
  const jobTitle = application.job.title;
  const h = {
    seeker: escapeHtml(application.seeker?.name || ""),
    job: escapeHtml(jobTitle),
    company: escapeHtml(companyName),
    recruiter: escapeHtml(req.user.name),
    recruiterEmail: escapeHtml(req.user.email),
  };

  // Notify the seeker by email on a real decision (not when a recruiter
  // resets an application back to Pending). This is best-effort: the status
  // change itself has already been saved, so a broken mail server shouldn't
  // turn into a failed request - we just log it and move on.
  if ((status === "Accepted" || status === "Rejected") && application.seeker?.email) {
    const accepted = status === "Accepted";

    try {
      await sendEmail({
        to: application.seeker.email,
        // Replies go straight to the recruiter who made the decision, not
        // the platform's no-reply address - mirrors how a real ATS notifies
        // candidates "on behalf of" the hiring company.
        replyTo: req.user.email,
        subject: accepted
          ? `You're accepted: ${jobTitle} at ${companyName}`
          : `Update on your application: ${jobTitle} at ${companyName}`,
        text: accepted
          ? `Good news, ${application.seeker.name}!\n\nYour application for ${jobTitle} at ${companyName} has been accepted. The recruiter (${req.user.name}, ${req.user.email}) will be in touch with next steps.\n\n- Aurelius AI`
          : `Hi ${application.seeker.name},\n\nThank you for applying to ${jobTitle} at ${companyName}. After review, the recruiter has decided not to move forward with your application this time.\n\nDon't be discouraged - keep your profile and resume updated and new matches will keep coming.\n\n- Aurelius AI`,
        html: accepted
          ? `
            <div style="font-family: sans-serif; max-width: 480px; margin: auto;">
              <h2 style="color:#111;">You're accepted! ðŸŽ‰</h2>
              <p>Good news, <b>${h.seeker}</b> â€” your application for <b>${h.job}</b> at <b>${h.company}</b> has been <span style="color:#1e8e5a; font-weight:700;">accepted</span>.</p>
              <p>The recruiter, <b>${h.recruiter}</b>, will be in touch with next steps. You can reply directly to this email to reach them at ${h.recruiterEmail}.</p>
              <p style="color:#999; font-size:12px; margin-top:24px;">Sent by Aurelius AI on behalf of ${h.company}.</p>
            </div>`
          : `
            <div style="font-family: sans-serif; max-width: 480px; margin: auto;">
              <h2 style="color:#111;">Application update</h2>
              <p>Hi <b>${h.seeker}</b>, thank you for applying to <b>${h.job}</b> at <b>${h.company}</b>.</p>
              <p>After review, the recruiter has decided not to move forward with your application this time. Keep your profile and resume updated â€” new matched roles are posted regularly.</p>
              <p style="color:#999; font-size:12px; margin-top:24px;">Sent by Aurelius AI on behalf of ${h.company}.</p>
            </div>`,
      });
    } catch (err) {
      console.error(`Failed to send application-${status.toLowerCase()} email:`, err.message);
    }
  }

  // A shortlist is a positive signal worth telling the candidate about, but
  // it isn't a final decision - the wording makes that clear.
  if (status === "Shortlisted" && application.seeker?.email) {
    try {
      await sendEmail({
        to: application.seeker.email,
        replyTo: req.user.email,
        subject: `You've been shortlisted: ${jobTitle} at ${companyName}`,
        text: `Hi ${application.seeker.name},\n\nGood news - you've been shortlisted for ${jobTitle} at ${companyName}. This isn't a final decision yet, but the recruiter (${req.user.name}, ${req.user.email}) is interested and may contact you soon.\n\n- Aurelius AI`,
        html: `
          <div style="font-family: sans-serif; max-width: 480px; margin: auto;">
            <h2 style="color:#111;">You've been shortlisted â­</h2>
            <p>Hi <b>${h.seeker}</b>, you're on the shortlist for <b>${h.job}</b> at <b>${h.company}</b>.</p>
            <p>This isn't a final decision yet, but the recruiter, <b>${h.recruiter}</b>, is interested and may contact you soon. You can reply to this email to reach them at ${h.recruiterEmail}.</p>
            <p style="color:#999; font-size:12px; margin-top:24px;">Sent by Aurelius AI on behalf of ${h.company}.</p>
          </div>`,
      });
    } catch (err) {
      console.error("Failed to send shortlist email:", err.message);
    }
  }

  if (["Shortlisted", "Accepted", "Rejected"].includes(status)) {
    const text = {
      Shortlisted: "You've been shortlisted â€” the recruiter is interested.",
      Accepted: "Congratulations! Your application was accepted.",
      Rejected: "The recruiter decided not to move forward this time.",
    }[status];
    notify(application.seeker._id || application.seeker, {
      type: "status",
      title: `${application.job.title}: ${status}`,
      message: text,
      link: "/my-applications",
    }).catch(() => {});
  }

  res.json({ success: true, message: `Application ${status.toLowerCase()}`, application });
});

// @desc    Recruiter: save a private star rating and/or note on an application
// @route   PUT /api/applications/:id/review
// @access  Private/Recruiter
const reviewApplication = asyncHandler(async (req, res) => {
  const { rating, note } = req.body;

  const application = await loadOwnedApplication(
    req,
    res,
    Application.findById(req.params.id).select("+rating +recruiterNote").populate("job", "recruiter")
  );

  if (rating !== undefined) {
    const n = Number(rating);
    if (!Number.isInteger(n) || n < 0 || n > 5) {
      res.status(400);
      throw new Error("Rating must be a whole number from 0 to 5");
    }
    application.rating = n;
  }
  if (note !== undefined) {
    if (typeof note !== "string" || note.length > 1000) {
      res.status(400);
      throw new Error("Note must be text up to 1000 characters");
    }
    application.recruiterNote = note.trim();
  }

  await application.save();
  res.json({ success: true, rating: application.rating, recruiterNote: application.recruiterNote });
});

// @desc    Recruiter: (re)run the AI fit score for one application and return it
// @route   POST /api/applications/:id/ai-score
// @access  Private/Recruiter
const rescoreApplication = asyncHandler(async (req, res) => {
  if (!isConfigured()) {
    res.status(503);
    throw new Error("AI scoring is not configured on the server");
  }
  await loadOwnedApplication(req, res, Application.findById(req.params.id).populate("job", "recruiter"));

  aiInFlight.delete(String(req.params.id)); // explicit request wins over a stale lock
  await runAiMatch(req.params.id);

  const fresh = await Application.findById(req.params.id).select("+aiMatch");
  if (!fresh?.aiMatch?.score && fresh?.aiMatch?.score !== 0) {
    res.status(502);
    throw new Error("The AI service couldn't score this candidate right now. Please try again.");
  }
  res.json({ success: true, aiMatch: fresh.aiMatch });
});

// @desc    Recruiter: view/download the resume (CV) attached to an application
// @route   GET /api/applications/:id/resume
// @access  Private/Recruiter
const getApplicationResume = asyncHandler(async (req, res) => {
  const application = await loadOwnedApplication(
    req,
    res,
    Application.findById(req.params.id)
      .populate("job", "recruiter title")
      .populate("resume", "fileName fileType filePath")
      .populate("seeker", "name")
  );

  // Original CV deleted (see withResumeFallback) -> serve the candidate's
  // current resume instead.
  const resume = application.resume || (application.seeker ? await getCurrentResume(application.seeker._id) : null);
  if (!resume) {
    res.status(404);
    throw new Error("This candidate has no resume on file");
  }

  const contents = await readResume(resume);
  if (!contents) {
    res.status(404);
    throw new Error("Resume file is missing on the server");
  }

  const ext = path.extname(resume.fileName) || `.${resume.fileType || "pdf"}`;
  const safeName = (application.seeker?.name || "candidate").replace(/[^\w\s-]/g, "").trim() || "candidate";

  res.set("Cache-Control", "private, no-store");
  res.attachment(`${safeName}-resume${ext}`).send(contents);
});

// @desc    Check whether the logged-in job seeker has already applied to a job
// @route   GET /api/applications/status/:jobId
// @access  Private/JobSeeker
const checkApplicationStatus = asyncHandler(async (req, res) => {
  const application = await Application.findOne({ job: req.params.jobId, seeker: req.user._id }).select("status");
  res.json({ success: true, applied: !!application, status: application?.status || null });
});

module.exports = {
  applyForJob,
  suggestCoverLetter,
  getMyApplications,
  getApplicationsForJob,
  getApplicationsForRecruiter,
  updateApplicationStatus,
  reviewApplication,
  rescoreApplication,
  getApplicationResume,
  checkApplicationStatus,
};
