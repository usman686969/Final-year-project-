const express = require("express");
const router = express.Router();
const { uploadResume, getMyResume, reanalyzeResume, streamAnalysis } = require("../controllers/resumeController");
const { protect, authorize } = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

router.post("/upload", protect, authorize("jobseeker"), upload.single("resume"), uploadResume);
router.get("/mine", protect, authorize("jobseeker"), getMyResume);
router.post("/analyze", protect, authorize("jobseeker"), reanalyzeResume);
router.post("/analyze/stream", protect, authorize("jobseeker"), streamAnalysis);

module.exports = router;
