const mongoose = require("mongoose");

const jobSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, "Job title is required"], trim: true },
    description: { type: String, required: [true, "Job description is required"] },
    location: { type: String, required: [true, "Job location is required"] },
    skillsRequired: [{ type: String, required: true }],
    jobType: {
      type: String,
      enum: ["Full-time", "Part-time", "Contract", "Internship", "Remote"],
      default: "Full-time",
    },
    experienceLevel: {
      type: String,
      enum: ["Entry Level", "Mid-Senior", "Director/VP"],
      default: "Entry Level",
    },
    salaryMin: { type: Number, default: 0 },
    salaryMax: { type: Number, default: 0 },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },
    recruiter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    isActive: { type: Boolean, default: true },
    views: { type: Number, default: 0 }, // public page views, for recruiter analytics
  },
  { timestamps: true }
);

jobSchema.index({ title: "text", description: "text", skillsRequired: "text" });

module.exports = mongoose.model("Job", jobSchema);
