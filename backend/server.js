const path = require("path");
const http = require("http");
const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const morgan = require("morgan");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

dotenv.config();

// Vercel deployments can inherit NODE_ENV=development from local settings.
if (process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "development") {
  process.env.NODE_ENV = "production";
}

// Fail fast with a clear message instead of a confusing runtime error later
// (e.g. "secretOrPrivateKey must have a value" on the first login).
const REQUIRED_ENV = ["MONGO_URI", "JWT_SECRET"];
const missingEnv = REQUIRED_ENV.filter((key) => !process.env[key]);
if (missingEnv.length) {
  console.error(`Missing required environment variable(s): ${missingEnv.join(", ")}`);
  console.error("Copy backend/.env.example to backend/.env and fill them in.");
  process.exit(1);
}

const connectDB = require("./config/db");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const { initRealtime } = require("./utils/realtime");

const authRoutes = require("./routes/authRoutes");
const companyRoutes = require("./routes/companyRoutes");
const jobRoutes = require("./routes/jobRoutes");
const resumeRoutes = require("./routes/resumeRoutes");
const applicationRoutes = require("./routes/applicationRoutes");
const assistantRoutes = require("./routes/assistantRoutes");
const adminRoutes = require("./routes/adminRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const savedRoutes = require("./routes/savedRoutes");
const interviewRoutes = require("./routes/interviewRoutes");
const messageRoutes = require("./routes/messageRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");

const isProduction = process.env.NODE_ENV === "production";

connectDB();

const app = express();

// Behind a hosting proxy (Render, Railway, Nginx) the client IP comes from
// X-Forwarded-For - needed so rate limiting counts real visitors.
if (isProduction) app.set("trust proxy", 1);

// ---------------------------------------------------------------------------
// CORS
// ---------------------------------------------------------------------------
// CLIENT_URL may list several origins, comma separated. In development any
// localhost / private-network origin is also allowed, so the Vite dev server
// still works on another port (5174...) or from a phone on the same Wi-Fi.
const allowedOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);
const DEV_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

// Shared by the REST API and the real-time socket server.
const corsOrigin = (origin, callback) => {
  // Same-origin requests and tools like curl/Postman send no Origin.
  if (!origin) return callback(null, true);
  if (allowedOrigins.includes(origin) || (!isProduction && DEV_ORIGIN.test(origin))) return callback(null, true);
  return callback(null, false);
};

app.use(cors({ origin: corsOrigin }));

// Security & parsing middleware
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

if (!isProduction) {
  app.use(morgan("dev"));
}

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------
const limiter = (max, message) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
  });

// Brute-force protection on sign-in / sign-up.
const authLimiter = limiter(50, "Too many attempts, please try again later.");
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);
app.use("/api/auth/google", authLimiter);
app.use("/api/auth/reset-password", authLimiter);
app.use("/api/auth/verify-email", authLimiter);

// Forgot-password gets its own, stricter limit (it sends an email per
// request, so it's the one most worth protecting from abuse/spamming).
app.use("/api/auth/forgot-password", limiter(5, "Too many reset requests. Please try again later."));
app.use("/api/auth/resend-verification", limiter(5, "Too many verification emails requested. Please try again later."));

// Every call to these endpoints costs an LLM request - keep them bounded.
app.use("/api/resumes/analyze", limiter(30, "Too many AI analyses. Please wait a few minutes."));
app.use("/api/applications/:id/ai-score", limiter(60, "Too many AI scoring requests. Please wait a few minutes."));

// The public assistant runs many regexes and DB queries per message.
app.use("/api/assistant", limiter(300, "You're sending messages too quickly. Please wait a moment."));

// ---------------------------------------------------------------------------
// Static files
// ---------------------------------------------------------------------------
// Only images (avatars, company logos) are public. Resumes are personal
// documents and are served exclusively through the authenticated
// GET /api/applications/:id/resume endpoint (recruiter of that job only).
app.use("/uploads/images", express.static(path.join(__dirname, "uploads", "images"), { maxAge: "7d" }));

// Logos that ship with the project (the demo companies created by the seed).
// These live in assets/, not uploads/, because uploads/ holds user-supplied
// files and is git-ignored - anything put there disappears on a fresh clone
// or redeploy, which is exactly what broke demo logos before.
app.use("/logos", express.static(path.join(__dirname, "assets", "logos"), { maxAge: "30d" }));

// Health check
app.get(["/", "/api", "/api/health"], (req, res) => {
  res.json({ success: true, message: "Aurelius AI Job Portal API is running", timestamp: new Date() });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/companies", companyRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/resumes", resumeRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/assistant", assistantRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/interviews", interviewRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api", savedRoutes); // /api/saved-jobs and /api/alerts (job seekers)

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);
// Real-time chat + notifications share the same port as the API.
initRealtime(server, corsOrigin);

if (process.env.VERCEL !== "1") {
  server.listen(PORT, () => {
    console.log(`Aurelius AI backend running in ${process.env.NODE_ENV || "development"} mode on port ${PORT}`);
  });
}

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Stop the other process or change PORT in backend/.env.`);
    process.exit(1);
  }
  throw err;
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

// Vercel needs the HTTP server with Socket.IO's upgrade handler attached.
module.exports = process.env.VERCEL === "1" ? server : app;
