const fs = require("fs");

const notFound = (req, res, next) => {
  const error = new Error(`Route not found - ${req.originalUrl}`);
  res.status(404);
  next(error);
};

// Deletes a file multer saved for a request that then failed (bad input,
// already applied, etc.) so failed uploads don't pile up on disk. Files that
// were attached to a saved document are flagged `persisted` and kept.
const discardUpload = (req) => {
  const file = req.file;
  if (!file || file.persisted || !file.path) return;
  fs.unlink(file.path, () => {});
};

// Centralized error handler - always returns a consistent JSON shape
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  discardUpload(req);

  let statusCode = res.statusCode && res.statusCode !== 200 ? res.statusCode : err.status || err.statusCode || 500;
  let message = err.message;

  // Mongoose bad ObjectId
  if (err.name === "CastError" && err.kind === "ObjectId") {
    statusCode = 404;
    message = "Resource not found";
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    statusCode = 400;
    const field = Object.keys(err.keyValue || {})[0];
    message = field ? `${field} already exists` : "Duplicate field value entered";
  }

  // Mongoose validation error
  if (err.name === "ValidationError") {
    statusCode = 400;
    message = Object.values(err.errors)
      .map((val) => val.message)
      .join(", ");
  }

  // Malformed JSON body
  if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Request body is not valid JSON";
  }
  if (err.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body is too large";
  }

  // Multer upload errors (bad file type, too large, etc.) - these are
  // always the client's fault, not a server error.
  if (err.name === "MulterError") {
    statusCode = 400;
    if (err.code === "LIMIT_FILE_SIZE") message = "File is too large";
    if (err.code === "LIMIT_UNEXPECTED_FILE") message = "Unexpected file field";
  }
  if (/unsupported (file|image) format/i.test(err.message || "")) {
    statusCode = 400;
  }

  if (statusCode >= 500) {
    console.error(err);
    // Never leak internal error details (file paths, driver messages) in production.
    if (process.env.NODE_ENV === "production") message = "Something went wrong on our side. Please try again.";
  }

  res.status(statusCode).json({
    success: false,
    message,
    // Machine-readable reason the frontend can act on (e.g. EMAIL_NOT_VERIFIED).
    ...(err.errorCode ? { code: err.errorCode } : {}),
    stack: process.env.NODE_ENV === "production" ? undefined : err.stack,
  });
};

module.exports = { notFound, errorHandler };
