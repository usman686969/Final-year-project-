import React, { useState } from "react";
import api from "../api/axios.js";
import { IoMailOutline } from "react-icons/io5";

/**
 * "Check your inbox" panel shown after sign-up, and on the sign-in page when
 * an unverified account tries to log in. Lets the user request a new link.
 */
const VerifyEmailNotice = ({ email, message, previewUrl: initialPreview }) => {
  const [state, setState] = useState({ status: "idle", text: "" });
  const [previewUrl, setPreviewUrl] = useState(initialPreview || null);

  const resend = async () => {
    setState({ status: "loading", text: "" });
    try {
      const res = await api.post("/auth/resend-verification", { email });
      setPreviewUrl(res.data.previewUrl || null);
      setState({ status: "success", text: res.data.message });
    } catch (err) {
      setState({ status: "error", text: err.response?.data?.message || "Couldn't send the email. Please try again." });
    }
  };

  return (
    <div className="alert alert-success" role="status">
      <p style={{ margin: 0, fontWeight: 700 }}><IoMailOutline className="i-inline" size={17} /> Verify your email</p>
      <p style={{ margin: "6px 0 0" }}>
        {message || "We've sent a verification link to"} <b>{email}</b>. Open it to activate your account — the link
        is valid for 24 hours. Don't forget to check your spam folder.
      </p>

      {previewUrl && (
        <p style={{ margin: "8px 0 0" }}>
          Dev mode (no real email server configured) —{" "}
          <a href={previewUrl} target="_blank" rel="noopener noreferrer">open the sent email</a>.
        </p>
      )}

      <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-sm btn-outline" onClick={resend} disabled={state.status === "loading"}>
          {state.status === "loading" ? <span className="spinner spinner-dark" /> : "Resend link"}
        </button>
        {state.status === "success" && <span style={{ fontSize: "0.85rem" }}>{state.text}</span>}
        {state.status === "error" && <span style={{ fontSize: "0.85rem", color: "var(--danger)" }}>{state.text}</span>}
      </div>
    </div>
  );
};

export default VerifyEmailNotice;
