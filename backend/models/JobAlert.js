const mongoose = require("mongoose");

// "Tell me when a job like this is posted." Matched when a recruiter posts a
// new job (see notifyMatchingAlerts in utils/notify.js) - event-driven, so it
// needs no cron/background worker and works on any host.
const jobAlertSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    keyword: { type: String, default: "", trim: true, maxlength: 60 },
    location: { type: String, default: "", trim: true, maxlength: 60 },
    jobType: { type: String, enum: ["", "Full-time", "Part-time", "Contract", "Internship", "Remote"], default: "" },
    enabled: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("JobAlert", jobAlertSchema);
