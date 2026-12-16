/**
 * A page's code file failed to download. Almost always a release went out
 * while the tab was open: the page still asks for the old file names, which
 * the new deploy no longer has. Reloading once picks up the current files.
 */

const CHUNK_ERROR = new RegExp(
  [
    "Failed to fetch dynamically imported module", // Chrome
    "Importing a module script failed", // Safari
    "error loading dynamically imported module", // Firefox
    "Unable to preload CSS",
    "Loading (CSS )?chunk [^ ]+ failed",
  ].join("|"),
  "i"
);

/** True for an error (or message) that means a code file couldn't be loaded. */
export function isChunkLoadError(err: unknown): boolean {
  const message =
    typeof err === "string"
      ? err
      : err && typeof err === "object" && "message" in err
        ? String((err as { message: unknown }).message)
        : "";
  return CHUNK_ERROR.test(message);
}

export const RELOAD_KEY = "chunk-reload-at";
/** A second failure within this window means the file is really missing: don't loop. */
export const RELOAD_GUARD_MS = 60_000;

type Store = Pick<Storage, "getItem" | "setItem">;

let reloadPending = false;

/**
 * True once a reload onto the new release has been started. The page is
 * about to be replaced, so errors raised in the meantime (a lazy screen
 * failing to load, an error boundary) are noise, not something to report.
 */
export function isReloadPending(): boolean {
  return reloadPending;
}

/**
 * Reload to pick up the current release, unless one was tried in the last
 * minute. Returns true when a reload is under way (so the error needn't be
 * shown or reported). With no usable storage it can't guard against a loop,
 * so it doesn't reload.
 */
export function reloadForNewBuild(
  store: Store | null = typeof sessionStorage === "undefined" ? null : sessionStorage,
  now: number = Date.now(),
  reload: () => void = () => window.location.reload()
): boolean {
  if (!store) return false;
  try {
    const last = store.getItem(RELOAD_KEY);
    if (last !== null && now - Number(last) < RELOAD_GUARD_MS) return false;
    store.setItem(RELOAD_KEY, String(now));
  } catch {
    return false;
  }
  reloadPending = true;
  reload();
  return true;
}
