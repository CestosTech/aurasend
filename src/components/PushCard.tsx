import { useState } from "react";
import { BellOff, BellRing, Smartphone } from "lucide-react";
import { friendly } from "../lib/api";
import { useUser } from "../lib/auth";
import { disablePush, enablePush, usePushState, type PushState } from "../lib/push";
import { Button } from "./forms";
import { toast } from "./Toast";

const help: Record<Exclude<PushState, "on" | "off">, string> = {
  "needs-install": "On iPhone, add AuraSend to your Home Screen first (Share, then Add to Home Screen), open it from there, then turn notifications on.",
  blocked: "Notifications are blocked for this site. Allow them in your browser's site settings, then come back.",
  unsupported: "This browser can't show notifications. Use Chrome, Edge or Firefox, or the Aura app.",
};

function usePushToggle(onText: string) {
  const user = useUser();
  const state = usePushState();
  const [busy, setBusy] = useState(false);
  const turnOn = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await enablePush(user.uid);
      toast(onText);
    } catch (e) {
      toast(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  const turnOff = async () => {
    setBusy(true);
    await disablePush();
    setBusy(false);
    toast("Notifications off on this device");
  };
  return { user, state, busy, turnOn, turnOff };
}

/** A full on/off row, for the profile page. */
export function PushSetting() {
  const { user, state, busy, turnOn, turnOff } = usePushToggle("Notifications on");
  if (!user) return null;
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-line sm:flex-row sm:items-center">
      {state === "on" ? <BellRing className="h-6 w-6 shrink-0 text-aura-dark" /> : state === "needs-install" ? <Smartphone className="h-6 w-6 shrink-0 text-muted" /> : <BellOff className="h-6 w-6 shrink-0 text-muted" />}
      <div className="flex-1">
        <p className="font-bold">Notifications on this device</p>
        <p className="text-sm text-muted">
          {state === "on" ? "On. You'll hear when a rider accepts, picks up and delivers, and about new jobs if you ride." : state === "off" ? "Off. Turn on to hear when your parcel is picked up and delivered." : help[state]}
        </p>
      </div>
      {state === "on" ? (
        <Button tone="secondary" onClick={turnOff} disabled={busy}>
          Turn off
        </Button>
      ) : state === "off" ? (
        <Button onClick={turnOn} disabled={busy}>
          Turn on
        </Button>
      ) : null}
    </section>
  );
}
