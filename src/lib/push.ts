import { useEffect, useState } from "react";
import { command } from "./api";
import { beforeSignOut, firebaseApp, onUserChange } from "./auth";
import { ios, standalone } from "./pwa";

// Browser push through Firebase Cloud Messaging: the same device list the
// app and auralr.com use, so order alerts and Aura Points notices reach this
// browser too. The service worker (public/sw.js) shows them and only for the
// account that turned them on here.

const TOKEN = "aura_send_push_token";
const OWNER = "aura_send_push_uid";
const SYNCED = "aura_send_push_synced";
const vapidKey = String(import.meta.env.VITE_FIREBASE_VAPID_KEY || "");

export type PushState = "unsupported" | "needs-install" | "needs-update" | "blocked" | "off" | "on";

export function pushState(): PushState {
  if (!vapidKey || !("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined")
    // iPhones support web push only for sites added to the Home Screen.
    return vapidKey && ios() ? (standalone() ? "needs-update" : "needs-install") : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && localStorage.getItem(TOKEN) ? "on" : "off";
}

async function readyWorker() {
  const registration = (await navigator.serviceWorker.getRegistration("/")) || (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
  if (registration.active) return registration;
  return navigator.serviceWorker.ready;
}

/** Tell the worker whose notifications this browser may show. */
async function setPushAccount(uid: string) {
  if (!("caches" in window)) return;
  const cache = await caches.open("aura-send-push");
  await cache.put("/push-account", new Response(uid));
}

export async function enablePush(uid: string) {
  const state = pushState();
  if (state === "needs-install") throw new Error("On iPhone, add AuraSend to your Home Screen first (Share, then Add to Home Screen), then turn on notifications there.");
  if (state === "needs-update") throw new Error("Notifications need iOS 16.4 or later. Update this iPhone in Settings, General, Software Update.");
  if (state === "unsupported") throw new Error("This browser can't show notifications. You'll still see updates on your delivery page.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked. Allow them for AuraSend in your settings.");
  await register(uid);
  follow();
  window.dispatchEvent(new Event("aura-push-change"));
}

/** Gives the Aura service this device's current push address for this account. */
async function register(uid: string) {
  const registration = await readyWorker();
  const [{ getMessaging, getToken, isSupported }, app] = await Promise.all([import("firebase/messaging"), firebaseApp()]);
  if (!(await isSupported())) throw new Error("This browser can't show notifications. You'll still see updates on your delivery page.");
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: registration });
  await command("/v1/devices", { token, targetType: "token", active: true });
  await setPushAccount(uid);
  localStorage.setItem(TOKEN, token);
  localStorage.setItem(OWNER, uid);
  localStorage.setItem(SYNCED, String(Date.now()));
}

export async function disablePush() {
  const token = localStorage.getItem(TOKEN);
  localStorage.removeItem(TOKEN);
  await setPushAccount("").catch(() => {});
  if (token) await command("/v1/devices", { token, active: false }).catch(() => {});
  window.dispatchEvent(new Event("aura-push-change"));
}

export function usePushState() {
  const [state, setState] = useState<PushState>(() => (typeof window === "undefined" ? "unsupported" : pushState()));
  useEffect(() => {
    const update = () => setState(pushState());
    window.addEventListener("aura-push-change", update);
    window.addEventListener("focus", update);
    return () => {
      window.removeEventListener("aura-push-change", update);
      window.removeEventListener("focus", update);
    };
  }, []);
  return state;
}

// Signing out stops this device's notifications at the Aura service, not only
// here: iPhones cancel a site's permission when pushes arrive and nothing is
// shown. Signing back in as the same person resumes them, and a push address
// that has changed is replaced about once a day.
let following = false;
function follow() {
  if (following) return;
  following = true;
  beforeSignOut.add(async () => {
    const token = localStorage.getItem(TOKEN);
    if (!token) return;
    localStorage.setItem(SYNCED, "0");
    await Promise.allSettled([setPushAccount(""), command("/v1/devices", { token, active: false })]);
  });
  onUserChange((user) => {
    if (!localStorage.getItem(TOKEN)) return;
    if (!user) return void setPushAccount("").catch(() => {});
    if ((localStorage.getItem(OWNER) ?? user.uid) !== user.uid) {
      // Someone else's device now: they choose for themselves.
      localStorage.removeItem(TOKEN);
      void setPushAccount("").catch(() => {});
      return void window.dispatchEvent(new Event("aura-push-change"));
    }
    void setPushAccount(user.uid).catch(() => {});
    if (pushState() === "on" && Date.now() - Number(localStorage.getItem(SYNCED) || 0) > 86400000) void register(user.uid).catch(() => {});
  });
}
if (localStorage.getItem(TOKEN)) follow();
