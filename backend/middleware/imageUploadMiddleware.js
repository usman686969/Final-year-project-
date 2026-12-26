const multer = require("multer");
const path = require("path");
const fs = require("fs");

const uploadDir = path.join(__dirname, "..", "uploads", "images");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const random = Math.random().toString(36).slice(2, 10);
    const uniqueSuffix = `${req.user._id}-${Date.now()}-${random}${path.extname(file.originalname).toLowerCase()}`;
    cb(null, uniqueSuffix);
  },
});

const allowedTypes = [".jpg", ".jpeg", ".png", ".webp"];
const allowedMime = ["image/jpeg", "image/png", "image/webp"];

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  // Images are served publicly, so check the declared type too (not just
  // the extension) - an HTML file renamed to .png must not be accepted.
  if (allowedTypes.includes(ext) && allowedMime.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Unsupported image format. Only JPG, PNG, and WEBP are allowed."));
  }
};

const imageUpload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
});

module.exports = imageUpload;
