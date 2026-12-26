import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../api/axios.js";
import { useAuth } from "../context/AuthContext.jsx";
import { dashboardPathFor } from "../utils/roles.js";

// Landing page for the link in the verification email. Confirms the token,
// signs the user in and sends them on to their dashboard.
const VerifyEmail = () => {
  const { token } = useParams();
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "loading", message: "" });
  const sent = useRef(false); // StrictMode runs effects twice; the token is single-use

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    api
      .post(`/auth/verify-email/${token}`)
      .then((res) => {
        startSession(res.data.token, res.data.user);
        setState({ status: "success", message: res.data.message });
        const u = res.data.user;
        const next = u.role === "recruiter" && !u.company ? "/recruiter/company" : dashboardPathFor(u.role);
        setTimeout(() => navigate(next, { replace: true }), 1500);
      })
      .catch((err) => {
        setState({
          status: "error",
          message: err.response?.data?.message || "Couldn't verify your email. Please try again.",
        });
      });
  }, [token, startSession, navigate]);

  return (
    <div className="page">
      <div className="container">
        <div className="card auth-card center">
          <div className="brand-mark" style={{ margin: "0 auto 14px" }}>A</div>
          <h2>Email verification</h2>

          {state.status === "loading" && (
            <>
              <div className="spinner spinner-dark" style={{ margin: "16px auto" }} />
              <p className="muted">Confirming your email address…</p>
            </>
          )}

          {state.status === "success" && (
            <div className="alert alert-success">✓ {state.message} Taking you to your dashboard…</div>
          )}

          {state.status === "error" && (
            <>
              <div className="alert alert-error">{state.message}</div>
              <p className="muted" style={{ fontSize: "0.9rem" }}>
                Sign in with your email and password to request a new link.
              </p>
              <Link to="/login" className="btn btn-primary mt-16">Go to sign in</Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default VerifyEmail;
