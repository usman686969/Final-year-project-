import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import CompanyLogo from "../components/CompanyLogo.jsx";
import DashSidebar from "../components/DashSidebar.jsx";
import { useUI } from "../context/UIContext.jsx";

const AdminCompanies = () => {
  const { toast, confirm } = useUI();
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null); // company being edited, or null
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const fetchCompanies = () => {
    setLoading(true);
    api
      .get("/admin/companies")
      .then((res) => setCompanies(res.data.companies || []))
      .catch((err) => toast.error(err.response?.data?.message || "Couldn't load companies"))
      .finally(() => setLoading(false));
  };

  useEffect(fetchCompanies, []); // eslint-disable-line react-hooks/exhaustive-deps

  const startEdit = (company) => {
    setEditing(company._id);
    setForm({
      name: company.name,
      description: company.description,
      location: company.location,
      industry: company.industry || "",
      website: company.website || "",
    });
  };

  const cancelEdit = () => {
    setEditing(null);
    setForm({});
  };

  const saveEdit = async (id) => {
    setSaving(true);
    try {
      await api.put(`/admin/companies/${id}`, form);
      setEditing(null);
      fetchCompanies();
      toast.success("Company updated.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update company");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (company) => {
    const ok = await confirm({
      title: `Delete "${company.name}"?`,
      message: `The company and all ${company.jobCount} of its job posting${company.jobCount === 1 ? "" : "s"} will be removed. Candidates keep a record of their applications. This cannot be undone.`,
      confirmLabel: "Delete company",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/admin/companies/${company._id}`);
      fetchCompanies();
      toast.success(`"${company.name}" was deleted.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not delete company");
    }
  };

  const visible = companies.filter((c) =>
    !search || c.name.toLowerCase().includes(search.toLowerCase()) || c.location.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>Manage Companies</h1>
            <p>Edit or remove any company profile on the platform.</p>
          </div>
        </div>

        <div className="dash-layout">
          <DashSidebar role="admin" />

          <div>
            <div className="field" style={{ maxWidth: 320 }}>
              <input placeholder="Search by name or location…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>

            <div className="card">
              {loading ? (
                <Loader />
              ) : visible.length ? (
                visible.map((company) => (
                  <div key={company._id} style={{ borderBottom: "1px solid var(--line)", padding: "16px 0" }}>
                    {editing === company._id ? (
                      <div>
                        <div className="form-grid-2">
                          <div className="field" style={{ margin: 0 }}>
                            <label>Name</label>
                            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                          </div>
                          <div className="field" style={{ margin: 0 }}>
                            <label>Location</label>
                            <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                          </div>
                          <div className="field" style={{ margin: 0 }}>
                            <label>Industry</label>
                            <input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
                          </div>
                          <div className="field" style={{ margin: 0 }}>
                            <label>Website</label>
                            <input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
                          </div>
                        </div>
                        <div className="field" style={{ marginTop: 12, marginBottom: 12 }}>
                          <label>Description</label>
                          <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                        </div>
                        <div className="flex gap-8">
                          <button className="btn btn-primary btn-sm" onClick={() => saveEdit(company._id)} disabled={saving}>
                            {saving ? <span className="spinner" /> : "Save"}
                          </button>
                          <button className="btn btn-outline btn-sm" onClick={cancelEdit}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <div className="list-row" style={{ padding: 0, border: "none" }}>
                        <div className="flex gap-12" style={{ alignItems: "center" }}>
                          <CompanyLogo name={company.name} logo={company.logo} size="sm" />
                          <div>
                            <Link to={`/companies/${company._id}`}><b>{company.name}</b></Link>
                            <div className="muted" style={{ fontSize: "0.8125rem" }}>
                              {company.location} · {company.jobCount} job{company.jobCount === 1 ? "" : "s"} · Owner: {company.recruiter?.name || "—"}
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-8">
                          <button className="btn btn-outline btn-sm" onClick={() => startEdit(company)}>Edit</button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(company)}>Delete</button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="empty-state">
                  <h3>No companies found</h3>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminCompanies;
