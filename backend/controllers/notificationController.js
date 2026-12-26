const asyncHandler = require("express-async-handler");
const Notification = require("../models/Notification");

// @route GET /api/notifications  - latest 30 + unread count
const listNotifications = asyncHandler(async (req, res) => {
  const [notifications, unread] = await Promise.all([
    Notification.find({ user: req.user._id }).sort("-createdAt").limit(30),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ success: true, unread, notifications });
});

// @route PUT /api/notifications/read-all
const markAllRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ success: true });
});

// @route PUT /api/notifications/:id/read
const markRead = asyncHandler(async (req, res) => {
  // Scoped to the owner so one user can't touch another's notifications.
  await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true });
  res.json({ success: true });
});

// @route DELETE /api/notifications  - clear all of the user's notifications
const clearAll = asyncHandler(async (req, res) => {
  await Notification.deleteMany({ user: req.user._id });
  res.json({ success: true });
});

module.exports = { listNotifications, markAllRead, markRead, clearAll };
