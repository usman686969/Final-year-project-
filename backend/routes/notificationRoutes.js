const express = require("express");
const router = express.Router();
const { listNotifications, markAllRead, markRead, clearAll } = require("../controllers/notificationController");
const { protect } = require("../middleware/authMiddleware");

router.get("/", protect, listNotifications);
router.delete("/", protect, clearAll);
router.put("/read-all", protect, markAllRead);
router.put("/:id/read", protect, markRead);

module.exports = router;
