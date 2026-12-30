const multer = require("multer");
const path = require("path");
const storage = multer.memoryStorage();

const { resumeTypes } = require("../utils/blobStorage");

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext && Object.hasOwn(resumeTypes, ext.slice(1))) {
    cb(null, true);
  } else {
    cb(new Error("Unsupported file format. Only PDF, DOC, and DOCX are allowed."));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 4 * 1024 * 1024 }, // Leave room for multipart fields on Vercel.
});

module.exports = upload;
