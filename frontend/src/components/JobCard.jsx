import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { formatSalaryRange } from "../utils/currency.js";
import { relativeTime, isRecent } from "../utils/relativeTime.js";
import Icon from "./Icon.jsx";
import SaveButton from "./SaveButton.jsx";
import CompanyLogo from "./CompanyLogo.jsx";

const jobTypeClass = (jobType) => `jt-${(jobType || "full-time").toLowerCase().replace(/\s+/g, "-")}`;

const JobCard = ({ job, matchScore }) => {
  const navigate = useNavigate();
  const salary = formatSalaryRange(job.salaryMin, job.salaryMax);

  return (
    <Link to={`/jobs/${job._id}`} className="job-card">
      <div className="job-card-top">
        <div className="job-card-id">
          <CompanyLogo name={job.company?.name || job.title} logo={job.company?.logo} size="sm" />
          <div className="job-card-text">
            <h3>
              {job.title}
              {isRecent(job.createdAt) && <span className="new-badge">New</span>}
            </h3>
            {job.company?._id ? (
              <span
                role="link"
                tabIndex={0}
                className="company company-link"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); navigate(`/companies/${job.company._id}`); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); navigate(`/companies/${job.company._id}`); } }}
              >
                {job.company.name}
              </span>
            ) : (
              <div className="company">{job.company?.name || "Company"}</div>
            )}
          </div>
        </div>
        {matchScore !== undefined ? (
          <span className="match-score"><Icon name="star" size={11} />{matchScore}% match</span>
        ) : (
          <span className={`job-type-badge ${jobTypeClass(job.jobType)}`}>{job.jobType}</span>
        )}
      </div>

      <div className="meta">
        <span><Icon name="pin" size={14} />{job.location}</span>
        {/* Job type is already the badge above - show the level here instead of repeating it. */}
        {job.experienceLevel && <span><Icon name="target" size={14} />{job.experienceLevel}</span>}
      </div>

      <div className="chips">
        {(job.skillsRequired || []).slice(0, 4).map((skill) => (
          <span className="tag" key={skill}>{skill}</span>
        ))}
      </div>

      <div className="job-card-footer">
        <span className="salary-pill"><Icon name="money" size={13} />{salary || "Not disclosed"}</span>
        <span className="posted-date" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>{relativeTime(job.createdAt)}<SaveButton jobId={job._id} /></span>
      </div>
    </Link>
  );
};

export default JobCard;
