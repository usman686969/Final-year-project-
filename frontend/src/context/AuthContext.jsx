import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import api, { SESSION_EXPIRED_EVENT, TOKEN_KEY, USER_KEY } from "../api/axios.js";

const AuthContext = createContext(null);

// A corrupted / hand-edited localStorage value must not crash the whole app
// on startup (JSON.parse throws).
const readStoredUser = () => {
  try {
    const stored = localStorage.getItem(USER_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    localStorage.removeItem(USER_KEY);
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(readStoredUser);
  const [loading, setLoading] = useState(true);

  const saveSession = useCallback((token, nextUser) => {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    api
      .get("/auth/me")
      .then((res) => saveSession(null, res.data.user))
      .catch((err) => {
        // Only a rejected token ends the session - a network blip while the
        // backend restarts shouldn't sign everyone out.
        if (err.response?.status === 401) logout();
      })
      .finally(() => setLoading(false));
  }, [saveSession, logout]);

  // The API interceptor signals an expired / revoked token.
  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, logout);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, logout);
  }, [logout]);

  const login = async (email, password) => {
    const res = await api.post("/auth/login", { email, password });
    saveSession(res.data.token, res.data.user);
    return res.data.user;
  };

  // New accounts must verify their email before they get a session, so this
  // returns the server's response ({ requiresVerification, email, message,
  // previewUrl? }) instead of signing in.
  const register = async (name, email, password, role) => {
    const res = await api.post("/auth/register", { name, email, password, role });
    if (res.data.token) saveSession(res.data.token, res.data.user);
    return res.data;
  };

  // Used by the email-verification page, which receives a token directly.
  const startSession = (token, nextUser) => saveSession(token, nextUser);

  // Exchanges a Google ID token (from Google Identity Services) for our own JWT.
  // `role` is only used the first time this Google account signs in (i.e. when
  // it triggers account creation) - it's ignored for an existing account.
  const loginWithGoogle = async (credential, role) => {
    const res = await api.post("/auth/google", { credential, role });
    saveSession(res.data.token, res.data.user);
    return res.data.user;
  };

  const refreshUser = async () => {
    const res = await api.get("/auth/me");
    saveSession(null, res.data.user);
    return res.data.user;
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, loginWithGoogle, logout, refreshUser, startSession }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
