import { useEffect, useState, type ReactNode } from "react";
import { Check, MessageCircle, Package, Phone, Pin, PinOff } from "lucide-react";
import { authConfigured, requireLogin, useAuthState } from "../lib/auth";
import { ago, whatsapp, type Delivery } from "../lib/send";
import { usePinned } from "../lib/start";
import { Busy, Button } from "./forms";
import { toast } from "./Toast";

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function Section({ title, action, children, className = "" }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-white p-4 ring-1 ring-line ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-line">
      {icon ?? <Package className="h-10 w-10 text-flash" strokeWidth={1.5} />}
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="max-w-md text-sm text-muted">{children}</div>
    </div>
  );
}

/** Shows children once signed in with a real account. */
export function SignInGate({ reason, children, guests = false }: { reason: string; children: ReactNode; guests?: boolean }) {
  const { user, ready } = useAuthState();
  if (!authConfigured) return <Empty title="Sign-in is not set up">This build has no sign-in settings.</Empty>;
  if (!ready) return <Busy />;
  if (!user || (user.isAnonymous && !guests))
    return (
      <Empty title="Sign in to continue">
        <p>{reason}</p>
        <Button className="mt-4" onClick={() => void requireLogin()}>
          Sign in
        </Button>
      </Empty>
    );
  return <>{children}</>;
}

/** A person's photo, or their initials until they add one. */
export function Face({ src, name, className = "h-11 w-11" }: { src?: string; name: string; className?: string }) {
  const [broken, setBroken] = useState("");
  if (src && src !== broken) return <img src={src} alt={`Photo of ${name}`} loading="lazy" onError={() => setBroken(src)} className={`${className} shrink-0 rounded-full object-cover ring-1 ring-line`} />;
  const initials = name.split(" ").filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return <span aria-hidden className={`${className} flex shrink-0 items-center justify-center rounded-full bg-page font-bold text-muted ring-1 ring-line`}>{initials}</span>;
}

/** Call and WhatsApp buttons for a person. */
export function Reach({ name, phone, text = "Hello, about your AuraSend delivery." }: { name: string; phone?: string; text?: string }) {
  if (!phone) return null;
  const box = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-1 ring-line hover:ring-ink";
  return (
    <span className="flex gap-2">
      <a href={`tel:${phone}`} aria-label={`Call ${name}`} className={box}>
        <Phone className="h-4 w-4" />
      </a>
      <a href={whatsapp(phone, text)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${name}`} className={box}>
        <MessageCircle className="h-4 w-4" />
      </a>
    </span>
  );
}

/** Pickup and drop-off, one above the other. */
export function Stops({ from, to }: { from: ReactNode; to: ReactNode }) {
  return (
    <ol className="space-y-2 text-sm">
      {([["Pickup", from, "bg-aura-dark"], ["Drop-off", to, "bg-deal"]] as const).map(([name, text, dot]) => (
        <li key={name} className="flex gap-3">
          <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} />
          <span className="min-w-0">
            <span className="block text-xs text-muted">{name}</span>
            <span className="block font-semibold break-words">{text}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** How far along a delivery is, from request to door. */
export function Progress({ d }: { d: Pick<Delivery, "status" | "outcome"> }) {
  if (["cancelled", "expired", "search_decision"].includes(d.status) || d.outcome === "returned") return null;
  const at = d.status === "completed" ? 4 : d.status === "in_progress" ? 3 : ["accepted", "driver_en_route", "driver_arrived"].includes(d.status) ? 2 : 1;
  return (
    <ol className="mt-4 grid grid-cols-4 text-center text-xs" aria-label="Progress">
      {["Requested", "Rider found", "Picked up", "Delivered"].map((name, i) => {
        const done = i < at;
        return (
          <li key={name} aria-current={i === at - 1 ? "step" : undefined} className={`relative ${done ? "font-bold" : "text-muted"}`}>
            {i > 0 && <span aria-hidden className={`absolute top-[11px] right-1/2 h-0.5 w-full ${done ? "bg-aura-dark" : "bg-line"}`} />}
            <span aria-hidden className={`relative z-10 mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full ${done ? "bg-aura-dark text-white" : "bg-white ring-2 ring-line"}`}>
              {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </span>
            {name}
          </li>
        );
      })}
    </ol>
  );
}

/** Says whether the rider on the map is live right now. */
export function LiveNote({ seconds, live }: { seconds?: number | null; live: boolean }) {
  return (
    <p className="mt-3 flex items-center gap-2 text-sm font-semibold">
      <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${live ? "animate-pulse bg-aura" : "bg-gray-400"}`} />
      {live ? `Live on the map${seconds != null ? `, updated ${seconds < 60 ? "just now" : ago(seconds)}` : ""}` : "Waiting for the rider's location. It comes back when their phone reconnects."}
    </p>
  );
}

/** Makes AuraSend open on this screen from now on, on this device. */
export function PinScreen({ path }: { path: string }) {
  const { on, toggle } = usePinned(path);
  const Icon = on ? PinOff : Pin;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        toggle();
        toast(on ? "Unpinned. AuraSend opens on its home page again." : "Pinned. AuraSend opens here from now on.");
      }}
      className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${on ? "bg-flash/8 text-flash-dark" : "bg-white ring-1 ring-line hover:ring-ink"}`}
    >
      <Icon className="h-4 w-4" /> {on ? "Unpin" : "Always open here"}
    </button>
  );
}
