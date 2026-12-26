import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IoNotificationsOutline } from "react-icons/io5";
import api from "../api/axios.js";
import { relativeTime } from "../utils/relativeTime.js";
import { useSocket, useSocketEvent } from "../context/SocketContext.jsx";

// New notifications arrive instantly over the socket; this slow poll is only
// a safety net (e.g. a network that blocks websockets).
const POLL_MS = 120000;

const NotificationBell = () => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef(null);
  const navigate = useNavigate();

  const load = useCallback(() => {
    api.get("/notifications").then((res) => {
      setItems(res.data.notifications || []);
      setUnread(res.data.unread || 0);
    }).catch(() => {});
  }, []);

  const { connected } = useSocket();

  // Initial load, plus a re-sync after every (re)connect so nothing pushed
  // while offline is missed. The interval is just a fallback.
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, POLL_MS);
    return () => clearInterval(t);
  }, [load, connected]);

  // Real-time push from the server.
  useSocketEvent("notification:new", (n) => {
    setItems((prev) => (prev.some((x) => x._id === n._id) ? prev : [n, ...prev].slice(0, 30)));
    if (!n.read) setUnread((u) => u + 1);
  });

  // close on outside click / Escape
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const openItem = async (n) => {
    setOpen(false);
    if (!n.read) {
      setItems((prev) => prev.map((x) => (x._id === n._id ? { ...x, read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
      api.put(`/notifications/${n._id}/read`).catch(() => {});
    }
    if (n.link) navigate(n.link);
  };

  const markAll = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, read: true })));
    setUnread(0);
    api.put("/notifications/read-all").catch(() => {});
  };

  const clearAll = async () => {
    const previous = items;
    setItems([]);
    setUnread(0);
    try {
      await api.delete("/notifications");
    } catch {
      // Couldn't delete on the server - put them back instead of lying.
      setItems(previous);
      setUnread(previous.filter((x) => !x.read).length);
    }
  };

  return (
    <div className="notif" ref={ref}>
      <button
        type="button"
        className="notif-btn"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        onClick={() => { setOpen((o) => !o); if (!open) load(); }}
      >
        <IoNotificationsOutline size={21} />
        {unread > 0 && <span className="notif-count">{unread > 9 ? "9+" : unread}</span>}
      </button>

      {open && (
        <div className="notif-panel" role="menu">
          <div className="notif-head">
            <b>Notifications</b>
            <span style={{ display: "flex", gap: 12 }}>
              {unread > 0 && <button type="button" onClick={markAll}>Mark all read</button>}
              {items.length > 0 && <button type="button" onClick={clearAll}>Clear all</button>}
            </span>
          </div>
          <div className="notif-list">
            {items.length ? (
              items.map((n) => (
                <button type="button" key={n._id} className={`notif-item${n.read ? "" : " unread"}`} onClick={() => openItem(n)}>
                  <span className="notif-dot" aria-hidden="true" />
                  <span className="notif-body">
                    <b>{n.title}</b>
                    {n.message && <span>{n.message}</span>}
                    <em>{relativeTime(n.createdAt)}</em>
                  </span>
                </button>
              ))
            ) : (
              <div className="notif-empty">You're all caught up.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
