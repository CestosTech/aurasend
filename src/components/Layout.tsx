import { useEffect, useRef, useState, type ReactNode } from "react";
import { BarChart3, Bike, Building2, ChevronDown, ClipboardList, LogOut, Mail, Map as MapIcon, Package, Plus, Send, Settings, Share, Truck, User, UserPen, Users, X } from "lucide-react";
import { authConfigured, requireLogin, signOutUser, useAuthState } from "../lib/auth";
import { mainSite, useRemote } from "../lib/api";
import { useInstall } from "../lib/pwa";
import { Link, useLocation } from "../lib/router";
import { companySite, sendPath } from "../lib/start";
import { SUPPORT_EMAIL, supportLink } from "../lib/support";
import { useWaiting } from "../lib/waiting";
import { LoginDialog } from "./LoginDialog";
import { Toaster } from "./Toast";

export type Mine = { companies: { id: string; name: string; role: string; status: string; open: boolean }[]; courier: { companyId: string; companyName: string } | null };

export function Logo() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="AuraSend home">
      <span className="h-10 w-10 overflow-hidden rounded-xl ring-1 ring-line">
        {/* The icon has wide margins for phone home screens; here it fills the tile. */}
        <img src="/aura-icon-192.png" alt="" width={40} height={40} className="h-full w-full scale-[1.3]" />
      </span>
      <span className="text-xl font-extrabold tracking-tight">
        Aura<span className="text-flash">Send</span>
      </span>
      {companySite && <span className="hidden rounded-full bg-page px-2.5 py-0.5 text-xs font-bold whitespace-nowrap min-[360px]:inline md:hidden lg:inline">For companies</span>}
    </Link>
  );
}

function AccountButton() {
  const { user, ready } = useAuthState();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  if (!authConfigured) return null;
  if (!user || user.isAnonymous)
    return (
      <button type="button" disabled={!ready} onClick={() => void requireLogin()} className="flex items-center gap-1.5 text-sm font-semibold" aria-label="Sign in">
        <User className="h-6 w-6 md:h-5 md:w-5" /> <span className="hidden md:inline">Sign in</span>
      </button>
    );
  const first = user.displayName?.split(" ")[0] || user.phoneNumber || "there";
  const item = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-gray-50";
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label="Your account" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex items-center gap-1.5 text-sm font-semibold">
        <User className="h-6 w-6 md:h-5 md:w-5" />
        <span className="hidden max-w-28 truncate md:inline">Hi, {first}</span>
        <ChevronDown className="hidden h-4 w-4 text-muted md:block" />
      </button>
      {open && (
        <div role="menu" className="fx-menu absolute top-9 right-0 z-50 w-56 origin-top-right rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-line" onClick={() => setOpen(false)}>
          <Link role="menuitem" href="/profile" className={item}>
            <UserPen className="h-4 w-4" /> Your profile
          </Link>
          <Link role="menuitem" href="/company" className={item}>
            <Building2 className="h-4 w-4" /> Delivery companies
          </Link>
          <Link role="menuitem" href="/ride" className={item}>
            <Bike className="h-4 w-4" /> Ride for a company
          </Link>
          <a role="menuitem" href={supportLink()} className={item}>
            <Mail className="h-4 w-4" /> Email support
          </a>
          <button role="menuitem" type="button" onClick={() => void signOutUser()} className={`${item} text-deal`}>
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

/** The person's own places first: a rider gets "Ride", a company "My fleet".
 *  Customers aren't shown the company side; it is in the account menu. Inside a
 *  company, and on the company address, the menu is that company's own tools. */
type Tab = { href: string; label: string; icon: typeof Bike; match: (p: string) => boolean; badge?: number };
function useTabs(): { tabs: Tab[]; newOrder?: string } {
  const { pathname } = useLocation();
  const { user } = useAuthState();
  const { data: mine, reload } = useRemote<Mine>(user && !user.isAnonymous ? "/v1/delivery-companies/mine" : null);
  const companies = mine?.companies.filter((c) => c.open) ?? [];
  const ride = mine?.courier ? [{ href: "/ride", label: "Ride", icon: Bike, match: (p: string) => p.startsWith("/ride") }] : [];
  const fleet = { href: companies.length === 1 ? `/company/${companies[0].id}` : companySite ? "/" : "/company", label: companies.length || !companySite ? "My fleet" : "Companies", icon: Building2, match: (p: string) => p.startsWith("/company") || (companySite && p === "/") };
  const [page, id] = pathname.split("/").filter(Boolean);
  const inside = page === "company" && id && id !== "new" ? companies.find((c) => c.id === id) : undefined;
  // A company registered a moment ago is not in the list yet.
  const missing = page === "company" && id && id !== "new" && mine && !inside ? id : null;
  useEffect(() => void (missing && reload()), [missing]);
  const company = inside ?? (companySite && companies.length === 1 ? companies[0] : undefined);
  const waiting = useWaiting(company?.id);
  if (company) {
    const base = `/company/${company.id}`;
    const tool = (tab: string, label: string, icon: typeof Bike, badge = 0, more: string[] = []) => {
      const href = tab ? `${base}/${tab}` : base;
      return { href, label, icon, badge, match: (p: string) => p === href || more.some((m) => p === `${base}/${m}`) || (!tab && companySite && companies.length === 1 && p === "/") };
    };
    const tabs = [
      tool("", "Live map", MapIcon),
      tool("jobs", "Jobs", ClipboardList, waiting.count),
      tool("riders", "Riders", Users),
      tool("vehicles", "Vehicles", Truck, waiting.logs, ["logs", "costs"]),
      tool("report", "Report", BarChart3),
      ...(["owner", "manager"].includes(company.role) ? [tool("settings", "Settings", Settings)] : []),
    ];
    return { tabs, newOrder: company.status === "approved" ? `${base}/new` : undefined };
  }
  const customer = [
    { href: sendPath, label: "Send", icon: Send, match: (p: string) => p === sendPath || p === "/send" },
    { href: "/deliveries", label: "Deliveries", icon: Package, match: (p: string) => p.startsWith("/deliveries") },
  ];
  return { tabs: companySite ? [fleet, ...ride] : [...customer, ...ride, ...(companies.length ? [fleet] : [])] };
}

function InstallBanner() {
  const { mode, install, dismiss } = useInstall();
  if (!mode) return null;
  return (
    <div className="fx-toast fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-3 rounded-2xl bg-flash p-3 text-white shadow-xl md:inset-x-auto md:right-6 md:bottom-6 md:max-w-sm">
      <img src="/aura-icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1 text-sm">
        <strong className="block">Get the AuraSend app</strong>
        <span className="text-white/90">
          {mode === "ios" ? (
            <>
              Tap <Share className="inline h-4 w-4 align-text-bottom" aria-label="Share" /> then <b>Add to Home Screen</b>. You'll get notifications there.
            </>
          ) : (
            "Full screen, on your home screen."
          )}
        </span>
      </div>
      {mode === "prompt" && (
        <button type="button" onClick={() => void install()} className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-extrabold text-flash-dark">
          Install
        </button>
      )}
      <button type="button" onClick={dismiss} aria-label="Not now" className="shrink-0 rounded-full p-1 text-white/70 hover:text-white">
        <X className="h-5 w-5" />
      </button>
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { tabs, newOrder } = useTabs();
  const bare = pathname.startsWith("/track/");
  // Shown inside a delivery company's own website or app.
  if (pathname.startsWith("/book/"))
    return (
      <>
        <main className="mx-auto w-full max-w-7xl px-3 py-3 sm:px-4">{children}</main>
        <LoginDialog />
        <Toaster />
      </>
    );
  return (
    <div className="flex min-h-screen flex-col">
      <header className="pt-safe sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-5 px-3 sm:px-4">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-4 md:flex lg:ml-4 lg:gap-5">
            {tabs.map((t) => (
              <Link key={t.label} href={t.href} aria-current={t.match(pathname) ? "page" : undefined} className={`text-sm font-semibold whitespace-nowrap hover:text-ink ${t.match(pathname) ? "text-flash-dark" : "text-ink/80"}`}>
                {t.label}
                {!!t.badge && <span className="ml-1.5 rounded-full bg-deal px-1.5 py-0.5 text-xs font-bold text-white">{t.badge}<span className="sr-only"> waiting</span></span>}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:gap-3">
            {newOrder && (
              <Link href={newOrder} aria-label="New order" className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full bg-flash text-sm font-bold whitespace-nowrap text-white hover:bg-flash-dark sm:px-4 md:px-0 lg:px-4">
                <Plus className="h-5 w-5" /> <span className="hidden sm:inline md:hidden lg:inline">New order</span>
              </Link>
            )}
            <AccountButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-4 md:pb-6">{children}</main>
      <footer className="mt-8 hidden border-t border-line bg-white md:block">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-muted">
          <span>Parcel delivery by companies across Liberia.</span>
          <div className="flex gap-5">
            <a href={supportLink()} className="hover:text-ink">{SUPPORT_EMAIL}</a>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <a href={mainSite} className="hover:text-ink">Aura home</a>
          </div>
        </div>
      </footer>
      {!bare && <InstallBanner />}
      <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-black/5 bg-white/95 backdrop-blur-xl md:hidden">
        <div className="mx-auto grid max-w-lg px-1 pt-1.5 pb-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
          {tabs.map(({ href, label, icon: Icon, match, badge }) => {
            const active = match(pathname);
            return (
              <Link key={label} href={href} aria-current={active ? "page" : undefined} className={`flex flex-col items-center gap-1 rounded-xl py-1 text-[11px] ${active ? "font-bold text-flash-dark" : "font-medium text-gray-500"}`}>
                <span className={`relative flex h-8 w-full max-w-14 items-center justify-center rounded-full ${active ? "bg-flash/12" : ""}`}>
                  <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 1.9} />
                  {!!badge && <span className="absolute -top-0.5 right-1 rounded-full bg-deal px-1.5 text-[10px] leading-4 font-bold text-white">{badge}<span className="sr-only"> waiting</span></span>}
                </span>
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
      <LoginDialog />
      <Toaster />
    </div>
  );
}
