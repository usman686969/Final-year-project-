import React from "react";
import { IoBookmark, IoBookmarkOutline } from "react-icons/io5";
import { useSavedJobs } from "../context/SavedJobsContext.jsx";

// Bookmark toggle. Renders nothing for guests/recruiters/admins.
// Used inside clickable job cards, so it must stop the card's link navigation.
const SaveButton = ({ jobId, withLabel = false }) => {
  const { enabled, isSaved, toggle } = useSavedJobs();
  if (!enabled) return null;
  const saved = isSaved(jobId);
  return (
    <button
      type="button"
      className={`save-btn${saved ? " saved" : ""}`}
      aria-pressed={saved}
      aria-label={saved ? "Remove from saved jobs" : "Save job"}
      title={saved ? "Saved — click to remove" : "Save for later"}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(jobId);
      }}
    >
      {saved ? <IoBookmark size={18} /> : <IoBookmarkOutline size={18} />}
      {withLabel && <span>{saved ? "Saved" : "Save"}</span>}
    </button>
  );
};

export default SaveButton;
