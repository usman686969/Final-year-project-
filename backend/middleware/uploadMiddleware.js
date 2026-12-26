const multer = require("multer");
const path = require("path");
const fs = require("fs");

const uploadDir = path.join(__dirname, "..", "uploads", "resumes");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    // Random part prevents collisions (two uploads in the same millisecond)
    // and makes file names unguessable.
    const random = Math.random().toString(36).slice(2, 10);
    const uniqueSuffix = `${req.user._id}-${Date.now()}-${random}${path.extname(file.originalname).toLowerCase()}`;
    cb(null, uniqueSuffix);
  },
});

const allowedTypes = [".pdf", ".doc", ".docx"];

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowedTypes.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error("Unsupported file format. Only PDF, DOC, and DOCX are allowed."));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

module.exports = upload;
