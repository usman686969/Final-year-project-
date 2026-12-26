const asyncHandler = require("express-async-handler");
const Message = require("../models/Message");
const Application = require("../models/Application");
const Job = require("../models/Job");
const { notify } = require("../utils/notify");
const { emitToUser } = require("../utils/realtime");

// Chat opens only once the recruiter has shortlisted the candidate. That is
// the anti-spam rule: nobody can cold-message a recruiter or a candidate.
// A later rejection freezes the thread (history stays readable).
const UNLOCKED = ["Shortlisted", "Accepted"];
// Stops one side from flooding the other before they reply.
const MAX_UNANSWERED = 5;

// Loads the application and checks the caller is one of its two people.
const loadThread = async (applicationId, user) => {
  const application = await Application.findById(applicationId)
    .populate("job", "title recruiter")
    .populate("seeker", "name");
  // Job or candidate account deleted -> the thread no longer exists.
  if (!application || !application.job || !application.seeker) return null;
  const isSeeker = String(application.seeker._id) === String(user._id);
  const isRecruiter = String(application.job.recruiter) === String(user._id);
  if (!isSeeker && !isRecruiter) return null;
  return { application, isSeeker };
};

// @desc    Threads the user can chat in, newest activity first
// @route   GET /api/messages/conversations
const listConversations = asyncHandler(async (req, res) => {
  let appFilter;
  if (req.user.role === "recruiter") {
    const jobs = await Job.find({ recruiter: req.user._id }).select("_id");
    appFilter = { job: { $in: jobs.map((j) => j._id) } };
  } else {
    appFilter = { seeker: req.user._id };
  }

  const apps = await Application.find({ ...appFilter, status: { $in: [...UNLOCKED, "Rejected"] } })
    .populate({ path: "job", select: "title recruiter company", populate: { path: "recruiter", select: "name profilePicture" } })
    .populate("seeker", "name profilePicture")
    .limit(200);

  const ids = apps.map((a) => a._id);
  const [lasts, unread] = await Promise.all([
    Message.aggregate([
      { $match: { application: { $in: ids } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$application", text: { $first: "$text" }, at: { $first: "$createdAt" } } },
    ]),
    Message.aggregate([
      { $match: { application: { $in: ids }, sender: { $ne: req.user._id }, read: false } },
      { $group: { _id: "$application", n: { $sum: 1 } } },
    ]),
  ]);
  const lastBy = Object.fromEntries(lasts.map((l) => [String(l._id), l]));
  const unreadBy = Object.fromEntries(unread.map((u) => [String(u._id), u.n]));

  const conversations = apps
    // A rejected application only shows if it already has history.
    .filter((a) => UNLOCKED.includes(a.status) || lastBy[String(a._id)])
    .map((a) => {
      const last = lastBy[String(a._id)];
      // The other person on the thread: for a recruiter that's the candidate,
      // for a candidate it's the recruiter who posted the job.
      const other = req.user.role === "recruiter" ? a.seeker : a.job?.recruiter;
      return {
        applicationId: a._id,
        jobTitle: a.job?.title,
        with: other?.name || "User",
        withAvatar: other?.profilePicture || "",
        status: a.status,
        open: UNLOCKED.includes(a.status),
        lastMessage: last?.text || "",
        lastAt: last?.at || a.updatedAt,
        unread: unreadBy[String(a._id)] || 0,
      };
    })
    .sort((x, y) => new Date(y.lastAt) - new Date(x.lastAt));

  res.json({ success: true, conversations, unreadTotal: conversations.reduce((s, c) => s + c.unread, 0) });
});

// @desc    Messages in one thread; marks the other person's as read
// @route   GET /api/messages/:applicationId
const getMessages = asyncHandler(async (req, res) => {
  const thread = await loadThread(req.params.applicationId, req.user);
  if (!thread) {
    res.status(404);
    throw new Error("Conversation not found");
  }
  const { application } = thread;

  await Message.updateMany(
    { application: application._id, sender: { $ne: req.user._id }, read: false },
    { read: true }
  );
  const messages = await Message.find({ application: application._id }).sort({ createdAt: 1 }).limit(500);

  res.json({
    success: true,
    open: UNLOCKED.includes(application.status),
    status: application.status,
    jobTitle: application.job.title,
    messages: messages.map((m) => ({
      _id: m._id,
      text: m.text,
      createdAt: m.createdAt,
      mine: String(m.sender) === String(req.user._id),
    })),
  });
});

// @desc    Send a message in a thread
// @route   POST /api/messages/:applicationId
const sendMessage = asyncHandler(async (req, res) => {
  const text = String(req.body.text || "").trim();
  if (!text) {
    res.status(400);
    throw new Error("Message can't be empty");
  }
  if (text.length > 1000) {
    res.status(400);
    throw new Error("Message is too long (max 1000 characters)");
  }

  const thread = await loadThread(req.params.applicationId, req.user);
  if (!thread) {
    res.status(404);
    throw new Error("Conversation not found");
  }
  const { application, isSeeker } = thread;

  if (!UNLOCKED.includes(application.status)) {
    res.status(403);
    throw new Error(
      application.status === "Rejected"
        ? "This conversation is closed because the application was not taken forward."
        : "Chat unlocks once the recruiter shortlists this application."
    );
  }

  // Count my messages since the other person last wrote.
  const lastTheirs = await Message.findOne({ application: application._id, sender: { $ne: req.user._id } })
    .sort({ createdAt: -1 })
    .select("createdAt");
  const unanswered = await Message.countDocuments({
    application: application._id,
    sender: req.user._id,
    ...(lastTheirs ? { createdAt: { $gt: lastTheirs.createdAt } } : {}),
  });
  if (unanswered >= MAX_UNANSWERED) {
    res.status(429);
    throw new Error("Please wait for a reply before sending more messages.");
  }

  const message = await Message.create({ application: application._id, sender: req.user._id, text });

  // Real-time: the other person sees it instantly; the sender's other open
  // tabs stay in sync too.
  const recipient = isSeeker ? application.job.recruiter : application.seeker._id;
  const base = { _id: message._id, text: message.text, createdAt: message.createdAt };
  emitToUser(recipient, "message:new", { applicationId: String(application._id), message: { ...base, mine: false } });
  emitToUser(req.user._id, "message:new", { applicationId: String(application._id), message: { ...base, mine: true } });

  // Notify the other side (in-app only; email for every chat line would be noise).
  notify(recipient, {
    type: "system",
    title: `New message from ${req.user.name}`,
    message: text.length > 90 ? `${text.slice(0, 90)}…` : text,
    link: "/messages",
  }).catch(() => {});

  res.status(201).json({
    success: true,
    message: { _id: message._id, text: message.text, createdAt: message.createdAt, mine: true },
  });
});

module.exports = { listConversations, getMessages, sendMessage };
