const express = require("express");
const router = express.Router();
const {
  getStats,
  getAllUsers,
  toggleUserStatus,
  deleteUser,
  getAllCompanies,
  adminUpdateCompany,
  adminDeleteCompany,
  getAllJobs,
  adminToggleJobStatus,
  adminDeleteJob,
} = require("../controllers/adminController");
const { protect, authorize } = require("../middleware/authMiddleware");

// Every route here is admin-only
router.use(protect, authorize("admin"));

router.get("/stats", getStats);

router.get("/users", getAllUsers);
router.put("/users/:id/status", toggleUserStatus);
router.delete("/users/:id", deleteUser);

router.get("/companies", getAllCompanies);
router.put("/companies/:id", adminUpdateCompany);
router.delete("/companies/:id", adminDeleteCompany);

router.get("/jobs", getAllJobs);
router.put("/jobs/:id/status", adminToggleJobStatus);
router.delete("/jobs/:id", adminDeleteJob);

module.exports = router;
