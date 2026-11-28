import axios from "axios";

// A relative URL: requests go to the same origin as the page, and Vite
// forwards /api to Django (see vite.config.js).
const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "/api",
  // Django's CSRF cookie and header names (Axios defaults differ).
  xsrfCookieName: "csrftoken",
  xsrfHeaderName: "X-CSRFToken",
});

// The app registers a function here that re-checks "am I still signed in?".
let onAccessDenied = () => {};
export function setAccessDeniedHandler(handler) {
  onAccessDenied = handler;
}

client.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url ?? "";
    // 401/403 anywhere except the login endpoints might mean the session
    // expired. The handler asks Django, so a plain CSRF failure won't log you out.
    if ((status === 401 || status === 403) && !url.startsWith("/auth/")) {
      onAccessDenied();
    }
    return Promise.reject(error);
  }
);

export default client;