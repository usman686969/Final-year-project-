const multer = require("multer");
const path = require("path");
const storage = multer.memoryStorage();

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
