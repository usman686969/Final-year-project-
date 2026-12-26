import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { FaLinkedin, FaFacebook, FaXTwitter } from "react-icons/fa6";
import api from "../api/axios.js";
import JobCard from "../components/JobCard.jsx";
import Loader from "../components/Loader.jsx";
import Icon from "../components/Icon.jsx";
import CompanyLogo from "../components/CompanyLogo.jsx";
import usePageTitle from "../hooks/usePageTitle.js";
// Still needed for the "meet the team" avatars below, which are people, not companies.
import { avatarColorFor } from "../utils/avatarColor.js";

const CompanyDetails = () => {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Tab takes the company's name once loaded; PageTitle covers the wait.
  usePageTitle(data?.company?.name || undefined);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setData(null);
    api
      .get(`/companies/${id}`)
      .then((res) => !cancelled && setData(res.data))
      .catch(() => !cancelled && setData(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) return <Loader />;
  if (!data) {
    return (
      <div className="page container empty-state">
        <h3>Company not found</h3>
        <Link to="/companies" className="btn btn-outline mt-16">Browse companies</Link>
      </div>
    );
  }

  const { company, jobs, summary } = data;
  const team = company.teamMembers || [];
  const hasHiring = summary && summary.openRoles > 0;

  return (
    <div className="page">
      <div className="container">
        <Link to="/companies" className="muted" style={{ fontSize: "0.875rem" }}>← Back to companies</Link>

        <div className="card mt-16 mb-32">
          <div className="company-card-head" style={{ marginBottom: 16 }}>
            <CompanyLogo name={company.name} logo={company.logo} size="lg" />
            <div>
              <h1 style={{ marginBottom: 4 }}>{company.name}</h1>
              {company.tagline && <p className="muted" style={{ margin: "0 0 8px" }}>{company.tagline}</p>}
              <div className="meta" style={{ marginBottom: 0 }}>
                <span><Icon name="pin" size={14} />{company.location}</span>
                {company.industry && <span><Icon name="building" size={14} />{company.industry}</span>}
                {company.companySize && <span><Icon name="users" size={14} />{company.companySize} employees</span>}
                {company.foundedYear && <span><Icon name="clock" size={14} />Founded {company.foundedYear}</span>}
              </div>
            </div>
          </div>
          {/* Only facts the company actually filled in - a row of "—" looked broken. */}
          <div className="co-stats">
            <div><b>{summary?.openRoles ?? jobs.length}</b><span>Open roles</span></div>
            {company.companySize && <div><b>{company.companySize}</b><span>Employees</span></div>}
            {company.foundedYear && <div><b>{company.foundedYear}</b><span>Founded</span></div>}
            {team.length > 0 && <div><b>{team.length}</b><span>Team listed</span></div>}
          </div>

          <h4 style={{ margin: "18px 0 8px" }}>About us</h4>
          <p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{company.description}</p>

          {company.values?.length > 0 && (
            <>
              <h4 style={{ margin: "18px 0 8px" }}>Our values</h4>
              <div className="chips">
                {company.values.map((v) => <span className="tag" key={v}>{v}</span>)}
              </div>
            </>
          )}

          {company.techStack?.length > 0 && (
            <>
              <h4 style={{ margin: "18px 0 8px" }}>Technologies we use</h4>
              <div className="chips">
                {company.techStack.map((t) => <span className="tag tag-tech" key={t}>{t}</span>)}
              </div>
            </>
          )}

          {company.benefits?.length > 0 && (
            <>
              <h4 style={{ margin: "18px 0 8px" }}>Perks &amp; benefits</h4>
              <div className="chips">
                {company.benefits.map((b) => <span className="tag" key={b}>✓ {b}</span>)}
              </div>
            </>
          )}

          {(company.website || company.linkedin || company.twitter || company.facebook) && (
            <div className="company-links">
              {company.website && <a href={company.website} target="_blank" rel="noopener noreferrer">Visit website</a>}
              {company.linkedin && <a href={company.linkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn"><FaLinkedin size={20} /></a>}
              {company.twitter && <a href={company.twitter} target="_blank" rel="noopener noreferrer" aria-label="X / Twitter"><FaXTwitter size={20} /></a>}
              {company.facebook && <a href={company.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook"><FaFacebook size={20} /></a>}
            </div>
          )}
        </div>

        {hasHiring && (
          <div className="card mb-32">
            <h3 style={{ marginTop: 0 }}>Who we're hiring</h3>
            <div className="co-hiring">
              <div>
                <h4>Roles</h4>
                <div className="chips">
                  {summary.hiringFor.map((r) => (
                    <span className="tag" key={r.label}>{r.label}{r.count > 1 && ` ×${r.count}`}</span>
                  ))}
                </div>
              </div>
              <div>
                <h4>Job types</h4>
                <div className="chips">
                  {summary.jobTypes.map((r) => <span className="tag" key={r.label}>{r.label} · {r.count}</span>)}
                </div>
              </div>
              <div>
                <h4>Experience</h4>
                <div className="chips">
                  {summary.levels.map((r) => <span className="tag" key={r.label}>{r.label} · {r.count}</span>)}
                </div>
              </div>
              <div>
                <h4>Locations</h4>
                <div className="chips">
                  {summary.locations.map((r) => <span className="tag" key={r.label}>{r.label} · {r.count}</span>)}
                </div>
              </div>
              {summary.skillsInDemand.length > 0 && (
                <div className="co-hiring-wide">
                  <h4>Skills in demand</h4>
                  <div className="chips">
                    {summary.skillsInDemand.map((r) => <span className="tag tag-tech" key={r.label}>{r.label}</span>)}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {(team.length > 0 || company.recruiter?.name) && (
          <div className="mb-32">
            <h2>Meet the team</h2>
            <div className="co-team">
              {team.map((m) => {
                const c = avatarColorFor(m.name);
                return (
                  <div className="card co-member" key={m._id || m.name}>
                    <div className="co-avatar" style={{ background: c.bg, color: c.fg }}>{m.name.charAt(0).toUpperCase()}</div>
                    <div style={{ minWidth: 0 }}>
                      <b>{m.name}</b>
                      {m.role && <div className="muted" style={{ fontSize: "0.82rem" }}>{m.role}</div>}
                      {m.bio && <p className="co-bio">{m.bio}</p>}
                      {m.linkedin && (
                        <a href={m.linkedin} target="_blank" rel="noopener noreferrer" aria-label={`${m.name} on LinkedIn`}><FaLinkedin size={16} /></a>
                      )}
                    </div>
                  </div>
                );
              })}
              {company.recruiter?.name && (
                <div className="card co-member co-contact">
                  <div className="co-avatar" style={{ background: "var(--blue)", color: "#fff" }}>{company.recruiter.name.charAt(0).toUpperCase()}</div>
                  <div>
                    <b>{company.recruiter.name}</b>
                    <div className="muted" style={{ fontSize: "0.82rem" }}>Hiring contact</div>
                    <p className="co-bio">Handles applications for open roles here.</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <h2>Open roles at {company.name}</h2>
        {jobs.length ? (
          <div className="job-grid">
            {jobs.map((job) => <JobCard job={{ ...job, company }} key={job._id} />)}
          </div>
        ) : (
          <div className="empty-state">
            <h3>No open roles right now</h3>
          </div>
        )}
      </div>
    </div>
  );
};

export default CompanyDetails;
