const express = require("express");
const router = express.Router();
const c = require("../controllers/savedController");
const { protect, authorize } = require("../middleware/authMiddleware");

// Guard per route (not router.use): this router is mounted at "/api", so a
// blanket guard would also reject recruiters on every /api/* path after it.
const seeker = [protect, authorize("jobseeker")];

router.get("/saved-jobs", seeker, c.listSavedJobs);
router.get("/saved-jobs/ids", seeker, c.savedIds);
router.post("/saved-jobs/:jobId", seeker, c.saveJob);
router.delete("/saved-jobs/:jobId", seeker, c.unsaveJob);

router.get("/alerts", seeker, c.listAlerts);
router.post("/alerts", seeker, c.createAlert);
router.put("/alerts/:id/toggle", seeker, c.toggleAlert);
router.delete("/alerts/:id", seeker, c.deleteAlert);

module.exports = router;
