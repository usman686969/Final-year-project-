const asyncHandler = require("express-async-handler");
const crypto = require("crypto");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const generateToken = require("../utils/generateToken");
const sendEmail = require("../utils/sendEmail");
const { removeUploadedImage } = require("../utils/cleanup");
const { escapeHtml } = require("../utils/notify");
const { str } = require("../utils/text");

const googleClient = process.env.GOOGLE_CLIENT_ID
  ? new OAuth2Client(process.env.GOOGLE_CLIENT_ID)
  : null;

// @desc    Register a new user (Job Seeker or Recruiter)
// @route   POST /api/auth/register
// @access  Public
const registerUser = asyncHandler(async (req, res) => {
  // Coerced to strings so an object payload (e.g. { "$gt": "" }) can never
  // reach a database query or crash .toLowerCase().
  const name = str(req.body.name, 80);
  const email = str(req.body.email, 254).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const role = str(req.body.role);

  if (!name || !email || !password || !role) {
    res.status(400);
    throw new Error("All fields (name, email, password, role) are required");
  }

  if (!["jobseeker", "recruiter"].includes(role)) {
    res.status(400);
    throw new Error("Role must be either 'jobseeker' or 'recruiter'");
  }

  if (password.length < 6 || password.length > 128) {
    res.status(400);
    throw new Error("Password must be between 6 and 128 characters");
  }

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    if (existingUser.emailVerified === false) {
      // Signed up before but never clicked the link - send a fresh one
      // instead of a dead-end "already exists".
      const { previewUrl } = await sendVerificationEmail(existingUser, req);
      return res.status(200).json({
        success: true,
        requiresVerification: true,
        email: existingUser.email,
        message: "This email is already registered but not verified yet. We've sent you a new verification link.",
        ...(previewUrl ? { previewUrl } : {}),
      });
    }
    res.status(400);
    throw new Error("User already exists");
  }

  const user = await User.create({ name, email, password, role, emailVerified: false });

  let previewUrl = null;
  try {
    ({ previewUrl } = await sendVerificationEmail(user, req));
  } catch (err) {
    // Don't leave an account nobody can ever activate.
    await user.deleteOne();
    console.error("Failed to send verification email:", err.message);
    res.status(500);
    throw new Error("We couldn't send the verification email. Please check the address and try again.");
  }

  // No token yet: the account can be used once the email is verified.
  res.status(201).json({
    success: true,
    requiresVerification: true,
    email: user.email,
    message: "Account created! Check your inbox and click the verification link to activate it.",
    ...(previewUrl ? { previewUrl } : {}),
  });
});

// Creates a fresh verification token (only its hash is stored) and emails
// the link. Returns { previewUrl } in dev mode (Ethereal test inbox).
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const sendVerificationEmail = async (user, req) => {
  const rawToken = crypto.randomBytes(32).toString("hex");
  await User.updateOne(
    { _id: user._id },
    {
      emailVerificationToken: crypto.createHash("sha256").update(rawToken).digest("hex"),
      emailVerificationExpires: new Date(Date.now() + VERIFY_TTL_MS),
    }
  );

  const url = `${resolveClientBase(req)}/verify-email/${rawToken}`;
  const urlHtml = escapeHtml(url);
  return sendEmail({
    to: user.email,
    subject: "Verify your Aurelius AI email address",
    text: `Hi ${user.name},\n\nWelcome to Aurelius AI! Please confirm your email address by opening this link (valid for 24 hours):\n${url}\n\nIf you didn't create an account, you can ignore this email.`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: auto;">
        <h2 style="color:#111;">Confirm your email</h2>
        <p>Hi <b>${escapeHtml(user.name)}</b>, welcome to Aurelius AI! Please confirm this is your email address to activate your account.</p>
        <p><a href="${urlHtml}" style="display:inline-block; padding:12px 20px; background:#2563eb; color:#fff; text-decoration:none; border-radius:8px; font-weight:600;">Verify my email</a></p>
        <p style="color:#666; font-size:13px;">This link expires in 24 hours. If you didn't create an account, you can safely ignore this email.</p>
        <p style="color:#999; font-size:12px;">Or paste this link into your browser: ${urlHtml}</p>
      </div>`,
  });
};

// @desc    Confirm an email address using the emailed link (signs the user in)
// @route   POST /api/auth/verify-email/:token
// @access  Public
const verifyEmail = asyncHandler(async (req, res) => {
  const hashed = crypto.createHash("sha256").update(String(req.params.token)).digest("hex");
  const user = await User.findOne({
    emailVerificationToken: hashed,
    emailVerificationExpires: { $gt: new Date() },
  }).select("+emailVerificationToken +emailVerificationExpires");

  if (!user) {
    res.status(400);
    throw new Error("This verification link is invalid or has expired. Request a new one from the sign-in page.");
  }

  user.emailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save({ validateBeforeSave: false });

  if (!user.isActive) {
    res.status(403);
    throw new Error("Your email is verified, but this account has been deactivated. Contact an administrator.");
  }

  res.json({
    success: true,
    message: "Email verified - welcome to Aurelius AI!",
    user: user.toSafeObject(),
    token: generateToken(user._id, user.role),
  });
});

// @desc    Send a new verification link
// @route   POST /api/auth/resend-verification
// @access  Public
const resendVerification = asyncHandler(async (req, res) => {
  const email = str(req.body.email, 254).toLowerCase();
  if (!email) {
    res.status(400);
    throw new Error("Email is required");
  }

  // Same answer whether or not the account exists / is already verified,
  // so this can't be used to discover registered emails.
  const generic = {
    success: true,
    message: "If that account still needs verifying, a new link has been sent. Check your inbox (and spam folder).",
  };

  const user = await User.findOne({ email });
  if (!user || user.emailVerified !== false) return res.json(generic);

  try {
    const { previewUrl } = await sendVerificationEmail(user, req);
    return res.json({ ...generic, ...(previewUrl ? { previewUrl } : {}) });
  } catch (err) {
    console.error("Failed to resend verification email:", err.message);
    res.status(500);
    throw new Error("Could not send the email right now. Please try again shortly.");
  }
});

// @desc    Authenticate user & get token
// @route   POST /api/auth/login
// @access  Public
const loginUser = asyncHandler(async (req, res) => {
  const email = str(req.body.email, 254).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";

  if (!email || !password) {
    res.status(400);
    throw new Error("Email and password are required");
  }

  const user = await User.findOne({ email }).select("+password");

  if (!user || !(await user.matchPassword(password))) {
    res.status(401);
    throw new Error("Invalid credentials");
  }

  if (!user.isActive) {
    res.status(403);
    throw new Error("This account has been deactivated. Contact an administrator for help.");
  }

  if (user.emailVerified === false) {
    res.status(403);
    const err = new Error("Please verify your email address first. Check your inbox for the verification link.");
    err.errorCode = "EMAIL_NOT_VERIFIED";
    throw err;
  }

  res.json({
    success: true,
    message: "Login successful",
    user: user.toSafeObject(),
    token: generateToken(user._id, user.role),
  });
});

// @desc    Get logged-in user's profile
// @route   GET /api/auth/me
// @access  Private
const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id)
    .populate("company")
    // The resume's full extracted text and server file path are internal.
    .populate("resume", "-extractedText -filePath");
  res.json({ success: true, user });
});

// @desc    Update logged-in user's profile
// @route   PUT /api/auth/me
// @access  Private
const updateMe = asyncHandler(async (req, res) => {
  const fail = (msg) => {
    res.status(400);
    throw new Error(msg);
  };
  const updates = {};

  if (req.body.name !== undefined) {
    updates.name = str(req.body.name, 80);
    if (!updates.name) fail("Name can't be empty");
  }
  if (req.body.phone !== undefined) {
    updates.phone = str(req.body.phone);
    if (updates.phone.length > 30) fail("Phone number is too long");
  }
  if (req.body.skills !== undefined) {
    if (!Array.isArray(req.body.skills)) fail("Skills must be a list");
    const seen = new Set();
    updates.skills = req.body.skills
      .map((s) => str(s))
      .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()));
    if (updates.skills.length > 50) fail("Please list at most 50 skills");
    if (updates.skills.some((s) => s.length > 40)) fail("Each skill must be 40 characters or fewer");
  }
  if (req.body.jobMatchEmails !== undefined) {
    if (typeof req.body.jobMatchEmails !== "boolean") fail("jobMatchEmails must be true or false");
    updates.jobMatchEmails = req.body.jobMatchEmails;
  }
  // The picture itself is only ever set through the upload endpoint; the
  // only change accepted here is removing it.
  if (req.body.profilePicture === "") {
    removeUploadedImage(req.user.profilePicture);
    updates.profilePicture = "";
  }

  const user = await User.findByIdAndUpdate(req.user._id, updates, {
    new: true,
    runValidators: true,
  });

  res.json({ success: true, message: "Profile updated", user: user.toSafeObject() });
});

// @desc    Upload / replace the logged-in user's profile picture
// @route   POST /api/auth/me/avatar
// @access  Private
const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error("No image uploaded, or the file format is unsupported");
  }

  const user = await User.findById(req.user._id);
  const previous = user.profilePicture;

  user.profilePicture = `/uploads/images/${req.file.filename}`;
  await user.save();
  req.file.persisted = true;

  // Clean up the previous avatar file if it was one we stored ourselves
  // (a Google account picture is an external URL and is left alone).
  removeUploadedImage(previous);

  res.json({
    success: true,
    message: "Profile picture updated",
    user: user.toSafeObject(),
  });
});

// @desc    Logout (client discards token; endpoint kept for parity with SRS)
// @route   POST /api/auth/logout
// @access  Private
const logoutUser = asyncHandler(async (req, res) => {
  res.json({ success: true, message: "Logged out successfully" });
});

// @desc    Authenticate (or register) a user via a Google ID token
// @route   POST /api/auth/google
// @access  Public
const googleAuth = asyncHandler(async (req, res) => {
  const credential = str(req.body.credential);
  const role = str(req.body.role);

  if (!credential) {
    res.status(400);
    throw new Error("Google credential is required");
  }

  if (!googleClient) {
    res.status(500);
    throw new Error("Google sign-in is not configured on the server (missing GOOGLE_CLIENT_ID)");
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    payload = ticket.getPayload();
  } catch (err) {
    res.status(401);
    throw new Error("Invalid or expired Google credential");
  }

  const { sub: googleId, email, name, picture, email_verified: emailVerified } = payload;

  if (!email) {
    res.status(400);
    throw new Error("Google account has no email address");
  }

  // Only a Google-verified email may be linked to an existing account -
  // otherwise anyone could create a Google account with someone else's
  // (unverified) address and take over their Aurelius AI account.
  if (!emailVerified) {
    res.status(401);
    throw new Error("Your Google email address isn't verified. Verify it with Google, or sign in with email and password.");
  }

  let user = await User.findOne({ $or: [{ googleId }, { email: email.toLowerCase() }] });

  if (user) {
    // Link the Google identity to an existing (previously email/password)
    // account. Google has verified this address, so it also counts as
    // verifying the email.
    if (!user.googleId || user.emailVerified === false) {
      if (!user.googleId) user.googleId = googleId;
      if (!user.profilePicture && picture) user.profilePicture = picture;
      user.emailVerified = true;
      await user.save();
    }
  } else {
    const assignedRole = ["jobseeker", "recruiter"].includes(role) ? role : "jobseeker";
    user = await User.create({
      name: name || email.split("@")[0],
      email,
      googleId,
      role: assignedRole,
      profilePicture: picture || "",
      emailVerified: true,
    });
  }

  if (!user.isActive) {
    res.status(403);
    throw new Error("This account has been deactivated");
  }

  res.json({
    success: true,
    message: "Google sign-in successful",
    user: user.toSafeObject(),
    token: generateToken(user._id, user.role),
  });
});

// Base URL for links emailed to users (password reset). A hard-coded
// localhost:5173 breaks as soon as the Vite dev server runs on another port
// (5174 when 5173 is busy) or the site is opened from a phone / another PC -
// the user then sees "localhost refused to connect". So prefer the origin the
// request actually came from, but ONLY if it is trustworthy: the configured
// CLIENT_URL, or a localhost / private-network address. An arbitrary Origin
// header must never be used, or an attacker could request a reset for someone
// else's email and get the victim a link (with the token) pointing at their
// own site.
const PRIVATE_HOST = /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/;
const resolveClientBase = (req) => {
  const configured = (process.env.CLIENT_URL || "").replace(/\/+$/, "");
  const origin = (req.get("origin") || "").replace(/\/+$/, "");
  if (origin) {
    try {
      const { hostname, protocol } = new URL(origin);
      if (origin === configured || (/^https?:$/.test(protocol) && PRIVATE_HOST.test(hostname))) return origin;
    } catch (e) {
      // malformed Origin - ignore
    }
  }
  return configured || "http://localhost:5173";
};

// @desc    Request a password reset email
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = asyncHandler(async (req, res) => {
  const email = str(req.body.email, 254).toLowerCase();
  if (!email) {
    res.status(400);
    throw new Error("Email is required");
  }

  const user = await User.findOne({ email }).select("+password");

  // Always respond with the same generic message whether or not the account
  // exists - this stops the endpoint being used to check which emails are
  // registered. Only actually send an email if the account is real.
  const genericResponse = {
    success: true,
    message: "If an account exists for that email, a password reset link has been sent.",
  };

  if (!user) {
    res.json(genericResponse);
    return;
  }

  if (user.googleId && !user.password) {
    // This account only ever signed in with Google - there's no password to reset.
    res.json(genericResponse);
    return;
  }

  // Generate a random token. Only its SHA-256 hash is stored, so a leaked
  // database can't be used to forge valid reset links.
  const rawToken = crypto.randomBytes(32).toString("hex");
  user.resetPasswordToken = crypto.createHash("sha256").update(rawToken).digest("hex");
  user.resetPasswordExpires = Date.now() + 30 * 60 * 1000; // 30 minutes
  await user.save({ validateBeforeSave: false });

  const resetUrl = `${resolveClientBase(req)}/reset-password/${rawToken}`;
  const resetUrlHtml = escapeHtml(resetUrl);

  let previewUrl = null;
  try {
    const result = await sendEmail({
      to: user.email,
      subject: "Reset your Aurelius AI password",
      text: `You requested a password reset. Click this link to set a new password (expires in 30 minutes): ${resetUrl}\n\nIf you didn't request this, you can safely ignore this email.`,
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: auto;">
          <h2 style="color:#111;">Reset your password</h2>
          <p>We received a request to reset the password for your Aurelius AI account.</p>
          <p><a href="${resetUrlHtml}" style="display:inline-block; padding:12px 20px; background:#2563eb; color:#fff; text-decoration:none; border-radius:8px; font-weight:600;">Set a new password</a></p>
          <p style="color:#666; font-size:13px;">This link expires in 30 minutes. If you didn't request this, you can safely ignore this email.</p>
          <p style="color:#999; font-size:12px;">Or paste this link into your browser: ${resetUrlHtml}</p>
        </div>
      `,
    });
    previewUrl = result.previewUrl;
  } catch (err) {
    // Roll back the token so a broken mail server doesn't leave a dangling,
    // unreachable reset link active on the account.
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save({ validateBeforeSave: false });
    console.error("Failed to send password reset email:", err.message);
    res.status(500);
    throw new Error("Could not send the reset email. Please try again shortly.");
  }

  // previewUrl is only ever set in dev mode (no real SMTP configured), where
  // it points at the Ethereal test inbox the email was actually sent to -
  // handing it back makes the flow testable without a real mailbox.
  res.json({ ...genericResponse, ...(previewUrl ? { previewUrl } : {}) });
});

// @desc    Reset password using the token emailed by forgotPassword
// @route   PUT /api/auth/reset-password/:token
// @access  Public
const resetPassword = asyncHandler(async (req, res) => {
  const password = typeof req.body.password === "string" ? req.body.password : "";
  if (password.length < 6 || password.length > 128) {
    res.status(400);
    throw new Error("Password must be between 6 and 128 characters");
  }

  const hashedToken = crypto.createHash("sha256").update(req.params.token).digest("hex");
  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpires: { $gt: Date.now() },
  }).select("+resetPasswordToken +resetPasswordExpires");

  if (!user) {
    res.status(400);
    throw new Error("This reset link is invalid or has expired. Please request a new one.");
  }

  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  // Opening a link sent to this inbox proves the address is theirs.
  user.emailVerified = true;
  await user.save();

  res.json({ success: true, message: "Password updated successfully. You can now sign in." });
});

module.exports = {
  registerUser,
  loginUser,
  getMe,
  updateMe,
  uploadAvatar,
  logoutUser,
  googleAuth,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
};
