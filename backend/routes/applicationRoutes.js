const express = require("express");
const router = express.Router();
const {
  applyForJob,
  suggestCoverLetter,
  getMyApplications,
  getApplicationsForJob,
  getApplicationsForRecruiter,
  updateApplicationStatus,
  reviewApplication,
  rescoreApplication,
  getApplicationResume,
  checkApplicationStatus,
} = require("../controllers/applicationController");
const { protect, authorize } = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

router.post("/", protect, authorize("jobseeker"), upload.single("resume"), applyForJob);
router.post("/cover-letter-suggestions", protect, authorize("jobseeker"), suggestCoverLetter);
router.get("/mine", protect, authorize("jobseeker"), getMyApplications);
router.get("/status/:jobId", protect, authorize("jobseeker"), checkApplicationStatus);
router.get("/recruiter", protect, authorize("recruiter"), getApplicationsForRecruiter);
router.get("/job/:jobId", protect, authorize("recruiter"), getApplicationsForJob);
router.get("/:id/resume", protect, authorize("recruiter"), getApplicationResume);
router.post("/:id/ai-score", protect, authorize("recruiter"), rescoreApplication);
router.put("/:id/review", protect, authorize("recruiter"), reviewApplication);
router.put("/:id/status", protect, authorize("recruiter"), updateApplicationStatus);

module.exports = router;
