import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import DashSidebar from "../components/DashSidebar.jsx";
import StatCard from "../components/StatCard.jsx";
import Icon from "../components/Icon.jsx";

const AdminDashboard = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/admin/stats")
      .then((res) => setStats(res.data.stats))
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loader />;
  // Previously a failed request left stats = null and the page crashed on
  // stats.totalUsers (blank white screen).
  if (!stats) {
    return (
      <div className="page container">
        <div className="alert alert-error">Couldn't load platform stats. Please refresh the page.</div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="container">
        <div className="dash-hero">
          <div className="dash-hero-text">
            <div className="dash-hero-eyebrow">Admin panel</div>
            <h1>Welcome back, {user?.name?.split(" ")[0]}</h1>
            <p>Here's the whole Aurelius AI platform at a glance.</p>
          </div>
        </div>

        <div className="dash-layout">
          <DashSidebar role="admin" />

          <div>
            <div className="stat-grid">
              <StatCard accent="blue" icon="users" value={stats.totalUsers} label="Total Users" />
              <StatCard accent="violet" icon="profile" value={stats.jobSeekers} label="Job Seekers" />
              <StatCard accent="amber" icon="briefcase" value={stats.recruiters} label="Recruiters" />
              <StatCard accent="blue" icon="building" value={stats.totalCompanies} label="Companies" />
              <StatCard accent="success" icon="check" value={stats.activeJobs} label="Active Jobs" />
              <StatCard accent="violet" icon="chart" value={stats.totalJobs} label="Total Jobs Posted" />
              <StatCard accent="amber" icon="applications" value={stats.totalApplications} label="Applications Submitted" />
            </div>

            <div className="card">
              <h3 style={{ marginBottom: 16 }}>Quick actions</h3>
              <div className="quick-action-grid">
                <Link to="/admin/companies" className="quick-action-card">
                  <div className="icon-badge"><Icon name="building" size={17} /></div>
                  Manage companies
                </Link>
                <Link to="/admin/jobs" className="quick-action-card">
                  <div className="icon-badge"><Icon name="briefcase" size={17} /></div>
                  Manage jobs
                </Link>
                <Link to="/admin/users" className="quick-action-card">
                  <div className="icon-badge"><Icon name="users" size={17} /></div>
                  Manage users
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
