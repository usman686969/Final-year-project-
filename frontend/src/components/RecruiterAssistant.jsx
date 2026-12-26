import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/axios.js";
import Icon from "./Icon.jsx";
import { IoSparkles, IoSend } from "react-icons/io5";
import { applyPostingPatch, getPostingDraft, isPostingFormOpen } from "../utils/postingBridge.js";

const GREETING = {
  role: "bot",
  text: "Hi! I'm your job-posting assistant. Tell me who you want to hire — e.g. “I need a React developer, 2 years, Lahore” — and I'll fill in the title, skills, salary and a ready-to-post description. You can also ask for just one thing at a time.",
  suggestions: [
    { label: "Hire a React developer", message: "I need a React developer, 2 years, Lahore" },
    { label: "Hire a UI/UX designer", message: "I need a UI/UX designer" },
    { label: "Hire a marketer", message: "I need a digital marketing specialist" },
    { label: "Review my post", message: "review my job post" },
  ],
};

const FIELD_LABELS = {
  title: "title",
  skillsRequired: "skills",
  experienceLevel: "level",
  jobType: "job type",
  salaryMin: "salary",
  salaryMax: "salary",
  description: "description",
  location: "location",
};

const RecruiterAssistant = () => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([GREETING]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bodyRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [messages, open, loading]);

  const sendMessage = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setMessages((m) => [...m, { role: "user", text: trimmed }]);
    setInput("");
    setLoading(true);
    try {
      const res = await api.post("/assistant/recruiter", { message: trimmed, draft: getPostingDraft() });
      setMessages((m) => [...m, { role: "bot", ...res.data }]);
    } catch (err) {
      setMessages((m) => [
        ...m,
        { role: "bot", text: err.response?.data?.message || "Sorry, I couldn't reach the assistant right now. Please try again." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const applyPatch = (index, patch) => {
    const appliedNow = applyPostingPatch(patch);
    if (!appliedNow) navigate("/recruiter/jobs/new");
    setMessages((m) => m.map((msg, i) => (i === index ? { ...msg, applied: appliedNow ? "now" : "queued" } : msg)));
  };

  const describePatch = (patch) => [...new Set(Object.keys(patch).map((k) => FIELD_LABELS[k] || k))].join(", ");

  return (
    <>
      {open && (
        <div className="ai-panel">
          <div className="ai-panel-head">
            <div>
              <h4><IoSparkles className="i-inline" size={14} /> Job Posting Assistant</h4>
              <span>{isPostingFormOpen() ? "I can fill the form you have open" : "Open “Post a job” and I'll fill it for you"}</span>
            </div>
            <button className="ai-panel-close" onClick={() => setOpen(false)} aria-label="Close assistant">×</button>
          </div>

          <div className="ai-panel-body" ref={bodyRef}>
            {messages.map((m, i) => (
              <div key={i} className={`ai-msg ${m.role === "user" ? "ai-msg-user" : "ai-msg-bot"}`}>
                <div className="ai-msg-text">{m.text || m.reply}</div>

                {m.preview && (
                  <details className="ai-preview">
                    <summary>Preview description</summary>
                    <pre>{m.preview}</pre>
                  </details>
                )}

                {m.patch && (
                  <div style={{ marginTop: 10 }}>
                    {m.applied ? (
                      <span className="ai-applied">
                        {m.applied === "now" ? "✓ Applied to the form" : "✓ Opening the form — it will be filled in"}
                      </span>
                    ) : (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => applyPatch(i, m.patch)}>
                        Apply to form <span style={{ opacity: 0.8, fontWeight: 400 }}>({describePatch(m.patch)})</span>
                      </button>
                    )}
                  </div>
                )}

                {i === messages.length - 1 && !loading && m.suggestions?.length > 0 && (
                  <div className="ai-chips">
                    {m.suggestions.map((c) => (
                      <button type="button" key={c.label} onClick={() => sendMessage(c.message)}>{c.label}</button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="ai-msg ai-msg-bot">
                <div className="ai-typing"><span /><span /><span /></div>
              </div>
            )}
          </div>

          <form className="ai-panel-input" onSubmit={(e) => { e.preventDefault(); sendMessage(input); }}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. I need a Flutter developer, 3 years"
            />
            <button type="submit" disabled={loading || !input.trim()} aria-label="Send message"><IoSend size={16} /></button>
          </form>
        </div>
      )}

      <button className="ai-fab" onClick={() => setOpen((o) => !o)} aria-label={open ? "Close job posting assistant" : "Open job posting assistant"}>
        <Icon name={open ? "close" : "chat"} size={24} strokeWidth={2} />
      </button>
    </>
  );
};

export default RecruiterAssistant;
