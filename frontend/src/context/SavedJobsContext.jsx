import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../api/axios.js";
import { useAuth } from "./AuthContext.jsx";

// Keeps the set of saved job ids in one place so every job card (home,
// search, saved page, company page...) shows the right bookmark state
// without each card making its own request.
const SavedJobsContext = createContext({ enabled: false, ready: false, isSaved: () => false, toggle: async () => {} });

export const SavedJobsProvider = ({ children }) => {
  const { user } = useAuth();
  const enabled = user?.role === "jobseeker";
  const [ids, setIds] = useState(() => new Set());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
    if (!enabled) {
      setIds(new Set());
      return;
    }
    api
      .get("/saved-jobs/ids")
      .then((res) => {
        setIds(new Set(res.data.ids));
        setReady(true);
      })
      .catch(() => {});
  }, [enabled, user?._id]);

  const toggle = useCallback(
    async (jobId) => {
      if (!enabled) return;
      const wasSaved = ids.has(jobId);
      // optimistic update, rolled back if the request fails
      setIds((prev) => {
        const next = new Set(prev);
        wasSaved ? next.delete(jobId) : next.add(jobId);
        return next;
      });
      try {
        if (wasSaved) await api.delete(`/saved-jobs/${jobId}`);
        else await api.post(`/saved-jobs/${jobId}`);
      } catch (err) {
        setIds((prev) => {
          const next = new Set(prev);
          wasSaved ? next.add(jobId) : next.delete(jobId);
          return next;
        });
      }
    },
    [enabled, ids]
  );

  return (
    <SavedJobsContext.Provider value={{ enabled, ready, isSaved: (id) => ids.has(id), toggle }}>
      {children}
    </SavedJobsContext.Provider>
  );
};

export const useSavedJobs = () => useContext(SavedJobsContext);
