import { useEffect, useState } from "react";

// Registers the service worker in production builds only, so development
// never serves stale files.
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
  // An installed iPhone app can stay open for days: look for a new version on return.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
  });
}

// After a release, an app that was left open asks for files that are gone.
// Loading the page again gets the new ones; once a minute at most, so a real
// fault can't reload forever.
if (typeof window !== "undefined")
  window.addEventListener("vite:preloadError", (e) => {
    try {
      if (Date.now() - Number(sessionStorage.getItem("aura_send_reloaded") || 0) < 60000) return;
      sessionStorage.setItem("aura_send_reloaded", String(Date.now()));
    } catch {
      return;
    }
    e.preventDefault();
    location.reload();
  });

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
}

export const standalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

export const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const DISMISSED = "aura_send_install_dismissed";

// What the install banner should offer: Android/desktop Chrome get a real
// install button; iPhone Safari has none, so it gets the Share-menu steps.
export function useInstall() {
  const [, rerender] = useState(0);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return Number(localStorage.getItem(DISMISSED) || 0) > Date.now() - 14 * 86400000;
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const l = () => rerender((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  const mode: "prompt" | "ios" | null = standalone() || dismissed ? null : deferred ? "prompt" : ios() ? "ios" : null;
  return {
    mode,
    install: async () => {
      if (!deferred) return;
      await deferred.prompt();
      await deferred.userChoice.catch(() => null);
      deferred = null;
      rerender((n) => n + 1);
    },
    dismiss: () => {
      try {
        localStorage.setItem(DISMISSED, String(Date.now()));
      } catch {
        /* private mode */
      }
      setDismissed(true);
    },
  };
}
