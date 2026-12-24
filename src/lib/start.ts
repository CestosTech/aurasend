import { useState } from "react";

// Which screen the app opens on. delivery.auralr.com is this same app with the
// company side first; anyone can also pin the screen they work in.

// "?companies" on a development address shows the company side for testing.
const local = import.meta.env.DEV && location.hostname === "localhost";
if (local && location.search.includes("companies")) sessionStorage.setItem("aura_send_companies", "1");
export const companySite = location.hostname.startsWith("delivery.") || (local && sessionStorage.getItem("aura_send_companies") === "1");

/** Where customers send a parcel: the home page, except on the company address. */
export const sendPath = companySite ? "/send" : "/";

const PIN = "aura_send_start";
const OPENED = "aura_send_opened";
const allowed = /^\/(?:ride|admin|company(?:\/[A-Za-z0-9_-]{1,128})?)$/;

function pinned() {
  try {
    const path = localStorage.getItem(PIN) ?? "";
    return allowed.test(path) ? path : null;
  } catch {
    return null;
  }
}

/** Runs once, before anything is drawn: a fresh start goes to the pinned screen. Later taps on Home still go home. */
export function openPinned() {
  try {
    const fresh = !sessionStorage.getItem(OPENED);
    sessionStorage.setItem(OPENED, "1");
    const path = pinned();
    if (fresh && path && location.pathname === "/") history.replaceState(history.state, "", path);
  } catch {
    /* private mode: open as usual */
  }
}

export function usePinned(path: string) {
  const [now, setNow] = useState(pinned);
  return {
    on: now === path,
    toggle: () => {
      try {
        if (now === path) localStorage.removeItem(PIN);
        else localStorage.setItem(PIN, path);
      } catch {
        /* private mode */
      }
      setNow(pinned());
    },
  };
}
