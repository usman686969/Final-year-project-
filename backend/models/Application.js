const mongoose = require("mongoose");

const applicationSchema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: "Job", required: true },
    seeker: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    resume: { type: mongoose.Schema.Types.ObjectId, ref: "Resume", required: true },
    status: {
      type: String,
      enum: ["Pending", "Shortlisted", "Accepted", "Rejected"],
      default: "Pending",
    },
    // Kept so the seeker's history still reads sensibly if the job is later deleted
    jobTitle: { type: String, default: "" },
    companyName: { type: String, default: "" },
    coverLetter: { type: String, default: "", maxlength: 4000 },
    // Recruiter-only review data. select:false keeps these out of every
    // query by default (including the seeker's own "my applications"), so a
    // private rating/note can never leak to the candidate - recruiter
    // endpoints opt in explicitly with .select("+rating +recruiterNote").
    rating: { type: Number, min: 0, max: 5, default: 0, select: false },
    recruiterNote: { type: String, default: "", maxlength: 1000, select: false },
    // AI fit score of this candidate for this job (utils/aiResume.js).
    // Recruiter-only, like rating/note, so the candidate never sees it.
    aiMatch: {
      type: {
        score: Number,
        summary: String,
        strengths: [String],
        gaps: [String],
        model: String,
        at: Date,
      },
      select: false,
    },
    appliedDate: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// A seeker cannot apply twice for the same job
applicationSchema.index({ job: 1, seeker: 1 }, { unique: true });

module.exports = mongoose.model("Application", applicationSchema);
