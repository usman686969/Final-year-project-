import React, { useState } from "react";
import api from "../api/axios.js";
import { localInputValue, userTimeZone } from "../utils/dateFormat.js";
import Modal from "./Modal.jsx";
import { useUI } from "../context/UIContext.jsx";

// Recruiter proposes up to 3 interview slots for one application.
const InterviewModal = ({ application, existing, onClose, onSaved }) => {
  const [slots, setSlots] = useState(["", "", ""]);
  const [mode, setMode] = useState(existing?.mode || "Online");
  const [location, setLocation] = useState(existing?.location || "");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const tz = userTimeZone();
  const { toast } = useUI();
  const min = localInputValue(new Date(Date.now() + 10 * 60 * 1000));

  const submit = async (e) => {
    e.preventDefault();
    const chosen = slots.filter(Boolean).map((v) => new Date(v).toISOString());
    if (!chosen.length) return setError("Pick at least one time slot");
    setSaving(true);
    setError("");
    try {
      const res = await api.post("/interviews", { applicationId: application._id, slots: chosen, mode, location, note, timeZone: tz });
      toast.success(`Interview invitation sent to ${application.seeker?.name || "the candidate"}.`);
      onSaved(res.data.interview);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't schedule the interview");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal as="form" onClose={onClose} label="Schedule interview" maxWidth={520} onSubmit={submit}>
        <div className="flex-between mb-16">
          <h3 style={{ margin: 0 }}>{existing ? "Propose new times" : "Schedule interview"}</h3>
          <button type="button" className="btn btn-sm btn-outline" onClick={onClose}>Close</button>
        </div>
        <p className="muted" style={{ marginTop: 0, fontSize: "0.875rem" }}>
          With <b>{application.seeker?.name}</b> for <b>{application.job?.title}</b>. Offer up to 3 times — they pick one.
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        {slots.map((v, i) => (
          <div className="field" key={i}>
            <label htmlFor={`slot-${i}`}>Option {i + 1}{i === 0 ? " *" : ""}</label>
            <input id={`slot-${i}`} type="datetime-local" min={min} value={v} required={i === 0}
              onChange={(e) => setSlots((s) => s.map((x, j) => (j === i ? e.target.value : x)))} />
          </div>
        ))}
        <p className="field-hint" style={{ marginTop: -6 }}>Times are in your timezone ({tz}); the candidate sees them in theirs.</p>

        <div className="field">
          <label htmlFor="iv-mode">Format</label>
          <select id="iv-mode" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option>Online</option><option>In-person</option><option>Phone</option>
          </select>
        </div>
        {mode !== "Phone" && (
          <div className="field">
            <label htmlFor="iv-loc">{mode === "Online" ? "Meeting link" : "Address"} *</label>
            <input id="iv-loc" value={location} required maxLength={300} onChange={(e) => setLocation(e.target.value)}
              placeholder={mode === "Online" ? "https://meet.google.com/…" : "Office address, floor, landmark"} />
          </div>
        )}
        <div className="field">
          <label htmlFor="iv-note">Note to candidate (optional)</label>
          <textarea id="iv-note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What to prepare, who they'll meet…" />
        </div>

        <button type="submit" className="btn btn-primary btn-block" disabled={saving}>{saving ? <span className="spinner" /> : "Send invitation"}</button>
    </Modal>
  );
};

export default InterviewModal;
