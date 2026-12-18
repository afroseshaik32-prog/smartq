// Set VITE_API_URL to the backend origin in production; local development uses port 5000.
export const SERVER_ORIGIN = (import.meta.env.VITE_API_URL?.trim() || "http://localhost:5000")
  .replace(/\/+$/, "");
