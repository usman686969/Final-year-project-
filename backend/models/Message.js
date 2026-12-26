const mongoose = require("mongoose");

// One chat thread per application. Both people on the thread are derived
// from the application (seeker + job.recruiter), so there is no separate
// "conversation" document to get out of sync.
const messageSchema = new mongoose.Schema(
  {
    application: { type: mongoose.Schema.Types.ObjectId, ref: "Application", required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    read: { type: Boolean, default: false }, // read by the *other* participant
  },
  { timestamps: true }
);

messageSchema.index({ application: 1, createdAt: 1 });

module.exports = mongoose.model("Message", messageSchema);
