const express = require("express");
const router = express.Router();
const {
  createCompany,
  updateCompany,
  getCompany,
  getMyCompany,
  listCompanies,
  uploadCompanyLogo,
} = require("../controllers/companyController");
const { protect, authorize } = require("../middleware/authMiddleware");
const imageUpload = require("../middleware/imageUploadMiddleware");

router.get("/", listCompanies);
router.get("/mine", protect, authorize("recruiter"), getMyCompany);
router.get("/:id", getCompany);
router.post("/", protect, authorize("recruiter"), createCompany);
router.post("/logo", protect, authorize("recruiter"), imageUpload.single("logo"), uploadCompanyLogo);
router.put("/:id", protect, authorize("recruiter"), updateCompany);

module.exports = router;
