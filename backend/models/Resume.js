const mongoose = require("mongoose");

const resumeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    fileName: { type: String, required: true },
    filePath: { type: String, required: true },
    fileType: { type: String, required: true },
    extractedText: { type: String, default: "" },
    extractedSkills: [{ type: String }],
    score: { type: Number, default: 0 },
    suggestions: [{ type: String }],
    // Work history estimated from the CV text (utils/experienceAnalyzer.js).
    experience: {
      years: Number,
      effectiveYears: Number,
      internshipMonths: Number,
      jobs: Number,
      internships: Number,
      projects: Number,
      current: Boolean,
      lastWorkedAt: Date,
      recencyMonths: Number,
      claimedYears: Number,
      source: String, // "dates" | "stated" | "none"
      level: String,
      analyzedAt: Date,
    },
    // LLM analysis (utils/aiResume.js). Empty until the AI has run.
    aiAnalysis: {
      review: String,
      summary: String,
      strengths: [String],
      weaknesses: [String],
      targetRoles: [String],
      experienceLevel: String,
      yearsExperience: Number,
      model: String,
      analyzedAt: Date,
    },
    // Cached AI job ranking, reused until the CV or the open jobs change.
    aiRecommendations: {
      key: String,
      at: Date,
      items: [
        {
          job: { type: mongoose.Schema.Types.ObjectId, ref: "Job" },
          matchScore: Number,
          matchedSkills: [String],
          reason: String,
        },
      ],
    },
    analyzedAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Resume", resumeSchema);
