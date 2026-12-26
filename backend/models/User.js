const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please provide a valid email address"],
    },
    password: {
      type: String,
      // not required because Google-authenticated users won't have one
      minlength: 6,
      select: false,
    },
    role: {
      type: String,
      enum: ["jobseeker", "recruiter", "admin"],
      required: [true, "Role is required"],
      default: "jobseeker",
    },
    phone: { type: String, default: "" },
    profilePicture: { type: String, default: "" },

    // Job seeker specific fields
    skills: [{ type: String }],
    resume: { type: mongoose.Schema.Types.ObjectId, ref: "Resume" },

    // "Email me when a newly posted job matches my skills" (utils/notify.js).
    // Off only turns the emails off - the bell still shows the match, which is
    // not intrusive. Saved job alerts have their own per-alert toggle.
    jobMatchEmails: { type: Boolean, default: true },

    // Recruiter specific fields
    company: { type: mongoose.Schema.Types.ObjectId, ref: "Company" },

    // OAuth
    googleId: { type: String, default: null },

    isActive: { type: Boolean, default: true },

    // Email verification. New email/password sign-ups start unverified and
    // can't sign in until they click the link we email them. Google sign-ins
    // are verified by Google. (Accounts created before this feature existed
    // are marked verified once at startup - see config/db.js.)
    emailVerified: { type: Boolean, default: false },
    emailVerificationToken: { type: String, default: undefined, select: false },
    emailVerificationExpires: { type: Date, default: undefined, select: false },

    // Forgot-password flow: we store only a hash of the reset token (never
    // the raw token itself, since this document could leak) plus when it
    // expires. Excluded from normal find() results via select: false.
    resetPasswordToken: { type: String, default: undefined, select: false },
    resetPasswordExpires: { type: Date, default: undefined, select: false },
  },
  { timestamps: true }
);

userSchema.pre("save", async function (next) {
  if (!this.isModified("password") || !this.password) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  if (!this.password) return false;
  return bcrypt.compare(enteredPassword, this.password);
};

userSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.resetPasswordToken;
  delete obj.resetPasswordExpires;
  delete obj.emailVerificationToken;
  delete obj.emailVerificationExpires;
  return obj;
};

module.exports = mongoose.model("User", userSchema);
