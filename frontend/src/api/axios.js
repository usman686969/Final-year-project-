import axios from "axios";

export const TOKEN_KEY = "aurelius_token";
export const USER_KEY = "aurelius_user";
// Fired when the server rejects our token, so AuthContext can sign the user
// out of the UI too (clearing localStorage alone left the app showing a
// logged-in navbar with no valid session behind it).
export const SESSION_EXPIRED_EVENT = "aurelius:session-expired";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A 401 on a request that carried a token means the session is no longer
    // valid (expired, account deactivated...). Wrong-password 401s from the
    // login endpoint are sent without a token and are left alone.
    if (error.response?.status === 401 && error.config?.headers?.Authorization) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  }
);

export default api;
