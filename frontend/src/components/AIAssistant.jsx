import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Icon from "./Icon.jsx";
import { formatSalaryRange } from "../utils/currency.js";
import { IoSparkles, IoLocationOutline, IoSend } from "react-icons/io5";

const GREETING = {
  role: "bot",
  text: "Hi! I'm the Aurelius AI job assistant. Tell me what you're looking for — a skill (React, Python…), a city, \"remote\", or a job type — and I'll pull matching openings for you.",
};

const SUGGESTIONS = [
  "All jobs",
  "Remote React jobs",
  "Full-time jobs in Lahore",
  "Entry level Python roles",
  "Internships",
];

const AIAssistant = () => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([GREETING]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  // Last search the assistant understood - sent back so follow-ups like
  // "full-time" or "70000 to 100000" refine it instead of starting over.
  const [context, setContext] = useState(null);
  const bodyRef = useRef(null);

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
      const res = await api.post("/assistant/query", { message: trimmed, context });
      if (res.data.context) setContext(res.data.context);
      setMessages((m) => [
        ...m,
        { role: "bot", text: res.data.reply, jobs: res.data.jobs, total: res.data.total, suggestions: res.data.suggestions },
      ]);
    } catch (err) {
      setMessages((m) => [
        ...m,
        { role: "bot", text: "Sorry, I couldn't reach the job search service right now. Please try again in a moment." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <>
      {open && (
        <div className="ai-panel">
          <div className="ai-panel-head">
            <div>
              <h4><IoSparkles className="i-inline" size={14} /> Aurelius AI Assistant</h4>
              <span>Ask me to find a job for you</span>
            </div>
            <button className="ai-panel-close" onClick={() => setOpen(false)} aria-label="Close assistant">×</button>
          </div>

          <div className="ai-panel-body" ref={bodyRef}>
            {messages.map((m, i) => (
              <div key={i} className={`ai-msg ${m.role === "user" ? "ai-msg-user" : "ai-msg-bot"}`}>
                <div className="ai-msg-text">{m.text}</div>
                {m.jobs?.map((job) => (
                  <Link to={`/jobs/${job._id}`} className="ai-job-mini" key={job._id} onClick={() => setOpen(false)}>
                    <b>
                      {job.title}
                      {job.matchScore != null && <em className="ai-match">{job.matchScore}% match</em>}
                    </b>
                    <span className="muted">{job.company?.name} · <IoLocationOutline className="i-inline" size={12} /> {job.location}</span>
                    {formatSalaryRange(job.salaryMin, job.salaryMax) && (
                      <span className="ai-job-salary">{formatSalaryRange(job.salaryMin, job.salaryMax)}</span>
                    )}
                  </Link>
                ))}
                {m.total > (m.jobs?.length || 0) && (
                  <Link to="/jobs" className="ai-see-all" onClick={() => setOpen(false)}>See all {m.total} on the Jobs page →</Link>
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

          {messages.length < 3 && (
            <div className="ai-suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => sendMessage(s)}>{s}</button>
              ))}
            </div>
          )}

          <form className="ai-panel-input" onSubmit={handleSubmit}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. all jobs, or 70000 to 100000"
            />
            <button type="submit" disabled={loading || !input.trim()} aria-label="Send message"><IoSend size={16} /></button>
          </form>
        </div>
      )}

      <button className="ai-fab" onClick={() => setOpen((o) => !o)} aria-label={open ? "Close AI job assistant" : "Open AI job assistant"}>
        <Icon name={open ? "close" : "chat"} size={24} strokeWidth={2} />
      </button>
    </>
  );
};

export default AIAssistant;
