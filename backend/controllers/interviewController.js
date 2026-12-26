const asyncHandler = require("express-async-handler");
const Interview = require("../models/Interview");
const Application = require("../models/Application");
const { notify, clientBase, emailShell, escapeHtml } = require("../utils/notify");

const ACTIVE = ["Proposed", "Confirmed", "Reschedule requested"];
const MAX_AHEAD_MS = 90 * 24 * 60 * 60 * 1000;

const safeZone = (tz) => {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return tz;
  } catch (e) {
    return "UTC";
  }
};

const fmt = (date, tz) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: tz }).format(new Date(date)) + ` (${tz})`;

const populateInterview = (q) =>
  q.populate("job", "title").populate("seeker", "name email").populate("recruiter", "name email");

// @desc    Recruiter proposes 1-3 interview slots for an application
// @route   POST /api/interviews
// @access  Private/Recruiter
const proposeInterview = asyncHandler(async (req, res) => {
  const { applicationId, slots, mode = "Online", location = "", note = "", timeZone } = req.body;
  if (!applicationId || typeof applicationId !== "string") {
    res.status(400);
    throw new Error("applicationId is required");
  }

  const application = await Application.findById(applicationId).populate("job", "title recruiter company");
  // application.job is null when the job was deleted - treat as not found
  // rather than crashing on .recruiter.
  if (!application || !application.job || application.job.recruiter.toString() !== req.user._id.toString()) {
    res.status(404);
    throw new Error("Application not found");
  }
  if (application.status === "Rejected") {
    res.status(400);
    throw new Error("You can't schedule an interview for a rejected application. Reopen it first.");
  }
  if (!["Online", "In-person", "Phone"].includes(mode)) {
    res.status(400);
    throw new Error("Invalid interview mode");
  }
  if (mode !== "Phone" && !String(location).trim()) {
    res.status(400);
    throw new Error(mode === "Online" ? "Add a meeting link (Google Meet, Zoom…)" : "Add the interview address");
  }

  const now = Date.now();
  const parsed = [...new Set((Array.isArray(slots) ? slots : []).map((s) => new Date(s).getTime()))];
  if (!parsed.length || parsed.length > 3 || parsed.some((t) => Number.isNaN(t))) {
    res.status(400);
    throw new Error("Offer between 1 and 3 valid time slots");
  }
  if (parsed.some((t) => t < now + 5 * 60 * 1000 || t > now + MAX_AHEAD_MS)) {
    res.status(400);
    throw new Error("Time slots must be in the future (within the next 90 days)");
  }
  parsed.sort((a, b) => a - b);

  const tz = safeZone(typeof timeZone === "string" && timeZone ? timeZone : "UTC");
  const data = {
    application: application._id,
    job: application.job._id,
    recruiter: req.user._id,
    seeker: application.seeker,
    slots: parsed.map((t) => new Date(t)),
    selectedSlot: null,
    timeZone: tz,
    mode,
    location: String(location).trim().slice(0, 300),
    note: String(note).trim().slice(0, 500),
    status: "Proposed",
    rescheduleMessage: "",
  };

  // One live interview per application: proposing again replaces it (this is
  // also how a "reschedule requested" gets answered).
  let interview = await Interview.findOne({ application: application._id, status: { $in: ACTIVE } });
  if (interview) Object.assign(interview, data);
  else interview = new Interview(data);
  await interview.save();

  // Inviting someone to interview implies they're shortlisted.
  if (application.status === "Pending") {
    application.status = "Shortlisted";
    await application.save();
  }

  const jobTitle = application.job.title;
  const slotLines = interview.slots.map((s) => `• ${fmt(s, tz)}`).join("\n");
  const slotHtml = interview.slots.map((s) => `<li>${escapeHtml(fmt(s, tz))}</li>`).join("");
  notify(application.seeker, {
    type: "interview",
    title: `Interview invitation: ${jobTitle}`,
    message: `${req.user.name} offered ${interview.slots.length} time slot${interview.slots.length > 1 ? "s" : ""}. Pick one that suits you.`,
    link: "/my-applications",
    email: {
      replyTo: req.user.email,
      subject: `Interview invitation for ${jobTitle}`,
      text: `You've been invited to interview for ${jobTitle} (${mode}).\n\nChoose one of these times:\n${slotLines}\n\n${interview.location ? "Where: " + interview.location + "\n" : ""}${interview.note ? "Note: " + interview.note + "\n" : ""}\nConfirm your slot here: ${clientBase()}/my-applications`,
      html: emailShell(
        "You're invited to interview",
        `<p>You've been invited to interview for <b>${escapeHtml(jobTitle)}</b> (${escapeHtml(mode)}).</p>
         <p>Pick one of these times:</p><ul>${slotHtml}</ul>
         ${interview.location ? `<p><b>Where:</b> ${escapeHtml(interview.location)}</p>` : ""}
         ${interview.note ? `<p><b>Note from the recruiter:</b> ${escapeHtml(interview.note)}</p>` : ""}`,
        "Confirm my slot",
        `${clientBase()}/my-applications`
      ),
    },
  }).catch(() => {});

  res.status(201).json({ success: true, interview });
});

// @desc    My interviews (seeker: invitations to me; recruiter: ones I scheduled)
// @route   GET /api/interviews/mine
// @access  Private
const myInterviews = asyncHandler(async (req, res) => {
  const filter = req.user.role === "recruiter" ? { recruiter: req.user._id } : { seeker: req.user._id };
  const interviews = await populateInterview(Interview.find(filter).sort("-createdAt").limit(200));
  res.json({ success: true, interviews });
});

// @desc    Seeker confirms one of the offered slots
// @route   PUT /api/interviews/:id/confirm   { slotIndex }
// @access  Private/JobSeeker
const confirmInterview = asyncHandler(async (req, res) => {
  const interview = await populateInterview(Interview.findOne({ _id: req.params.id, seeker: req.user._id }));
  if (!interview) {
    res.status(404);
    throw new Error("Interview not found");
  }
  if (interview.status !== "Proposed") {
    res.status(400);
    throw new Error("This invitation can no longer be confirmed");
  }
  const slot = interview.slots[Number(req.body.slotIndex)];
  if (!slot) {
    res.status(400);
    throw new Error("Pick one of the offered time slots");
  }
  if (new Date(slot).getTime() < Date.now()) {
    res.status(400);
    throw new Error("That time has already passed - ask the recruiter for new slots");
  }

  interview.selectedSlot = slot;
  interview.status = "Confirmed";
  await interview.save();

  const when = fmt(slot, interview.timeZone);
  const jobTitle = interview.job?.title || "the role";
  if (!interview.recruiter) return res.json({ success: true, interview });
  notify(interview.recruiter._id, {
    type: "interview",
    title: `${req.user.name} confirmed the interview`,
    message: `${jobTitle} · ${when}`,
    link: "/recruiter/analytics",
    email: {
      replyTo: req.user.email,
      subject: `Interview confirmed: ${req.user.name} for ${jobTitle}`,
      text: `${req.user.name} confirmed the interview for ${jobTitle}.\nWhen: ${when}\n${interview.location ? "Where: " + interview.location : ""}`,
      html: emailShell(
        "Interview confirmed ✓",
        `<p><b>${escapeHtml(req.user.name)}</b> confirmed the interview for <b>${escapeHtml(jobTitle)}</b>.</p>
         <p><b>When:</b> ${escapeHtml(when)}<br/>${interview.location ? `<b>Where:</b> ${escapeHtml(interview.location)}` : ""}</p>`
      ),
    },
  }).catch(() => {});

  res.json({ success: true, interview });
});

// @desc    Seeker says none of the slots work
// @route   PUT /api/interviews/:id/reschedule   { message }
// @access  Private/JobSeeker
const requestReschedule = asyncHandler(async (req, res) => {
  const interview = await populateInterview(Interview.findOne({ _id: req.params.id, seeker: req.user._id }));
  if (!interview || !["Proposed", "Confirmed"].includes(interview.status)) {
    res.status(404);
    throw new Error("Interview not found");
  }
  interview.status = "Reschedule requested";
  interview.rescheduleMessage = String(req.body.message || "").trim().slice(0, 300);
  interview.selectedSlot = null;
  await interview.save();

  const jobTitle = interview.job?.title || "the role";
  if (!interview.recruiter) return res.json({ success: true, interview });
  notify(interview.recruiter._id, {
    type: "interview",
    title: `${req.user.name} asked to reschedule`,
    message: interview.rescheduleMessage || `${jobTitle} — none of the slots work`,
    link: "/recruiter/applications",
    email: {
      replyTo: req.user.email,
      subject: `Reschedule request: ${req.user.name} for ${jobTitle}`,
      text: `${req.user.name} can't make the offered times for ${jobTitle}.\n${interview.rescheduleMessage ? "Message: " + interview.rescheduleMessage : ""}\nPropose new slots in your Applications page.`,
      html: emailShell(
        "Reschedule requested",
        `<p><b>${escapeHtml(req.user.name)}</b> can't make the offered times for <b>${escapeHtml(jobTitle)}</b>.</p>
         ${interview.rescheduleMessage ? `<p><b>Message:</b> ${escapeHtml(interview.rescheduleMessage)}</p>` : ""}`,
        "Propose new times",
        `${clientBase()}/recruiter/applications`
      ),
    },
  }).catch(() => {});

  res.json({ success: true, interview });
});

// @desc    Recruiter cancels an interview
// @route   PUT /api/interviews/:id/cancel
// @access  Private/Recruiter
const cancelInterview = asyncHandler(async (req, res) => {
  const interview = await populateInterview(Interview.findOne({ _id: req.params.id, recruiter: req.user._id }));
  if (!interview || !ACTIVE.includes(interview.status)) {
    res.status(404);
    throw new Error("Interview not found");
  }
  interview.status = "Cancelled";
  await interview.save();

  const jobTitle = interview.job?.title || "the role";
  if (!interview.seeker) return res.json({ success: true, interview });
  notify(interview.seeker._id, {
    type: "interview",
    title: `Interview cancelled: ${jobTitle}`,
    message: "The recruiter cancelled this interview. They may contact you with new details.",
    link: "/my-applications",
    email: {
      replyTo: req.user.email,
      subject: `Interview cancelled: ${jobTitle}`,
      text: `The interview for ${jobTitle} was cancelled by the recruiter (${req.user.email}).`,
      html: emailShell("Interview cancelled", `<p>The interview for <b>${escapeHtml(jobTitle)}</b> was cancelled by the recruiter. You can reply to this email to reach them.</p>`),
    },
  }).catch(() => {});

  res.json({ success: true, interview });
});

module.exports = { proposeInterview, myInterviews, confirmInterview, requestReschedule, cancelInterview };
