import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initErrorReporting, Sentry } from "./lib/error-reporting";
import { reloadForNewBuild } from "./lib/stale-build";

initErrorReporting();

// A page's code file failed to download: usually a release went out while the
// tab was open. Reload once to pick up the current files, and don't let the
// failure surface or reach Sentry. A second failure within a minute means the
// file is genuinely missing: then it falls through to CrashFallback and is
// reported. (React.lazy failures that skip this event are caught the same way
// in error-reporting's beforeSend.)
window.addEventListener("vite:preloadError", (event) => {
  if (reloadForNewBuild()) event.preventDefault();
});

// If a screen crashes, report it and show something better than a white page
function CrashFallback() {
  return (
    <div
      style={{
        padding: 32,
        fontFamily: "system-ui, sans-serif",
        maxWidth: 480,
        margin: "64px auto",
      }}
    >
      <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Something went wrong</h1>
      <p style={{ color: "#555", marginBottom: 16 }}>
        This page hit an error and we&apos;ve been told about it. Reloading usually fixes it.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        style={{
          padding: "10px 16px",
          borderRadius: 8,
          background: "#D8690E",
          color: "white",
          border: 0,
        }}
      >
        Reload
      </button>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <Sentry.ErrorBoundary fallback={<CrashFallback />}>
    <App />
  </Sentry.ErrorBoundary>
);
