import { useSyncExternalStore } from "react";

// Shared state for the manual pane. The pane lives in Layout; each feature
// area (Books, FMS, …) calls setSection to claim it. The hovered key comes
// from the help provider's delegated listener.

interface ManualState {
  open: boolean;
  /**
   * Namespace prefix for the active section, e.g. "books" or "fms".
   * ManualPane derives the heading key as `${namespace}.section.${section}`
   * and lists all entries whose key starts with `${namespace}.${section}.`.
   */
  namespace: string;
  /** Current section name, or null when no feature area is on screen. */
  section: string | null;
  /** Key of the annotated element under the pointer, after the hover delay. */
  hoverKey: string | null;
}

const STORAGE_KEY = "books.manual.open";

function readOpen(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

let state: ManualState = { open: readOpen(), namespace: "books", section: null, hoverKey: null };
const listeners = new Set<() => void>();

function update(patch: Partial<ManualState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export const manualStore = {
  setOpen(open: boolean) {
    try {
      localStorage.setItem(STORAGE_KEY, open ? "1" : "0");
    } catch {
      /* not persisted — the pane still works for this visit */
    }
    update({ open });
  },
  /** Pass namespace="books" (default) for Books, "fms" for the FMS dashboard, etc. */
  setSection(section: string | null, namespace = "books") {
    if (section !== state.section || namespace !== state.namespace) {
      update({ section, namespace, hoverKey: null });
    }
  },
  setHoverKey(hoverKey: string | null) {
    if (hoverKey !== state.hoverKey) update({ hoverKey });
  },
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useManual(): ManualState {
  return useSyncExternalStore(subscribe, () => state);
}
