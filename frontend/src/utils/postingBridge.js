// Lets the recruiter assistant (a floating widget) read and fill the Post a
// Job form without prop-drilling through the whole app.
let bridge = null;
let pending = null; // a patch requested while the form wasn't open yet

export const registerPostingForm = (b) => {
  bridge = b;
  if (pending) {
    b.apply(pending);
    pending = null;
  }
  return () => {
    if (bridge === b) bridge = null;
  };
};

export const getPostingDraft = () => (bridge ? bridge.getForm() : {});
export const isPostingFormOpen = () => Boolean(bridge);

// Returns true if applied right away, false if queued for when the form opens.
export const applyPostingPatch = (patch) => {
  if (bridge) {
    bridge.apply(patch);
    return true;
  }
  pending = patch;
  return false;
};
