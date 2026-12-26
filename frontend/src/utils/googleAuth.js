// Loads Google's Identity Services script on demand (only when a
// Google sign-in button actually mounts) and caches the promise so
// repeated mounts don't re-inject the script tag.
//
// A FAILED load is deliberately NOT cached. Previously one bad attempt - a
// dropped request, a tracker blocker, a cold first paint - poisoned the
// cached promise, so every later mount (switching Login <-> Register, a hot
// reload, a re-render) got that same rejection handed straight back and the
// button stayed stuck on "unavailable" until a full page reload.

const SCRIPT_ID = "google-identity-script";
const SCRIPT_SRC = "https://accounts.google.com/gsi/client";
const LOAD_TIMEOUT_MS = 10000;

// Why a load attempt failed, so the UI can say something accurate instead of
// blaming the user's connection for what is often a blocked request.
export const GOOGLE_LOAD_BLOCKED = "GOOGLE_LOAD_BLOCKED";
export const GOOGLE_LOAD_TIMEOUT = "GOOGLE_LOAD_TIMEOUT";

let googleScriptPromise = null;

const isReady = () => Boolean(window.google?.accounts?.id);

export const loadGoogleScript = () => {
  if (isReady()) {
    return Promise.resolve(window.google);
  }

  if (!googleScriptPromise) {
    googleScriptPromise = new Promise((resolve, reject) => {
      const existing = document.getElementById(SCRIPT_ID);

      // The tag can already be in the DOM *and* already finished loading, in
      // which case its "load" event fired long ago and a listener added now
      // would never run - leaving the button spinning forever.
      if (existing && isReady()) {
        resolve(window.google);
        return;
      }

      let settled = false;
      const settle = (fn, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        fn(value);
      };

      // Blockers and captive portals often stall the request instead of
      // resetting it, so "error" never fires and nothing would resolve.
      const timer = setTimeout(
        () => settle(reject, new Error(GOOGLE_LOAD_TIMEOUT)),
        LOAD_TIMEOUT_MS
      );

      const script = existing || document.createElement("script");

      script.addEventListener("load", () => {
        // A blocker can answer with an empty 200, which fires "load" while
        // leaving window.google undefined. That is a failure, not a success.
        if (isReady()) settle(resolve, window.google);
        else settle(reject, new Error(GOOGLE_LOAD_BLOCKED));
      });
      script.addEventListener("error", () =>
        settle(reject, new Error(GOOGLE_LOAD_BLOCKED))
      );

      if (!existing) {
        script.id = SCRIPT_ID;
        script.src = SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
    }).catch((err) => {
      // Drop the cached promise and the dead tag so the next mount - or the
      // "Try again" button - gets a genuinely fresh attempt.
      googleScriptPromise = null;
      if (!isReady()) document.getElementById(SCRIPT_ID)?.remove();
      throw err;
    });
  }

  return googleScriptPromise;
};
