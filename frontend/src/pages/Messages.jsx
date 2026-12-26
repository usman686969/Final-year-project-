import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import DashSidebar from "../components/DashSidebar.jsx";
import SafeImg from "../components/SafeImg.jsx";
import { resolveUploadUrl } from "../utils/uploads.js";
import { relativeTime } from "../utils/relativeTime.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useSocket, useSocketEvent } from "../context/SocketContext.jsx";

const timeLabel = (d) =>
  new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(d));

const Thread = ({ applicationId, onBack, onRead }) => {
  const [data, setData] = useState(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bodyRef = useRef(null);
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/messages/${applicationId}`);
      setData(res.data);
      onRead?.();
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't load this conversation");
    }
  }, [applicationId, onRead]);

  const { connected } = useSocket();

  useEffect(() => {
    setData(null);
    setError("");
  }, [applicationId]);

  // Load on open and re-sync after every socket (re)connect. New messages
  // arrive in real time below; the slow interval is only a fallback for
  // networks that block websockets.
  useEffect(() => {
    load();
    const t = setInterval(load, connected ? 60000 : 10000);
    return () => clearInterval(t);
  }, [load, connected]);

  useSocketEvent("message:new", ({ applicationId: threadId, message }) => {
    if (threadId !== applicationId) return;
    setData((d) => (d && !d.messages.some((m) => m._id === message._id) ? { ...d, messages: [...d.messages, message] } : d));
    // An incoming message in the open thread: mark it read on the server.
    if (!message.mine) load();
  });

  useEffect(() => {
    const n = data?.messages?.length || 0;
    if (bodyRef.current && n !== lastCount.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    lastCount.current = n;
  }, [data]);

  const send = async (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    setError("");
    try {
      const res = await api.post(`/messages/${applicationId}`, { text: value });
      setText("");
      // The socket may already have delivered it - avoid a duplicate bubble.
      setData((d) => (d && !d.messages.some((m) => m._id === res.data.message._id) ? { ...d, messages: [...d.messages, res.data.message] } : d));
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't send");
    } finally {
      setSending(false);
    }
  };

  if (!data) return error ? <div className="alert alert-error">{error}</div> : <Loader />;

  return (
    <div className="chat-thread">
      <div className="chat-head">
        <button type="button" className="chat-back" onClick={onBack} aria-label="Back to conversations">←</button>
        <div>
          <b>{data.jobTitle}</b>
          <div className="muted" style={{ fontSize: "0.78rem" }}>Application status: {data.status}</div>
        </div>
      </div>

      <div className="chat-body" ref={bodyRef}>
        {data.messages.length === 0 && (
          <p className="muted center" style={{ margin: "auto" }}>No messages yet — say hello and introduce yourself.</p>
        )}
        {data.messages.map((m) => (
          <div key={m._id} className={`chat-msg ${m.mine ? "mine" : "theirs"}`}>
            <div className="chat-bubble">{m.text}</div>
            <span className="chat-time">{timeLabel(m.createdAt)}</span>
          </div>
        ))}
      </div>

      {error && <div className="alert alert-error" style={{ margin: "0 12px 8px" }}>{error}</div>}

      {data.open ? (
        <form className="chat-input" onSubmit={send}>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Write a message…" />
          <button className="btn btn-primary" disabled={sending || !text.trim()}>Send</button>
        </form>
      ) : (
        <div className="chat-closed">
          {data.status === "Rejected"
            ? "This conversation is closed because the application was not taken forward."
            : "Chat opens once the recruiter shortlists this application."}
        </div>
      )}
    </div>
  );
};

const Messages = () => {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [conversations, setConversations] = useState(null);
  const active = params.get("app");

  const loadList = useCallback(() => {
    api.get("/messages/conversations").then((res) => setConversations(res.data.conversations)).catch(() => setConversations([]));
  }, []);

  const { connected } = useSocket();

  useEffect(() => {
    loadList();
    const t = setInterval(loadList, connected ? 120000 : 20000);
    return () => clearInterval(t);
  }, [loadList, connected]);

  // Any new message anywhere: refresh previews, order and unread counts.
  useSocketEvent("message:new", () => loadList());

  const role = user?.role === "recruiter" ? "recruiter" : "jobseeker";

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>Messages</h1>
            <p>Chat opens after a recruiter shortlists an application, so every conversation is relevant.</p>
          </div>
        </div>

        <div className="dash-layout">
          <DashSidebar role={role} />

          <div className={`chat-layout ${active ? "has-active" : ""}`}>
            <div className="chat-list card">
              {!conversations ? (
                <Loader />
              ) : conversations.length === 0 ? (
                <p className="muted center" style={{ padding: 20 }}>
                  {role === "recruiter"
                    ? "Shortlist an application to start a conversation."
                    : "When a recruiter shortlists you, you'll be able to chat here."}
                </p>
              ) : (
                conversations.map((c) => (
                  <button
                    type="button"
                    key={c.applicationId}
                    className={`chat-item ${active === c.applicationId ? "active" : ""}`}
                    onClick={() => setParams({ app: c.applicationId })}
                  >
                    <span className="avatar chat-item-avatar">
                      <SafeImg
                        src={c.withAvatar ? resolveUploadUrl(c.withAvatar) : ""}
                        fallback={(c.with || "?").charAt(0).toUpperCase()}
                      />
                    </span>
                    <span className="chat-item-body">
                      <span className="chat-item-top">
                        <b>{c.with}</b>
                        {c.lastAt && <span className="chat-item-when">{relativeTime(c.lastAt)}</span>}
                        {c.unread > 0 && <span className="notif-count" style={{ position: "static" }}>{c.unread}</span>}
                      </span>
                      <span className="chat-item-job">{c.jobTitle}{!c.open && " · closed"}</span>
                      <span className="chat-item-last">{c.lastMessage || "No messages yet"}</span>
                    </span>
                  </button>
                ))
              )}
            </div>

            <div className="chat-pane card">
              {active ? (
                <Thread applicationId={active} onBack={() => setParams({})} onRead={loadList} />
              ) : (
                <p className="muted center" style={{ margin: "auto", padding: 20 }}>Select a conversation</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Messages;
