const express = require("express");
const router = express.Router();
const { recruiterAnalytics } = require("../controllers/analyticsController");
const { protect, authorize } = require("../middleware/authMiddleware");

router.get("/recruiter", protect, authorize("recruiter"), recruiterAnalytics);

module.exports = router;
