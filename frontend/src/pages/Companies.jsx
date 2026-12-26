import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import Icon from "../components/Icon.jsx";
import CompanyLogo from "../components/CompanyLogo.jsx";

const Companies = () => {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/companies")
      .then((res) => setCompanies(res.data.companies || []))
      .catch(() => setError("Couldn't load companies right now. Please try again shortly."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loader />;
  if (error) return <div className="page container"><div className="alert alert-error">{error}</div></div>;

  return (
    <div className="page">
      <div className="container">
        <div className="section-label">Companies</div>
        <h1>Organizations hiring on Aurelius AI</h1>

        {companies.length ? (
          <div className="job-grid mt-24">
            {companies.map((c) => {
              return (
                <Link to={`/companies/${c._id}`} className="job-card" key={c._id}>
                  <div className="company-card-head">
                    <CompanyLogo name={c.name} logo={c.logo} size="md" />
                    <h3 style={{ marginBottom: 0 }}>{c.name}</h3>
                  </div>
                  <div className="meta mb-16">
                    <span><Icon name="pin" size={14} />{c.location}</span>
                    {c.industry && <span><Icon name="building" size={14} />{c.industry}</span>}
                  </div>
                  <p className="muted" style={{ fontSize: "0.9rem" }}>
                    {c.tagline || `${c.description?.slice(0, 140)}${c.description?.length > 140 ? "…" : ""}`}
                  </p>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            <h3>No companies yet</h3>
            <p>Recruiters who create a profile will appear here.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Companies;
