import { useEffect, useState, type ReactNode } from "react";
import { MessageCircle, Package, Phone } from "lucide-react";
import { authConfigured, requireLogin, useAuthState } from "../lib/auth";
import { whatsapp } from "../lib/send";
import { Busy, Button } from "./forms";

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
