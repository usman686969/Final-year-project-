const mongoose = require("mongoose");

// In-app notification (the bell icon). Created by notify() in
// utils/notify.js whenever something happens that a user should hear about.
const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: {
      type: String,
      enum: ["application", "status", "interview", "alert", "system"],
      default: "system",
    },
    title: { type: String, required: true, maxlength: 140 },
    message: { type: String, default: "", maxlength: 400 },
    link: { type: String, default: "" }, // in-app path, e.g. /my-applications
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
