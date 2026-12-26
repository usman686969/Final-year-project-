const express = require("express");
const router = express.Router();
const c = require("../controllers/messageController");
const { protect, authorize } = require("../middleware/authMiddleware");

router.use(protect, authorize("recruiter", "jobseeker"));
router.get("/conversations", c.listConversations);
router.get("/:applicationId", c.getMessages);
router.post("/:applicationId", c.sendMessage);

module.exports = router;
