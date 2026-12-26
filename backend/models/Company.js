const mongoose = require("mongoose");

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Company name is required"],
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Company description is required"],
      maxlength: [3000, "Description must be under 3000 characters"],
    },
    tagline: { type: String, default: "", maxlength: 120 },
    companySize: {
      type: String,
      enum: ["", "1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"],
      default: "",
    },
    foundedYear: { type: Number, min: 1800, default: null },
    benefits: [{ type: String, maxlength: 40 }],
    // Public "meet the team" + culture sections on the company page
    teamMembers: [
      {
        name: { type: String, required: true, trim: true, maxlength: 60 },
        role: { type: String, default: "", trim: true, maxlength: 80 },
        bio: { type: String, default: "", trim: true, maxlength: 200 },
        linkedin: { type: String, default: "" },
      },
    ],
    values: [{ type: String, maxlength: 60 }],
    techStack: [{ type: String, maxlength: 30 }],
    linkedin: { type: String, default: "" },
    twitter: { type: String, default: "" },
    facebook: { type: String, default: "" },
    location: {
      type: String,
      required: [true, "Company location is required"],
    },
    website: { type: String, default: "" },
    industry: { type: String, default: "" },
    logo: { type: String, default: "" },
    recruiter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Company", companySchema);
