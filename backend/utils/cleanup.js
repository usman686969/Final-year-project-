/**
 * Cascading clean-up when jobs, companies or users are removed, so nothing
 * is left pointing at a deleted document (which previously caused crashes on
 * the recruiter applications page, chat threads and the admin panel).
 */
const path = require("path");
const Job = require("../models/Job");
const Company = require("../models/Company");
const User = require("../models/User");
const Application = require("../models/Application");
const SavedJob = require("../models/SavedJob");
const Interview = require("../models/Interview");
const Message = require("../models/Message");
const Notification = require("../models/Notification");
const JobAlert = require("../models/JobAlert");
const Resume = require("../models/Resume");
const { removeFile, resumeFilePath } = require("./resumeStore");

const IMAGE_DIR = path.join(__dirname, "..", "uploads", "images");
const ACTIVE_INTERVIEW = ["Proposed", "Confirmed", "Reschedule requested"];

// Deletes an uploaded image ("/uploads/images/x.png"). External URLs (e.g. a
// Google profile picture) are ignored.
const removeUploadedImage = (value) => {
  if (value && String(value).startsWith("/uploads/images/")) {
    removeFile(path.join(IMAGE_DIR, path.basename(value)));
  }
};

/**
 * Removes jobs while keeping candidates' application history readable: the
 * job title / company name are stamped onto each application first.
 */
const removeJobs = async (jobIds) => {
  if (!jobIds.length) return;
  const jobs = await Job.find({ _id: { $in: jobIds } }).populate("company", "name");
  await Promise.all(
    jobs.map((job) =>
      Application.updateMany({ job: job._id }, { jobTitle: job.title, companyName: job.company?.name || "" })
    )
  );
  await Promise.all([
    SavedJob.deleteMany({ job: { $in: jobIds } }),
    Interview.updateMany({ job: { $in: jobIds }, status: { $in: ACTIVE_INTERVIEW } }, { status: "Cancelled" }),
  ]);
  await Job.deleteMany({ _id: { $in: jobIds } });
};

const removeCompany = async (company) => {
  const jobs = await Job.find({ company: company._id }).select("_id");
  await removeJobs(jobs.map((j) => j._id));
  await User.updateMany({ company: company._id }, { $unset: { company: 1 } });
  removeUploadedImage(company.logo);
  await company.deleteOne();
};

const removeUser = async (user) => {
  if (user.role === "recruiter") {
    const company = await Company.findOne({ recruiter: user._id });
    if (company) await removeCompany(company);
    const leftover = await Job.find({ recruiter: user._id }).select("_id");
    await removeJobs(leftover.map((j) => j._id));
    await Interview.updateMany({ recruiter: user._id, status: { $in: ACTIVE_INTERVIEW } }, { status: "Cancelled" });
  }

  if (user.role === "jobseeker") {
    const apps = await Application.find({ seeker: user._id }).select("_id");
    const appIds = apps.map((a) => a._id);
    const resumes = await Resume.find({ user: user._id });
    resumes.forEach((r) => removeFile(resumeFilePath(r)));
    await Promise.all([
      Message.deleteMany({ application: { $in: appIds } }),
      Interview.deleteMany({ seeker: user._id }),
      Application.deleteMany({ seeker: user._id }),
      Resume.deleteMany({ user: user._id }),
      SavedJob.deleteMany({ user: user._id }),
      JobAlert.deleteMany({ user: user._id }),
    ]);
  }

  await Notification.deleteMany({ user: user._id });
  removeUploadedImage(user.profilePicture);
  await user.deleteOne();
};

module.exports = { removeJobs, removeCompany, removeUser, removeUploadedImage, ACTIVE_INTERVIEW };
