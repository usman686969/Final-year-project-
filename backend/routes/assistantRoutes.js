const express = require("express");
const router = express.Router();
const { query } = require("../controllers/assistantController");
const { recruiterQuery } = require("../controllers/recruiterAssistantController");
const { optionalAuth, protect, authorize } = require("../middleware/authMiddleware");

router.post("/query", optionalAuth, query);
router.post("/recruiter", protect, authorize("recruiter"), recruiterQuery);

module.exports = router;
