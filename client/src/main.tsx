import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initErrorReporting, Sentry } from "./lib/error-reporting";
import { isReloadPending, reloadForNewBuild } from "./lib/stale-build";

initErrorReporting();

// A page's code file failed to download: usually a release went out while the
// tab was open. Reload once to pick up the current files; while that reload is
// pending nothing reaches Sentry. A second failure within a minute means the
// file is genuinely missing: then it falls through to CrashFallback and is
// reported. (React.lazy failures that skip this event are caught the same way
// in error-reporting's beforeSend.)
//
// Never call event.preventDefault() here: Vite then resolves the import with
// undefined, and React.lazy crashes reading ".default" of it before the
// reload lands (Sentry EVENTLINK-MAIN-77-Q / 77-R). Letting the error through
// is harmless: beforeSend drops everything once a reload is pending.
window.addEventListener("vite:preloadError", () => {
  reloadForNewBuild();
});

// If a screen crashes, report it and show something better than a white page
function CrashFallback() {
  // A reload onto the new release is already on its way: show nothing rather
  // than flash "Something went wrong" for the moment before it lands.
  if (isReloadPending()) return null;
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
