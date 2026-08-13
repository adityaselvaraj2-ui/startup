import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import "./index.css";

// PWA: installable + offline app shell. autoUpdate means users get the
// newest build on their next visit without a manual refresh prompt.
registerSW({ immediate: true });

// With route-level code splitting, a lazy chunk can fail to load when a
// deployment races the user's browser (stale index.html -> new chunk
// names). Reload once so the service worker/precache serves the newest
// build instead of crashing the whole app inside the ErrorBoundary.
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById("root")!).render(<App />);
