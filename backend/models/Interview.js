const mongoose = require("mongoose");

const interviewSchema = new mongoose.Schema(
  {
    application: { type: mongoose.Schema.Types.ObjectId, ref: "Application", required: true, index: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: "Job", required: true },
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    seeker: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    // The recruiter offers 1-3 time slots; the seeker confirms one.
    slots: [{ type: Date, required: true }],
    selectedSlot: { type: Date, default: null },
    timeZone: { type: String, default: "UTC" }, // recruiter's zone, used when formatting emails
    mode: { type: String, enum: ["Online", "In-person", "Phone"], default: "Online" },
    location: { type: String, default: "", maxlength: 300 }, // meeting link or address
    note: { type: String, default: "", maxlength: 500 },
    status: {
      type: String,
      enum: ["Proposed", "Confirmed", "Reschedule requested", "Cancelled"],
      default: "Proposed",
    },
    rescheduleMessage: { type: String, default: "", maxlength: 300 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Interview", interviewSchema);
