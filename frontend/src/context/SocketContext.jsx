import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { useAuth } from "./AuthContext.jsx";
import { TOKEN_KEY } from "../api/axios.js";

// The socket server lives on the same host as the API. With the default
// VITE_API_URL=/api that's this origin (Vite proxies /socket.io in dev);
// with a full URL (production) it's that URL's origin.
const API_BASE = import.meta.env.VITE_API_URL || "/api";
const SOCKET_URL = /^https?:\/\//i.test(API_BASE) ? new URL(API_BASE).origin : undefined;

const SocketContext = createContext({ socket: null, connected: false });

/**
 * One authenticated socket per signed-in tab. Components subscribe to
 * server pushes with useSocketEvent(). When signed out, no socket exists.
 */
export const SocketProvider = ({ children }) => {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!user || !token) {
      setSocket(null);
      setConnected(false);
      return undefined;
    }

    const s = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnectionDelayMax: 10000,
    });
    s.on("connect", () => setConnected(true));
    s.on("disconnect", () => setConnected(false));
    setSocket(s);

    return () => {
      s.removeAllListeners();
      s.disconnect();
    };
  }, [user?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  return <SocketContext.Provider value={{ socket, connected }}>{children}</SocketContext.Provider>;
};

export const useSocket = () => useContext(SocketContext);

/**
 * Subscribes to a server event for the lifetime of the component. The
 * handler can change between renders without re-subscribing.
 */
export const useSocketEvent = (event, handler) => {
  const { socket } = useSocket();
  const saved = useRef(handler);
  saved.current = handler;

  useEffect(() => {
    if (!socket) return undefined;
    const listener = (payload) => saved.current?.(payload);
    socket.on(event, listener);
    return () => {
      socket.off(event, listener);
    };
  }, [socket, event]);
};
