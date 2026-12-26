const jwt = require("jsonwebtoken");
const asyncHandler = require("express-async-handler");
const User = require("../models/User");

// Verifies JWT and attaches the authenticated user to req.user
const protect = asyncHandler(async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    res.status(401);
    throw new Error("Not authorized, no token provided");
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    if (!user || !user.isActive) {
      res.status(401);
      throw new Error("Not authorized, user not found");
    }

    req.user = user;
  } catch (error) {
    res.status(401);
    throw new Error("Not authorized, invalid or expired token");
  }

  // Tokens are only issued after verification, but check anyway.
  if (req.user.emailVerified === false) {
    res.status(403);
    const err = new Error("Please verify your email address first.");
    err.errorCode = "EMAIL_NOT_VERIFIED";
    throw err;
  }
  next();
});

// Like protect, but never blocks the request - attaches req.user when a
// valid token is present and silently continues without one otherwise.
// Used by routes that are public but can personalize their response for a
// signed-in user (e.g. the AI assistant using a job seeker's own skills).
const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = req.headers.authorization?.startsWith("Bearer")
    ? req.headers.authorization.split(" ")[1]
    : null;

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (user && user.isActive) req.user = user;
    } catch (error) {
      // Invalid/expired token on an optional route - just proceed as a guest.
    }
  }

  next();
});

// Restricts access to specific roles, e.g. authorize("recruiter", "admin")
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403);
      throw new Error(`Access denied: requires role(s) [${roles.join(", ")}]`);
    }
    next();
  };
};

module.exports = { protect, optionalAuth, authorize };
