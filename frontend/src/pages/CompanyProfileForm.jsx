import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FaLinkedin, FaFacebook, FaXTwitter } from "react-icons/fa6";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import AvatarUpload from "../components/AvatarUpload.jsx";
import Icon from "../components/Icon.jsx";
import CompanyLogo from "../components/CompanyLogo.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useUI } from "../context/UIContext.jsx";
import { IoSparkles } from "react-icons/io5";

const EMPTY = {
  name: "", tagline: "", description: "", location: "", industry: "", companySize: "",
  foundedYear: "", website: "", linkedin: "", twitter: "", facebook: "", benefits: [], logo: "",
  teamMembers: [], values: [], techStack: [],
};

const INDUSTRIES = [
  "Information Technology", "Software & SaaS", "Artificial Intelligence / Data", "E-commerce & Retail",
  "Banking & Finance", "Healthcare", "Education", "Marketing & Advertising", "Telecommunications",
  "Manufacturing", "Logistics & Supply Chain", "Construction & Real Estate", "Media & Entertainment",
  "Non-profit", "Other",
];
const SIZES = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"];
const PRESET_BENEFITS = [
  "Health insurance", "Remote / hybrid work", "Flexible hours", "Paid leave", "Performance bonus",
  "Training budget", "Provident fund", "Transport allowance", "Free meals", "Career growth", "Modern equipment", "Friendly team",
];

// Each item contributes to the "profile strength" meter.
const CHECKLIST = [
  { key: "logo", label: "Upload a logo", done: (f) => !!f.logo },
  { key: "tagline", label: "Add a one-line tagline", done: (f) => f.tagline.trim().length >= 10 },
  { key: "description", label: "Write a description of 150+ characters", done: (f) => f.description.trim().length >= 150 },
  { key: "industry", label: "Choose your industry", done: (f) => !!f.industry },
  { key: "companySize", label: "Select company size", done: (f) => !!f.companySize },
  { key: "foundedYear", label: "Add the year founded", done: (f) => !!f.foundedYear },
  { key: "website", label: "Add your website", done: (f) => !!f.website.trim() },
  { key: "benefits", label: "List at least 3 benefits", done: (f) => f.benefits.length >= 3 },
  { key: "team", label: "Introduce at least 2 team members", done: (f) => f.teamMembers.filter((m) => m.name.trim()).length >= 2 },
  { key: "tech", label: "List the technologies you use", done: (f) => f.techStack.length >= 3 },
  { key: "social", label: "Link a social profile", done: (f) => !!(f.linkedin || f.twitter || f.facebook).trim() },
];

const CompanyProfileForm = () => {
  const [form, setForm] = useState(EMPTY);
  const [companyId, setCompanyId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });
  const [customBenefit, setCustomBenefit] = useState("");
  const [valueDraft, setValueDraft] = useState("");
  const [techDraft, setTechDraft] = useState("");
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const { toast, confirm } = useUI();

  useEffect(() => {
    api.get("/companies/mine").then((res) => {
      const c = res.data.company;
      if (c) {
        setForm({
          ...EMPTY,
          ...c,
          foundedYear: c.foundedYear || "",
          benefits: c.benefits || [],
          teamMembers: (c.teamMembers || []).map((m) => ({ name: m.name || "", role: m.role || "", bio: m.bio || "", linkedin: m.linkedin || "" })),
          values: c.values || [], techStack: c.techStack || [],
          tagline: c.tagline || "", companySize: c.companySize || "", industry: c.industry || "",
          website: c.website || "", linkedin: c.linkedin || "", twitter: c.twitter || "", facebook: c.facebook || "",
        });
        setCompanyId(c._id);
      }
    })
      .catch((err) => setMessage({ type: "error", text: err.response?.data?.message || "Couldn't load your company profile. Please refresh the page." }))
      .finally(() => setLoading(false));
  }, []);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const toggleBenefit = (b) =>
    setForm((f) => ({
      ...f,
      benefits: f.benefits.includes(b) ? f.benefits.filter((x) => x !== b) : f.benefits.length < 12 ? [...f.benefits, b] : f.benefits,
    }));

  const addCustomBenefit = () => {
    const b = customBenefit.trim();
    if (b && b.length <= 40 && !form.benefits.includes(b) && form.benefits.length < 12) {
      setForm((f) => ({ ...f, benefits: [...f.benefits, b] }));
    }
    setCustomBenefit("");
  };

  const addTo = (key, draft, setDraft, max, maxLen) => {
    const v = draft.trim();
    if (v && v.length <= maxLen && !form[key].includes(v) && form[key].length < max) {
      setForm((f) => ({ ...f, [key]: [...f[key], v] }));
    }
    setDraft("");
  };
  const removeFrom = (key, v) => setForm((f) => ({ ...f, [key]: f[key].filter((x) => x !== v) }));

  const addMember = () =>
    setForm((f) => (f.teamMembers.length >= 12 ? f : { ...f, teamMembers: [...f.teamMembers, { name: "", role: "", bio: "", linkedin: "" }] }));
  const setMember = (i, field, value) =>
    setForm((f) => ({ ...f, teamMembers: f.teamMembers.map((m, idx) => (idx === i ? { ...m, [field]: value } : m)) }));
  const removeMember = (i) => setForm((f) => ({ ...f, teamMembers: f.teamMembers.filter((_, idx) => idx !== i) }));

  // A decent first draft from what's already filled in - recruiters stare at
  // an empty box far less when there's something to edit.
  const draftDescription = async () => {
    const parts = [];
    const name = form.name.trim() || "We";
    const where = form.location.trim() ? ` based in ${form.location.trim()}` : "";
    const ind = form.industry ? ` in the ${form.industry.toLowerCase()} space` : "";
    parts.push(`${name} is a${form.companySize ? ` ${form.companySize}-person` : ""} company${where}, working${ind}.`);
    if (form.foundedYear) parts.push(`Founded in ${form.foundedYear}, we've grown by focusing on quality work and the people behind it.`);
    parts.push("Our team values ownership, honest communication and continuous learning, and we give people room to do the best work of their careers.");
    if (form.benefits.length) parts.push(`What we offer: ${form.benefits.slice(0, 5).join(", ").toLowerCase()}.`);
    parts.push("If you're looking for a place where your work is noticed and your growth is supported, we'd love to hear from you.");
    if (form.description.trim()) {
      const ok = await confirm({
        title: "Replace your description?",
        message: "Your current description will be replaced with a fresh draft you can edit.",
        confirmLabel: "Replace",
      });
      if (!ok) return;
    }
    setForm((f) => ({ ...f, description: parts.join(" ") }));
  };

  const strength = useMemo(() => {
    const items = CHECKLIST.map((c) => ({ ...c, ok: c.done(form) }));
    const base = form.name.trim() && form.location.trim() && form.description.trim() ? 20 : 0;
    const pts = Math.round(items.filter((i) => i.ok).length / items.length * 80);
    return { items, pct: Math.min(100, base + pts) };
  }, [form]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ type: "", text: "" });
    const { logo, _id, recruiter, createdAt, updatedAt, __v, ...payload } = form;
    payload.foundedYear = form.foundedYear ? Number(form.foundedYear) : "";
    try {
      if (companyId) {
        const res = await api.put(`/companies/${companyId}`, payload);
        // reflect the server-normalised values (e.g. https:// added to links)
        setForm((f) => ({ ...f, ...res.data.company, foundedYear: res.data.company.foundedYear || "" }));
        setMessage({ type: "success", text: "Company profile updated successfully" });
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        const res = await api.post("/companies", payload);
        setCompanyId(res.data.company._id);
        setForm((f) => ({ ...f, ...res.data.company, foundedYear: res.data.company.foundedYear || "" }));
        // The account now has a company - keep the signed-in user in sync.
        refreshUser().catch(() => {});
        setMessage({ type: "success", text: "Company profile created — you can add a logo now, or go post your first job." });
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err) {
      setMessage({ type: "error", text: err.response?.data?.message || "Something went wrong" });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loader />;

  return (
    <div className="page">
      <div className="container">
        <h1>{companyId ? "Company Profile" : "Create Company Profile"}</h1>
        <p className="muted mb-24">
          A strong profile builds trust with candidates — and it's required before you can post jobs.
        </p>

        {message.text && <div className={`alert alert-${message.type}`}>{message.text}</div>}

        <div className="cp-layout">
          <form onSubmit={handleSubmit} className="cp-form">
            {/* Strength meter */}
            <div className="card cp-strength">
              <div className="flex-between" style={{ marginBottom: 8 }}>
                <b>Profile strength</b>
                <b style={{ color: strength.pct >= 80 ? "var(--success)" : "var(--ink)" }}>{strength.pct}%</b>
              </div>
              <div className="score-bar-track"><div style={{ width: `${strength.pct}%` }} /></div>
              {strength.items.some((i) => !i.ok) && (
                <ul className="cp-todo">
                  {strength.items.filter((i) => !i.ok).slice(0, 4).map((i) => <li key={i.key}>{i.label}</li>)}
                </ul>
              )}
            </div>

            {/* Branding */}
            <div className="card cp-section">
              <h3>Branding</h3>
              <div className="cp-brand-row">
                {companyId ? (
                  <div className="center">
                    <AvatarUpload
                      src={form.logo}
                      fallback={<Icon name="building" size={28} />}
                      shape="square"
                      size={84}
                      uploadUrl="/companies/logo"
                      fieldName="logo"
                      onUploaded={(data) => setForm((f) => ({ ...f, logo: data.company.logo }))}
                    />
                    <p className="field-hint">Click to change logo</p>
                  </div>
                ) : (
                  <p className="field-hint" style={{ maxWidth: 160 }}>Save the profile first, then you can upload a logo.</p>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="field">
                    <label htmlFor="name">Company name *</label>
                    <input id="name" name="name" required maxLength={100} value={form.name} onChange={handleChange} placeholder="Aurelius Tech Solutions" />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="tagline">Tagline</label>
                    <input id="tagline" name="tagline" maxLength={120} value={form.tagline} onChange={handleChange} placeholder="Building intelligent products for the modern workforce" />
                    <p className="field-hint">{form.tagline.length}/120 — shown under your name on your public page.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* About */}
            <div className="card cp-section">
              <div className="flex-between" style={{ marginBottom: 12 }}>
                <h3 style={{ margin: 0 }}>About the company</h3>
                <button type="button" className="btn btn-sm btn-outline" onClick={draftDescription}><IoSparkles className="i-inline" size={14} /> Draft for me</button>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="description">Description *</label>
                <textarea id="description" name="description" required rows={6} maxLength={3000} value={form.description} onChange={handleChange} placeholder="What does your company do, who are your customers, and what's it like to work with you?" />
                <p className="field-hint">
                  {form.description.length}/3000 {form.description.trim().length < 150 && "· aim for at least 150 characters"}
                </p>
              </div>
            </div>

            {/* Details */}
            <div className="card cp-section">
              <h3>Company details</h3>
              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="industry">Industry</label>
                  <select id="industry" name="industry" value={form.industry} onChange={handleChange}>
                    <option value="">Select industry…</option>
                    {form.industry && !INDUSTRIES.includes(form.industry) && <option>{form.industry}</option>}
                    {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="companySize">Company size</label>
                  <select id="companySize" name="companySize" value={form.companySize} onChange={handleChange}>
                    <option value="">Select size…</option>
                    {SIZES.map((s) => <option key={s} value={s}>{s} employees</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="location">Headquarters *</label>
                  <input id="location" name="location" required value={form.location} onChange={handleChange} placeholder="Lahore, Pakistan" />
                </div>
                <div className="field">
                  <label htmlFor="foundedYear">Year founded</label>
                  <input id="foundedYear" name="foundedYear" type="number" min="1800" max={new Date().getFullYear()} value={form.foundedYear} onChange={handleChange} placeholder="2018" />
                </div>
              </div>
            </div>

            {/* Benefits */}
            <div className="card cp-section">
              <div className="flex-between" style={{ marginBottom: 4 }}>
                <h3 style={{ margin: 0 }}>Perks &amp; benefits</h3>
                <span className="muted" style={{ fontSize: "0.8rem" }}>{form.benefits.length}/12 selected</span>
              </div>
              <p className="field-hint" style={{ marginTop: 0 }}>Candidates compare these — pick what you genuinely offer.</p>
              <div className="cp-chips">
                {[...PRESET_BENEFITS, ...form.benefits.filter((b) => !PRESET_BENEFITS.includes(b))].map((b) => (
                  <button
                    type="button"
                    key={b}
                    className={form.benefits.includes(b) ? "on" : ""}
                    onClick={() => toggleBenefit(b)}
                    aria-pressed={form.benefits.includes(b)}
                  >
                    {form.benefits.includes(b) ? "✓ " : "+ "}{b}
                  </button>
                ))}
              </div>
              <div className="flex gap-8" style={{ marginTop: 12 }}>
                <input
                  style={{ flex: 1, minWidth: 0 }}
                  value={customBenefit}
                  maxLength={40}
                  onChange={(e) => setCustomBenefit(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustomBenefit(); } }}
                  placeholder="Add your own, e.g. Gym membership"
                />
                <button type="button" className="btn btn-outline" onClick={addCustomBenefit}>Add</button>
              </div>
            </div>

            {/* Team */}
            <div className="card cp-section">
              <div className="flex-between" style={{ marginBottom: 4 }}>
                <h3 style={{ margin: 0 }}>Meet the team</h3>
                <span className="muted" style={{ fontSize: "0.8rem" }}>{form.teamMembers.length}/12</span>
              </div>
              <p className="field-hint" style={{ marginTop: 0 }}>Candidates like knowing who they'd work with. Only add people who are happy to be listed.</p>
              {form.teamMembers.map((m, i) => (
                <div className="cp-member" key={i}>
                  <div className="form-grid-2">
                    <div className="field">
                      <label>Name *</label>
                      <input value={m.name} maxLength={60} onChange={(e) => setMember(i, "name", e.target.value)} placeholder="Ayesha Khan" />
                    </div>
                    <div className="field">
                      <label>Role</label>
                      <input value={m.role} maxLength={80} onChange={(e) => setMember(i, "role", e.target.value)} placeholder="Head of Engineering" />
                    </div>
                  </div>
                  <div className="field">
                    <label>Short bio</label>
                    <input value={m.bio} maxLength={200} onChange={(e) => setMember(i, "bio", e.target.value)} placeholder="10 years building products; loves mentoring juniors." />
                  </div>
                  <div className="flex gap-8" style={{ alignItems: "center" }}>
                    <input style={{ flex: 1, minWidth: 0 }} value={m.linkedin} onChange={(e) => setMember(i, "linkedin", e.target.value)} placeholder="LinkedIn (optional)" />
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => removeMember(i)}>Remove</button>
                  </div>
                </div>
              ))}
              <button type="button" className="btn btn-outline" onClick={addMember} disabled={form.teamMembers.length >= 12}>+ Add team member</button>
            </div>

            {/* Culture */}
            <div className="card cp-section">
              <h3>Culture &amp; technology</h3>
              <div className="field">
                <label>Our values ({form.values.length}/8)</label>
                <div className="cp-chips" style={{ marginBottom: 8 }}>
                  {form.values.map((v) => <button type="button" className="on" key={v} onClick={() => removeFrom("values", v)}>{v} ×</button>)}
                </div>
                <div className="flex gap-8">
                  <input style={{ flex: 1, minWidth: 0 }} value={valueDraft} maxLength={60} onChange={(e) => setValueDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTo("values", valueDraft, setValueDraft, 8, 60); } }}
                    placeholder="e.g. Ownership, Honest feedback" />
                  <button type="button" className="btn btn-outline" onClick={() => addTo("values", valueDraft, setValueDraft, 8, 60)}>Add</button>
                </div>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Technologies we use ({form.techStack.length}/15)</label>
                <div className="cp-chips" style={{ marginBottom: 8 }}>
                  {form.techStack.map((v) => <button type="button" className="on" key={v} onClick={() => removeFrom("techStack", v)}>{v} ×</button>)}
                </div>
                <div className="flex gap-8">
                  <input style={{ flex: 1, minWidth: 0 }} value={techDraft} maxLength={30} onChange={(e) => setTechDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTo("techStack", techDraft, setTechDraft, 15, 30); } }}
                    placeholder="e.g. React, Node.js, MongoDB" />
                  <button type="button" className="btn btn-outline" onClick={() => addTo("techStack", techDraft, setTechDraft, 15, 30)}>Add</button>
                </div>
              </div>
            </div>

            {/* Links */}
            <div className="card cp-section">
              <h3>Online presence</h3>
              <div className="field">
                <label htmlFor="website">Website</label>
                <input id="website" name="website" value={form.website} onChange={handleChange} placeholder="www.example.com" />
              </div>
              <div className="form-grid-3">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="linkedin"><FaLinkedin style={{ verticalAlign: "-2px" }} /> LinkedIn</label>
                  <input id="linkedin" name="linkedin" value={form.linkedin} onChange={handleChange} placeholder="linkedin.com/company/…" />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="twitter"><FaXTwitter style={{ verticalAlign: "-2px" }} /> X / Twitter</label>
                  <input id="twitter" name="twitter" value={form.twitter} onChange={handleChange} placeholder="x.com/…" />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="facebook"><FaFacebook style={{ verticalAlign: "-2px" }} /> Facebook</label>
                  <input id="facebook" name="facebook" value={form.facebook} onChange={handleChange} placeholder="facebook.com/…" />
                </div>
              </div>
            </div>

            <div className="cp-actions">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? <span className="spinner" /> : companyId ? "Save changes" : "Create company"}
              </button>
              {companyId && (
                <>
                  <button type="button" className="btn btn-outline" onClick={() => navigate(`/companies/${companyId}`)}>View public page</button>
                  <button type="button" className="btn btn-outline" onClick={() => navigate("/recruiter/jobs/new")}>Post a job</button>
                </>
              )}
            </div>
          </form>

          {/* Live preview */}
          <aside className="cp-preview">
            <div className="muted" style={{ fontSize: "0.78rem", fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase", marginBottom: 8 }}>
              How candidates see you
            </div>
            <div className="card">
              <div className="company-card-head">
                <CompanyLogo name={form.name} logo={form.logo} size="lg" />
                <div style={{ minWidth: 0 }}>
                  <h3 style={{ marginBottom: 2, overflowWrap: "anywhere" }}>{form.name || "Your company name"}</h3>
                  <div className="muted" style={{ fontSize: "0.85rem", overflowWrap: "anywhere" }}>{form.tagline || "Your tagline appears here"}</div>
                </div>
              </div>
              <div className="meta" style={{ marginBottom: 12 }}>
                {form.location && <span><Icon name="pin" size={14} />{form.location}</span>}
                {form.industry && <span><Icon name="building" size={14} />{form.industry}</span>}
                {form.companySize && <span><Icon name="users" size={14} />{form.companySize}</span>}
                {form.foundedYear && <span><Icon name="clock" size={14} />Since {form.foundedYear}</span>}
              </div>
              <p style={{ fontSize: "0.88rem", whiteSpace: "pre-line", overflowWrap: "anywhere", margin: "0 0 12px" }}>
                {form.description ? form.description.slice(0, 220) + (form.description.length > 220 ? "…" : "") : <span className="muted">Your description appears here.</span>}
              </p>
              {form.benefits.length > 0 && (
                <div className="chips">
                  {form.benefits.slice(0, 5).map((b) => <span className="tag" key={b}>{b}</span>)}
                  {form.benefits.length > 5 && <span className="tag">+{form.benefits.length - 5}</span>}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default CompanyProfileForm;
