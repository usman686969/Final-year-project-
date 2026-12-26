const express = require("express");
const router = express.Router();
const {
  createJob,
  updateJob,
  deleteJob,
  searchJobs,
  getJob,
  getMyJobs,
  getRecommendations,
} = require("../controllers/jobController");
const { protect, authorize, optionalAuth } = require("../middleware/authMiddleware");

router.get("/", searchJobs);
router.get("/mine", protect, authorize("recruiter"), getMyJobs);
router.get("/recommendations", protect, authorize("jobseeker"), getRecommendations);
router.get("/:id", optionalAuth, getJob);
router.post("/", protect, authorize("recruiter"), createJob);
router.put("/:id", protect, authorize("recruiter"), updateJob);
router.delete("/:id", protect, authorize("recruiter"), deleteJob);

module.exports = router;
