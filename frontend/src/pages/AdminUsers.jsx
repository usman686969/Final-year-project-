import React, { useEffect, useState } from "react";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { resolveUploadUrl } from "../utils/uploads.js";
import DashSidebar from "../components/DashSidebar.jsx";
import SafeImg from "../components/SafeImg.jsx";
import { useUI } from "../context/UIContext.jsx";

// Neutral colours per role - red is reserved for problems (it previously
// made every job seeker look like an error).
const roleBadge = { admin: "badge-pending", recruiter: "badge-accepted", jobseeker: "badge-shortlisted" };

const AdminUsers = () => {
  const { user: currentUser } = useAuth();
  const { toast, confirm } = useUI();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");

  const fetchUsers = () => {
    setLoading(true);
    api
      .get("/admin/users")
      .then((res) => setUsers(res.data.users || []))
      .catch((err) => toast.error(err.response?.data?.message || "Couldn't load users"))
      .finally(() => setLoading(false));
  };

  useEffect(fetchUsers, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleStatus = async (u) => {
    if (u.isActive) {
      const ok = await confirm({
        title: `Deactivate ${u.name}?`,
        message: "They'll be signed out and won't be able to sign in until you activate the account again.",
        confirmLabel: "Deactivate",
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await api.put(`/admin/users/${u._id}/status`);
      setUsers((prev) => prev.map((x) => (x._id === u._id ? { ...x, isActive: !x.isActive } : x)));
      toast.success(`${u.name} ${u.isActive ? "deactivated" : "activated"}.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update user");
    }
  };

  const handleDelete = async (u) => {
    const extra =
      u.role === "recruiter"
        ? " Their company profile and all of its job postings will also be removed."
        : u.role === "jobseeker"
          ? " Their applications, resume, chats and saved jobs will also be removed."
          : "";
    const ok = await confirm({
      title: `Delete ${u.name}?`,
      message: `${u.email} will be permanently deleted.${extra} This cannot be undone.`,
      confirmLabel: "Delete account",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/admin/users/${u._id}`);
      setUsers((prev) => prev.filter((x) => x._id !== u._id));
      toast.success(`${u.name}'s account was deleted.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not delete user");
    }
  };

  const visible = users.filter((u) => {
    const matchesSearch = !search || u.name.toLowerCase().includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase());
    const matchesRole = roleFilter === "All" || u.role === roleFilter.toLowerCase();
    return matchesSearch && matchesRole;
  });

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>Manage Users</h1>
            <p>Search, activate, deactivate, or remove any platform account.</p>
          </div>
        </div>

        <div className="dash-layout">
          <DashSidebar role="admin" />

          <div>
            <div className="flex gap-12 mb-16" style={{ flexWrap: "wrap" }}>
              <div className="field" style={{ margin: 0, maxWidth: 280 }}>
                <input placeholder="Search by name or email…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <div className="flex gap-8">
                {["All", "Jobseeker", "Recruiter", "Admin"].map((f) => (
                  <button key={f} className={`btn btn-sm ${roleFilter === f ? "btn-primary" : "btn-outline"}`} onClick={() => setRoleFilter(f)}>
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="card">
              {loading ? (
                <Loader />
              ) : visible.length ? (
                visible.map((u) => (
                  <div className="list-row" key={u._id}>
                    <div className="flex gap-12" style={{ alignItems: "center" }}>
                      <span className="avatar" style={{ width: 38, height: 38, flexShrink: 0 }}>
                        <SafeImg src={u.profilePicture ? resolveUploadUrl(u.profilePicture) : ""} fallback={u.name?.charAt(0).toUpperCase()} />
                      </span>
                      <div>
                        <b>{u.name}</b> {u._id === currentUser._id && <span className="muted">(you)</span>}
                        <div className="muted" style={{ fontSize: "0.8125rem" }}>{u.email}</div>
                      </div>
                    </div>
                    <div className="flex gap-8" style={{ alignItems: "center" }}>
                      <span className={`badge ${roleBadge[u.role]}`}>{u.role}</span>
                      <span className={`badge ${u.isActive ? "badge-accepted" : "badge-rejected"}`}>
                        {u.isActive ? "Active" : "Deactivated"}
                      </span>
                      {u._id !== currentUser._id && (
                        <div className="row-btns">
                          <button className="btn btn-outline btn-sm" onClick={() => toggleStatus(u)}>
                            {u.isActive ? "Deactivate" : "Activate"}
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(u)}>Delete</button>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty-state">
                  <h3>No users found</h3>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminUsers;
