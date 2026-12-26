import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { loadGoogleScript, GOOGLE_LOAD_TIMEOUT } from "../utils/googleAuth.js";
import { IoLockClosedOutline } from "react-icons/io5";

// A real Google OAuth client ID always ends in .apps.googleusercontent.com.
// This lets us detect an unfilled placeholder (e.g. from .env.example) and
// skip contacting Google's servers entirely, instead of letting the Google
// library throw a confusing "client ID not found" (403) in the console.
const GOOGLE_CLIENT_ID_PATTERN = /^[\w-]+\.apps\.googleusercontent\.com$/;

/**
 * Renders Google's official "Continue with Google" button and exchanges
 * the resulting ID token for an Aurelius AI session via the backend.
 *
 * Props:
 *  - role:      "jobseeker" | "recruiter" - only applied if this Google
 *               account doesn't have an Aurelius AI account yet.
 *  - onSuccess: (user) => void
 *  - onError:   (message) => void
 */
const GoogleAuthButton = ({ role, onSuccess, onError }) => {
  const btnRef = useRef(null);
  const { loginWithGoogle } = useAuth();
  // loading | ready | unconfigured | blocked | rejected
  const [status, setStatus] = useState("loading");
  // Bumping this re-runs the effect, so "Try again" is a real retry.
  const [attempt, setAttempt] = useState(0);
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
  const isConfigured = GOOGLE_CLIENT_ID_PATTERN.test(clientId);

  // Google's callback is registered once, so it must read the LATEST props.
  // Capturing `role` directly meant switching to "Recruiter" on the Register
  // page after the button loaded still created a Job Seeker account.
  const latest = useRef({ role, onSuccess, onError, loginWithGoogle });
  latest.current = { role, onSuccess, onError, loginWithGoogle };

  useEffect(() => {
    if (!isConfigured) {
      setStatus("unconfigured");
      return;
    }

    let cancelled = false;
    setStatus("loading");

    const handleCredential = async (response) => {
      const { role: currentRole, onSuccess: ok, onError: fail, loginWithGoogle: signIn } = latest.current;
      try {
        const user = await signIn(response.credential, currentRole);
        ok?.(user);
      } catch (err) {
        fail?.(err.response?.data?.message || "Google sign-in failed. Please try again.");
      }
    };

    loadGoogleScript()
      .then((google) => {
        if (cancelled) return;

        // Loading succeeded, so anything that throws from here on is a
        // configuration problem - almost always this exact origin missing
        // from "Authorised JavaScript origins" for the client ID. Reporting
        // that as "check your connection" sends people hunting the wrong bug.
        try {
          google.accounts.id.initialize({
            client_id: clientId,
            callback: handleCredential,
            auto_select: false,
          });
          if (btnRef.current) {
            btnRef.current.innerHTML = "";
            google.accounts.id.renderButton(btnRef.current, {
              theme: "outline",
              size: "large",
              shape: "pill",
              // Google's button has a fixed pixel width (200-400): fit it to the
              // available space so it never overflows on narrow phones.
              width: Math.max(200, Math.min(360, (btnRef.current.parentElement?.clientWidth || 360) - 2)),
              text: "continue_with",
            });
          }
          setStatus("ready");
        } catch (err) {
          console.error(
            "[GoogleAuthButton] Google Identity Services loaded but could not start. " +
              `Check that this page's origin (${window.location.origin}) is listed under ` +
              "\"Authorised JavaScript origins\" for this client ID in Google Cloud Console.",
            err
          );
          if (!cancelled) setStatus("rejected");
        }
      })
      .catch((err) => {
        console.error(
          "[GoogleAuthButton] Could not load https://accounts.google.com/gsi/client " +
            `(${err.message === GOOGLE_LOAD_TIMEOUT ? "timed out" : "request blocked or failed"}). ` +
            "A tracker/ad blocker or strict browser privacy setting is the usual cause.",
          err
        );
        if (!cancelled) setStatus("blocked");
      });

    return () => {
      cancelled = true;
    };
  }, [isConfigured, clientId, attempt]);

  if (status === "unconfigured") {
    return (
      <div className="gsi-placeholder" title="Set a real VITE_GOOGLE_CLIENT_ID in frontend/.env to enable Google sign-in">
        <IoLockClosedOutline size={15} aria-hidden="true" /> Google sign-in isn't configured yet
      </div>
    );
  }

  if (status === "blocked" || status === "rejected") {
    const blocked = status === "blocked";
    return (
      <div style={{ width: "100%" }}>
        <button
          type="button"
          className="btn btn-outline btn-block"
          onClick={() => setAttempt((n) => n + 1)}
        >
          Try Google sign-in again
        </button>
        <p className="muted" style={{ fontSize: "0.8125rem", marginTop: 8, textAlign: "center" }}>
          {blocked
            ? "Google's sign-in script didn't load — an ad/tracker blocker or strict privacy setting usually causes this. You can still sign in with your email below."
            : "Google sign-in isn't accepting this address yet. See the console for details — you can still sign in with your email below."}
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", justifyContent: "center", minHeight: 44, width: "100%", overflow: "hidden" }}>
      {status === "loading" && <span className="muted" style={{ fontSize: "0.875rem" }}>Loading Google sign-in…</span>}
      <div ref={btnRef} />
    </div>
  );
};

export default GoogleAuthButton;
