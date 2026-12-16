import { describe, expect, it, vi } from "vitest";
import {
  RELOAD_GUARD_MS,
  RELOAD_KEY,
  isChunkLoadError,
  isReloadPending,
  reloadForNewBuild,
} from "./stale-build";

describe("isChunkLoadError", () => {
  it("recognises each browser's wording, as Sentry recorded them", () => {
    for (const m of [
      "Failed to fetch dynamically imported module: https://eventlink.one/assets/Index-DkaNSnqA.js",
      "Importing a module script failed.",
      "error loading dynamically imported module: https://eventlink.one/assets/x.js",
      "Unable to preload CSS for /assets/x.css",
      "Loading chunk 42 failed.",
    ]) {
      expect(isChunkLoadError(new TypeError(m)), m).toBe(true);
      expect(isChunkLoadError(m)).toBe(true);
    }
  });

  it("leaves other errors alone, including Safari's generic network failure", () => {
    for (const m of [
      "Cannot read properties of undefined (reading 'find')",
      "Load failed",
      "NetworkError when attempting to fetch resource.",
    ]) {
      expect(isChunkLoadError(new Error(m)), m).toBe(false);
    }
    expect(isChunkLoadError(undefined)).toBe(false);
    expect(isChunkLoadError({})).toBe(false);
  });
});

describe("reloadForNewBuild", () => {
  const memory = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
  };

  it("reloads once, then not again within the guard window", () => {
    const store = memory();
    const reload = vi.fn();
    expect(reloadForNewBuild(store, 1_000_000, reload)).toBe(true);
    expect(store.getItem(RELOAD_KEY)).toBe("1000000");
    expect(reloadForNewBuild(store, 1_000_000 + RELOAD_GUARD_MS - 1, reload)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads again once the window has passed", () => {
    const store = memory();
    const reload = vi.fn();
    reloadForNewBuild(store, 0, reload);
    expect(reloadForNewBuild(store, RELOAD_GUARD_MS + 1, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("never reloads without usable storage, so it can't loop", () => {
    const reload = vi.fn();
    expect(reloadForNewBuild(null, 0, reload)).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {},
    };
    expect(reloadForNewBuild(broken, 0, reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("isReloadPending", () => {
  it("is set once a reload has been started, so errors before it lands are dropped", () => {
    const store = new Map<string, string>();
    const reload = vi.fn();
    reloadForNewBuild(
      { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
      1_000_000,
      reload
    );
    expect(reload).toHaveBeenCalledOnce();
    expect(isReloadPending()).toBe(true);
  });
});
