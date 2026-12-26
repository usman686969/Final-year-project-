const express = require("express");
const router = express.Router();
const c = require("../controllers/interviewController");
const { protect, authorize } = require("../middleware/authMiddleware");

router.post("/", protect, authorize("recruiter"), c.proposeInterview);
router.get("/mine", protect, authorize("recruiter", "jobseeker"), c.myInterviews);
router.put("/:id/confirm", protect, authorize("jobseeker"), c.confirmInterview);
router.put("/:id/reschedule", protect, authorize("jobseeker"), c.requestReschedule);
router.put("/:id/cancel", protect, authorize("recruiter"), c.cancelInterview);

module.exports = router;
