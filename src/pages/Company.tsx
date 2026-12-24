import { lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { Bike, ClipboardList, Map as MapIcon, MapPin, Plus, Share2 } from "lucide-react";
import { command, friendly, useRemote } from "../lib/api";
import { HomePage } from "./Home";
import { authConfigured, requireLogin, useAuthState } from "../lib/auth";
import type { Point } from "../lib/maps";
import { Link, navigate } from "../lib/router";
import { ago, COLLECTED, day, enc, ENDED, km, money, newKey, riderStatus, statusText, statusTone, VEHICLES, vehicleLabel, whatsapp, type FleetRider, type Job, type Vehicle, type VehicleType } from "../lib/send";
import { useSeo } from "../lib/seo";
import type { Mine } from "../components/Layout";
import { LiveMap, type Pin } from "../components/LiveMap";
import { Dialog, Dropdown } from "../components/Pickers";
import { Busy, Button, Chips, Field, inputClass, Notice, Status } from "../components/forms";
import { confirmDialog, toast } from "../components/Toast";
import { Empty, PinScreen, Reach, Section, SignInGate, Stops } from "../components/ui";

const PlacePicker = lazy(() => import("../components/PlacePicker"));
type Company = { id: string; name: string; phone: string; address: string; area: string; description: string; coords: Point | null; status: string; active: boolean; canManage: boolean; isOwner: boolean };
type Invite = { id: string; name: string; phone: string; email: string; token: string; vehicleId: string | null; expiresAt: number };
type Fleet = { company: Company; riders: FleetRider[]; vehicles: Vehicle[]; invites: Invite[]; at: number };

export function CompanyPage({ id, tab }: { id?: string; tab?: string }) {
  useSeo(id ? { title: "Fleet control panel", noindex: true } : { title: "For delivery companies", path: "/company", description: "Register your delivery company's vehicles and riders, watch your fleet live, and get delivery jobs across Liberia." });
  const { user, ready } = useAuthState();
  if (!id && authConfigured && ready && (!user || user.isAnonymous)) return <Welcome />;
  return (
    <SignInGate reason="Sign in to register your delivery company or open its control panel.">{id === "new" ? <CompanyForm onDone={(newId) => navigate(`/company/${enc(newId)}`, { replace: true })} /> : id ? <Panel id={id} tab={tab ?? "map"} /> : <Companies />}</SignInGate>
  );
}

/** What a delivery company sees before signing in. */
function Welcome() {
  const points = [
    { Icon: MapIcon, title: "Your whole fleet on one map", text: "See who is free, who is delivering and where every rider is." },
    { Icon: Bike, title: "Jobs come to your riders", text: "The best rider near each pickup is alerted and accepts on their own phone." },
    { Icon: ClipboardList, title: "Every job on record", text: "Move a job to another rider, and see deliveries and money per rider." },
  ];
  return (
    <div className="mx-auto max-w-4xl space-y-6 py-4">
      <div className="space-y-4 rounded-3xl bg-aura-deep p-6 text-white sm:p-10">
        <h1 className="max-w-xl text-3xl font-extrabold tracking-tight sm:text-4xl">Run your delivery company from one screen</h1>
        <p className="max-w-xl text-white/80">Register your vehicles, invite your riders by link, and get delivery jobs from across Liberia.</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => void requireLogin("Sign in to register your company.")} className="rounded-full bg-gold px-6 py-3 font-extrabold text-ink">
            Register your company
          </button>
          <button type="button" onClick={() => void requireLogin()} className="rounded-full px-6 py-3 font-bold ring-1 ring-white/40 hover:ring-white">
            Sign in
          </button>
        </div>
      </div>
      <ul className="grid gap-3 sm:grid-cols-3">
        {points.map(({ Icon, title, text }) => (
          <li key={title} className="rounded-2xl bg-white p-5 ring-1 ring-line">
            <Icon className="mb-3 h-7 w-7 text-flash" strokeWidth={1.8} />
            <strong className="block">{title}</strong>
            <span className="text-sm text-muted">{text}</span>
          </li>
        ))}
      </ul>
      <p className="text-center text-sm text-muted">
        Riding for a company?{" "}
        <Link href="/ride" className="font-semibold text-flash-dark underline">
          Open the rider screen
        </Link>
      </p>
    </div>
  );
}

function Companies() {
  const { data, error, reload } = useRemote<Mine>("/v1/delivery-companies/mine");
  if (!data) return error ? <Notice error={error} retry={reload} /> : <Busy />;
  if (!data.companies.length) return <CompanyForm onDone={(id) => navigate(`/company/${enc(id)}`)} />;
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Your companies</h1>
        <Button tone="secondary" onClick={() => navigate("/company/new")}>
          <Plus className="h-4 w-4" /> Add another
        </Button>
      </div>
      {data.companies.map((c) => {
        const inside = (
          <>
            <span>
              <strong className="block text-lg">{c.name}</strong>
              <span className="text-sm text-muted">{c.role === "owner" ? "Owner" : roleName(c.role)}</span>
            </span>
            <Status status={c.status}>{c.status === "approved" ? "Approved" : c.status === "pending" ? "Waiting for approval" : c.status.replace("_", " ")}</Status>
          </>
        );
        const box = "flex items-center justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-line";
        return c.open ? (
          <Link key={c.id} href={`/company/${enc(c.id)}`} className={`${box} hover:ring-ink`}>
            {inside}
          </Link>
        ) : (
          <div key={c.id} className={box}>
            {inside}
          </div>
        );
      })}
    </div>
  );
}

function CompanyForm({ company, onDone }: { company?: Company; onDone: (id: string) => void }) {
  const [form, setForm] = useState({ name: company?.name ?? "", phone: company?.phone ?? "", address: company?.address ?? "", area: company?.area ?? "", description: company?.description ?? "", coords: company?.coords ?? null });
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(newKey);
  const patch = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await command<{ id?: string }>(company ? `/v1/delivery-companies/${enc(company.id)}/profile` : "/v1/delivery-companies", form, company ? undefined : key);
      toast(company ? "Saved" : "Company registered");
      onDone(company?.id ?? r.id!);
    } catch (e) {
      setError(friendly(e));
    }
    setBusy(false);
  };
  return (
    <form
      className="mx-auto max-w-xl space-y-4 rounded-2xl bg-white p-5 ring-1 ring-line"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {!company && (
        <div>
          <h1 className="text-2xl font-extrabold">Register your delivery company</h1>
          <p className="mt-1 text-sm text-muted">You can add vehicles and riders straight away. Aura checks each company before its riders get jobs.</p>
        </div>
      )}
      <Field label="Company name">
        <input autoComplete="organization" maxLength={100} value={form.name} onChange={(e) => patch({ name: e.target.value })} className={inputClass} />
      </Field>
      <Field label="Dispatch phone" hint="Riders call this number when they need help.">
        <input type="tel" maxLength={25} placeholder="0770 400 338" value={form.phone} onChange={(e) => patch({ phone: e.target.value })} className={inputClass} />
      </Field>
      <Field label="Office address">
        <input maxLength={300} placeholder="Street and landmark" value={form.address} onChange={(e) => patch({ address: e.target.value })} className={inputClass} />
      </Field>
      <Button tone="secondary" onClick={() => setPicking(true)}>
        <MapPin className="h-4 w-4 text-deal" /> {form.coords ? "Change map pin" : "Set on map"}
      </Button>
      <Field label="About the company (optional)" hint="Registration number, areas you cover, years in business. This helps Aura approve you.">
        <textarea rows={3} maxLength={500} value={form.description} onChange={(e) => patch({ description: e.target.value })} className={inputClass} />
      </Field>
      <Notice error={error} />
      <Button type="submit" disabled={busy} className="w-full py-3">
        {busy ? "Saving…" : company ? "Save changes" : "Register company"}
      </Button>
      {picking && (
        <Suspense fallback={null}>
          <PlacePicker
            title="Your office"
            initial={form.coords}
            onClose={() => setPicking(false)}
            onChoose={(p) => {
              patch({ coords: p.coords, area: p.area, address: form.address || p.address });
              setPicking(false);
            }}
          />
        </Suspense>
      )}
    </form>
  );
}

// ---- The control panel ----

function Panel({ id, tab }: { id: string; tab: string }) {
  const base = `/v1/delivery-companies/${enc(id)}`;
  const { data, error, reload } = useRemote<Fleet>(`${base}/fleet`, 10000);
  if (!data) return error ? <Notice error={error} retry={reload} /> : <Busy />;
  const { company } = data;
  if (tab === "new" && company.active) return <HomePage company={company} />;
  const send = async (path: string, body: object, done?: string) => {
    try {
      await command(`${base}/${path}`, body);
      if (done) toast(done);
      return true;
    } catch (e) {
      toast(friendly(e));
      return false;
    } finally {
      reload();
    }
  };
  const tabs = [["map", "Live map"], ["vehicles", "Vehicles"], ["riders", "Riders"], ["jobs", "Jobs"], ["report", "Report"], ...(company.canManage ? [["settings", "Settings"]] : [])] as [string, string][];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold">{company.name}</h1>
          <PinScreen path={`/company/${id}`} />
        </div>
        {company.active && (
          <Link href={`/company/${enc(id)}/new`} className="inline-flex items-center gap-1.5 rounded-full bg-flash px-4 py-2 text-sm font-bold text-white hover:bg-flash-dark">
            <Plus className="h-4 w-4" /> New order
          </Link>
        )}
        <Chips label="Control panel" value={tab} options={tabs} onChange={(t) => navigate(`/company/${enc(id)}${t === "map" ? "" : `/${t}`}`, { replace: true })} />
      </div>
      {error && <Notice error={`Showing the last update. ${error}`} />}
      {!company.active && (
        <div className="rounded-2xl bg-gold/20 p-4 ring-1 ring-gold/40">
          <p className="font-bold">{company.status === "changes_requested" ? "Aura asked for changes" : "Waiting for Aura's approval"}</p>
          <p className="text-sm">{company.status === "changes_requested" ? "Check your notifications, then update your details in Settings." : "Set up your vehicles and riders now. Jobs start once you are approved."}</p>
        </div>
      )}
      {tab === "map" && <MapTab fleet={data} send={send} />}
      {tab === "vehicles" && <VehiclesTab fleet={data} base={base} send={send} reload={reload} />}
      {tab === "riders" && <RidersTab fleet={data} base={base} send={send} reload={reload} />}
      {tab === "jobs" && <JobsTab base={base} send={send} />}
      {tab === "report" && <ReportTab base={base} />}
      {tab === "settings" && company.canManage && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <CompanyForm company={company} onDone={reload} />
          <Team id={id} isOwner={company.isOwner} />
        </div>
      )}
    </div>
  );
}
type Send = (path: string, body: object, done?: string) => Promise<boolean>;

function Dot({ status }: { status: string }) {
  const s = riderStatus[status];
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: s.color }}>
      <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: s.color }} /> {s.text}
    </span>
  );
}

function MapTab({ fleet, send }: { fleet: Fleet; send: Send }) {
  const [selected, setSelected] = useState<string | null>(null);
  const { riders, vehicles } = fleet;
  const plate = (r: FleetRider) => vehicles.find((v) => v.id === r.vehicleId);
  const rider = riders.find((r) => r.uid === selected);
  const pins = useMemo<Pin[]>(
    () => [
      ...riders.filter((r) => r.location && r.status !== "paused" && (r.status !== "offline" || (r.lastSeenSeconds ?? 1e9) < 86400)).map((r) => ({ id: r.uid, at: r.location!, kind: "rider" as const, label: r.name.split(" ").slice(-1)[0], color: riderStatus[r.status].color, faded: r.stale })),
      ...(rider?.job ? [{ id: "from", at: rider.job.pickupCoords, kind: "pickup" as const, label: "Pickup" }, { id: "to", at: rider.job.destinationCoords, kind: "dropoff" as const, label: "Drop-off" }] : []),
    ],
    [riders, rider?.job?.id],
  );
  if (!riders.length)
    return (
      <Empty title="Set up your fleet">
        <p>{vehicles.length ? "Now invite your riders. They appear here as soon as they go online." : "Add your first vehicle, then invite the rider who drives it."}</p>
        <Link href={`/company/${enc(fleet.company.id)}/${vehicles.length ? "riders" : "vehicles"}`} className="mt-4 inline-block rounded-full bg-aura px-5 py-2.5 font-bold text-white">
          {vehicles.length ? "Invite a rider" : "Add a vehicle"}
        </Link>
      </Empty>
    );
  const working = riders.filter((r) => r.job).length;
  const free = riders.filter((r) => ["available", "offered"].includes(r.status)).length;
  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
      <div className="space-y-3 lg:max-h-[calc(100dvh-11rem)] lg:overflow-y-auto lg:p-px">
        <p className="text-sm">
          <strong>{working}</strong> on a job, <strong>{free}</strong> available, <strong>{riders.length - working - free}</strong> off duty
        </p>
        {riders.map((r) => (
          <div key={r.uid} className={`rounded-2xl bg-white ring-1 ${selected === r.uid ? "ring-2 ring-flash" : "ring-line"}`}>
            <button type="button" aria-expanded={selected === r.uid} onClick={() => setSelected(selected === r.uid ? null : r.uid)} className="flex w-full items-center justify-between gap-3 p-3 text-left">
              <span className="min-w-0">
                <span className="block truncate font-bold">{r.name}</span>
                <span className="block text-xs text-muted">
                  {plate(r) ? `${vehicleLabel(plate(r)!.type)} ${plate(r)!.plate}` : "No vehicle"}
                  {r.stale ? `, seen ${ago(r.lastSeenSeconds)}` : ""}
                </span>
              </span>
              <Dot status={r.status} />
            </button>
            {selected === r.uid && (
              <div className="space-y-3 border-t border-line p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm">{r.phone}</span>
                  <Reach name={r.name} phone={r.phone} text={`Hello ${r.name}, this is ${fleet.company.name} dispatch.`} />
                </div>
                {r.job && <JobView job={r.job} send={send} />}
              </div>
            )}
          </div>
        ))}
      </div>
      <LiveMap label="Fleet map" pins={pins} selected={selected} onSelect={setSelected} line={rider?.job ? [rider.job.pickupCoords, rider.job.destinationCoords] : undefined} className="order-first h-72 rounded-2xl ring-1 ring-line lg:order-none lg:h-[calc(100dvh-11rem)]" />
    </div>
  );
}

function JobView({ job, send }: { job: Job; send: Send }) {
  const [closing, setClosing] = useState<"returned" | "delivered" | null>(null);
  const [reason, setReason] = useState("");
  const path = `jobs/${enc(job.id)}`;
  const live = !ENDED.includes(job.status);
  const collected = COLLECTED.includes(job.status);
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Status status={statusTone(job)}>{statusText(job)}</Status>
        <strong>
          {money(job.priceMinor)} <span className="font-normal text-muted">from {job.payer === "recipient" ? "recipient" : "sender"}</span>
        </strong>
      </div>
      <Stops from={`${job.customerName}, ${job.pickupAddress}`} to={`${job.recipientName ? `${job.recipientName}, ` : ""}${job.destinationAddress}`} />
      {job.closedReason && <p>{job.closedReason}</p>}
      {live && (
        <>
          <div className="flex items-center justify-between gap-2">
            <span>{collected ? "Recipient" : "Sender"}</span>
            <Reach name={collected ? job.recipientName ?? "" : job.customerName} phone={collected ? job.recipientPhone : job.customerPhone} />
          </div>
          {collected ? (
            <div className="flex flex-wrap gap-2">
              <Button tone="secondary" onClick={() => setClosing("delivered")}>Delivered, no code</Button>
              <Button tone="danger" onClick={() => setClosing("returned")}>Return to sender</Button>
            </div>
          ) : (
            <Button tone="secondary" onClick={async () => (await confirmDialog("Give this job to another rider?", `${job.driverName} comes off it and the search starts again. It may go to another company.`, "Find another rider")) && send(path, { action: "release", expectedVersion: job.version }, "Looking for another rider")}>
              Find another rider
            </Button>
          )}
        </>
      )}
      {closing && (
        <Dialog
          title={closing === "returned" ? "Return to sender" : "Delivered without a code"}
          onClose={() => setClosing(null)}
          footer={
            <Button
              className="w-full"
              disabled={reason.trim().length < 5}
              onClick={async () => {
                if (await send(path, { action: closing, reason, expectedVersion: job.version }, "Job closed")) setClosing(null);
              }}
            >
              Close the job
            </Button>
          }
        >
          <Field label="What happened?" hint="The sender sees this.">
            <textarea rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} />
          </Field>
        </Dialog>
      )}
    </div>
  );
}

function VehiclesTab({ fleet, base, send, reload }: { fleet: Fleet; base: string; send: Send; reload: () => void }) {
  const [editing, setEditing] = useState<Partial<Vehicle> | null>(null);
  const manage = fleet.company.canManage;
  return (
    <Section
      title={`Vehicles (${fleet.vehicles.length})`}
      action={manage && <Button onClick={() => setEditing({ type: "motorbike", status: "active" })}><Plus className="h-4 w-4" /> Add vehicle</Button>}
    >
      {!fleet.vehicles.length && <p className="py-6 text-center text-sm text-muted">No vehicles yet. Add each one with its plate number.</p>}
      <ul className="divide-y divide-line">
        {fleet.vehicles.map((v) => {
          const rider = fleet.riders.find((r) => r.uid === v.assignedUid);
          return (
            <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="min-w-36 flex-1">
                <strong className="block">{v.plate}</strong>
                <span className="text-sm text-muted">{[vehicleLabel(v.type), v.color, v.make, v.model].filter(Boolean).join(", ")}</span>
              </span>
              <span className="min-w-28 flex-1 text-sm">{rider?.name ?? <span className="text-muted">No rider</span>}</span>
              <Status status={v.status === "active" ? "active" : v.status === "maintenance" ? "pending" : "draft"}>{{ active: "On the road", maintenance: "In repair", retired: "Retired" }[v.status]}</Status>
              {manage && <Button tone="secondary" aria-label={`Edit ${v.plate}`} onClick={() => setEditing(v)}>Edit</Button>}
            </li>
          );
        })}
      </ul>
      {editing && <VehicleForm vehicle={editing} base={base} onClose={() => setEditing(null)} onSaved={reload} send={send} />}
    </Section>
  );
}

function VehicleForm({ vehicle, base, onClose, onSaved, send }: { vehicle: Partial<Vehicle>; base: string; onClose: () => void; onSaved: () => void; send: Send }) {
  const [form, setForm] = useState({ type: "motorbike" as VehicleType, plate: "", make: "", model: "", color: "", status: "active" as Vehicle["status"], ...vehicle });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [key] = useState(newKey);
  const patch = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await command(`${base}/vehicles`, form, key);
      onSaved();
      onClose();
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  };
  return (
    <Dialog title={vehicle.id ? "Edit vehicle" : "Add vehicle"} onClose={onClose} footer={<Button className="w-full" disabled={busy || !form.plate.trim()} onClick={() => void save()}>{busy ? "Saving…" : "Save vehicle"}</Button>}>
      <div className="space-y-4">
        <Chips label="Vehicle type" value={form.type} options={VEHICLES.map((v) => [v.value, v.label])} onChange={(type) => patch({ type })} />
        <Field label="Plate number">
          <input maxLength={15} autoCapitalize="characters" value={form.plate} onChange={(e) => patch({ plate: e.target.value.toUpperCase() })} className={inputClass} />
        </Field>
        <div className="grid grid-cols-3 gap-2">
          {(["make", "model", "color"] as const).map((k) => (
            <Field key={k} label={{ make: "Make", model: "Model", color: "Colour" }[k]}>
              <input maxLength={40} value={form[k]} onChange={(e) => patch({ [k]: e.target.value })} className={inputClass} />
            </Field>
          ))}
        </div>
        {vehicle.id && <Chips label="Status" value={form.status} options={[["active", "On the road"], ["maintenance", "In repair"], ["retired", "Retired"]]} onChange={(status) => patch({ status })} />}
        <Notice error={error} />
        {vehicle.id && !vehicle.assignedUid && (
          <button type="button" className="text-sm font-semibold text-deal underline" onClick={async () => (await confirmDialog("Remove this vehicle?", "Past deliveries keep its plate number.", "Remove")) && (await send("remove-vehicle", { vehicleId: vehicle.id }, "Vehicle removed")) && onClose()}>
            Remove vehicle
          </button>
        )}
      </div>
    </Dialog>
  );
}

const inviteText = (i: Invite, company: string) => `Hello ${i.name}, join ${company} as a rider on AuraSend. Open this link on your phone and sign in with ${i.email}: ${location.origin}/join/${i.token}`;

function RidersTab({ fleet, base, send, reload }: { fleet: Fleet; base: string; send: Send; reload: () => void }) {
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<FleetRider | null>(null);
  const manage = fleet.company.canManage;
  const vehicleOptions = (uid?: string) => [
    { value: "", label: "No vehicle" },
    ...fleet.vehicles.filter((v) => v.status === "active").map((v) => {
      const holder = v.assignedUid && v.assignedUid !== uid ? fleet.riders.find((r) => r.uid === v.assignedUid) : null;
      return { value: v.id, label: `${v.plate} ${vehicleLabel(v.type)}${holder ? ` (${holder.name} has it)` : ""}` };
    }),
  ];
  return (
    <div className="space-y-4">
      <Section title={`Riders (${fleet.riders.length})`} action={manage && <Button onClick={() => setInviting(true)}><Plus className="h-4 w-4" /> Invite rider</Button>}>
        {!fleet.riders.length && <p className="py-6 text-center text-sm text-muted">No riders yet. Invite one and send them the link.</p>}
        <ul className="divide-y divide-line">
          {fleet.riders.map((r) => (
            <li key={r.uid} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="min-w-36 flex-1">
                <strong className="block">{r.name}</strong>
                <span className="text-sm text-muted">
                  {r.phone}
                  {r.ratingCount ? `, ${r.rating} stars` : ""}
                  {r.trips ? `, ${r.trips} ${r.trips === 1 ? "trip" : "trips"}` : ""}
                </span>
              </span>
              <span className="w-32"><Dot status={r.status} /></span>
              <Dropdown label={`Vehicle for ${r.name}`} className="w-56" value={r.vehicleId ?? ""} options={vehicleOptions(r.uid)} disabled={!!r.job} onChange={(v) => void send("assign", { uid: r.uid, vehicleId: v || null }, "Vehicle updated")} />
              <Button tone="secondary" disabled={!!r.job} onClick={() => void send("riders", { uid: r.uid, action: r.paused ? "resume" : "pause" }, r.paused ? `${r.name} can work again` : `${r.name} is paused`)}>{r.paused ? "Resume" : "Pause"}</Button>
              {manage && <Button tone="secondary" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}>Edit</Button>}
            </li>
          ))}
        </ul>
      </Section>
      {!!fleet.invites.length && (
        <Section title="Waiting to join">
          <ul className="divide-y divide-line">
            {fleet.invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-36 flex-1">
                  <strong className="block">{i.name}</strong>
                  <span className="block text-sm break-all text-muted">{i.email}</span>
                  <span className="text-sm text-muted">Link works until {day(i.expiresAt)}</span>
                </span>
                {manage && (
                  <>
                    <a href={whatsapp(i.phone, inviteText(i, fleet.company.name))} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-aura px-4 py-2.5 text-sm font-bold text-white">
                      <Share2 className="h-4 w-4" /> WhatsApp
                    </a>
                    <Button tone="secondary" onClick={() => void navigator.clipboard.writeText(`${location.origin}/join/${i.token}`).then(() => toast("Link copied"), () => toast("Could not copy the link"))}>Copy link</Button>
                    <Button tone="ghost" onClick={() => void send("cancel-invite", { inviteId: i.id }, "Invitation cancelled")}>Cancel</Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {inviting && <InviteForm base={base} vehicles={vehicleOptions()} onClose={() => setInviting(false)} onSaved={reload} />}
      {editing && <RiderForm rider={editing} send={send} onClose={() => setEditing(null)} />}
    </div>
  );
}

function PersonFields({ form, patch }: { form: { name: string; phone: string }; patch: (p: { name?: string; phone?: string }) => void }) {
  return (
    <>
      <Field label="Rider's name">
        <input maxLength={80} value={form.name} onChange={(e) => patch({ name: e.target.value })} className={inputClass} />
      </Field>
      <Field label="Rider's phone" hint="Customers see this once the rider takes their job.">
        <input type="tel" maxLength={25} placeholder="0770 400 338" value={form.phone} onChange={(e) => patch({ phone: e.target.value })} className={inputClass} />
      </Field>
    </>
  );
}

function InviteForm({ base, vehicles, onClose, onSaved }: { base: string; vehicles: { value: string; label: string }[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: "", phone: "", email: "", vehicleId: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const { emailed } = await command<{ emailed: boolean }>(`${base}/invites`, { ...form, vehicleId: form.vehicleId || null });
      toast(emailed ? "We are emailing the link. You can also send it on WhatsApp." : "Now send the rider their link");
      onSaved();
      onClose();
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  };
  return (
    <Dialog title="Invite a rider" onClose={onClose} footer={<Button className="w-full" disabled={busy} onClick={() => void save()}>{busy ? "Creating…" : "Create invitation link"}</Button>}>
      <div className="space-y-4">
        <PersonFields form={form} patch={(p) => setForm((f) => ({ ...f, ...p }))} />
        <Field label="Google email" hint="They must sign in with this account to join.">
          <input type="email" inputMode="email" autoCapitalize="none" maxLength={254} placeholder="name@gmail.com" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className={inputClass} />
        </Field>
        <Dropdown label="Vehicle" showLabel value={form.vehicleId} options={vehicles} onChange={(vehicleId) => setForm((f) => ({ ...f, vehicleId }))} />
        <Notice error={error} />
      </div>
    </Dialog>
  );
}

function RiderForm({ rider, send, onClose }: { rider: FleetRider; send: Send; onClose: () => void }) {
  const [form, setForm] = useState({ name: rider.name, phone: rider.phone });
  return (
    <Dialog title="Edit rider" onClose={onClose} footer={<Button className="w-full" onClick={async () => (await send("riders", { uid: rider.uid, action: "edit", ...form }, "Saved")) && onClose()}>Save</Button>}>
      <div className="space-y-4">
        <PersonFields form={form} patch={(p) => setForm((f) => ({ ...f, ...p }))} />
        <button type="button" className="text-sm font-semibold text-deal underline" onClick={async () => (await confirmDialog(`Remove ${rider.name}?`, "They stop getting your jobs and their vehicle becomes free. Past deliveries stay in your reports.", "Remove rider")) && (await send("riders", { uid: rider.uid, action: "remove" }, "Rider removed")) && onClose()}>
          Remove from the company
        </button>
      </div>
    </Dialog>
  );
}

function JobsTab({ base, send }: { base: string; send: Send }) {
  const [before, setBefore] = useState<number[]>([]);
  const cursor = before.at(-1);
  const { data, error, reload } = useRemote<{ waiting: (Job & { mine: boolean })[]; jobs: Job[]; next: number | null }>(`${base}/jobs${cursor ? `?before=${cursor}` : ""}`, 10000);
  if (!data) return error ? <Notice error={error} retry={reload} /> : <Busy />;
  if (!data.jobs.length && !data.waiting.length) return <Empty title="No jobs yet">Deliveries your riders accept show here, and so do orders you enter yourself.</Empty>;
  return (
    <div className="space-y-3">
      {!!data.waiting.length && (
        <Section title={`Your orders without a rider (${data.waiting.length})`}>
          <ul className="divide-y divide-line">
            {data.waiting.map((j) => (
              <li key={j.id} className="space-y-2 py-3 text-sm">
                <p className="flex justify-between gap-3">
                  <span>{j.status === "search_decision" ? "None of your riders has taken it" : statusText(j)}</span>
                  <strong>{money(j.priceMinor)}</strong>
                </p>
                <Stops from={j.pickupAddress} to={j.destinationAddress} />
                {j.mine && <Link href={`/deliveries/${enc(j.id)}`} className="inline-block font-semibold text-flash-dark underline">Open or cancel</Link>}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {data.jobs.map((j) => (
          <article key={j.id} className="rounded-2xl bg-white p-4 ring-1 ring-line">
            <p className="mb-3 flex justify-between gap-2 text-sm">
              <strong>{j.driverName} <span className="font-normal text-muted">{j.plate}</span></strong>
              <span className="text-muted">{day(j.createdAt)}</span>
            </p>
            <JobView job={j} send={async (...a) => { const ok = await send(...a); reload(); return ok; }} />
          </article>
        ))}
      </div>
      <div className="flex justify-center gap-2">
        {!!before.length && <Button tone="secondary" onClick={() => setBefore(before.slice(0, -1))}>Newer</Button>}
        {data.next && <Button tone="secondary" onClick={() => setBefore([...before, data.next!])}>Older</Button>}
      </div>
    </div>
  );
}

type Row = { uid?: string; name?: string; delivered: number; returned: number; cancelled: number; totalMinor: number; meters: number };
function ReportTab({ base }: { base: string }) {
  const [days, setDays] = useState("1");
  const { data, error, reload } = useRemote<{ totals: Row; riders: Row[]; partial: boolean }>(`${base}/report?days=${days}`);
  const cell = "px-3 py-2.5 text-right tabular-nums";
  const cells = (r: Row): ReactNode => (
    <>
      <td className={cell}>{r.delivered}</td>
      <td className={cell}>{r.returned}</td>
      <td className={cell}>{r.cancelled}</td>
      <td className={cell}>{km(r.meters)}</td>
      <td className={`${cell} font-bold`}>{money(r.totalMinor)}</td>
    </>
  );
  return (
    <Section title="Deliveries and money" action={<Chips label="Period" value={days} options={[["1", "Today"], ["7", "7 days"], ["30", "30 days"]]} onChange={setDays} />}>
      <p className="mb-3 text-sm text-muted">Customers pay riders directly. The total is what each rider collected for delivered parcels.</p>
      {data?.partial && <Notice error="Only the latest 2,000 jobs are counted. Choose a shorter period for exact totals." />}
      {!data ? (
        error ? <Notice error={error} retry={reload} /> : <Busy />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-2 text-left font-semibold">Rider</th>
                {["Delivered", "Returned", "Cancelled", "Distance", "Total"].map((h) => <th key={h} className="px-3 text-right font-semibold">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.riders.map((r) => <tr key={r.uid}><th scope="row" className="text-left font-semibold">{r.name}</th>{cells(r)}</tr>)}
            </tbody>
            <tfoot className="border-t-2 border-ink"><tr><th scope="row" className="text-left">All riders</th>{cells(data.totals)}</tr></tfoot>
          </table>
        </div>
      )}
    </Section>
  );
}

type Member = { uid: string; name: string; email: string; role: string };
type TeamInvite = { id: string; contact: string; status: string; token: string; role?: string };
const roleName = (role?: string) => (role === "manager" ? "Administrator" : "Dispatcher");

function Team({ id, isOwner }: { id: string; isOwner: boolean }) {
  const invitations = `/v1/business/${enc(id)}/invitations`;
  const team = useRemote<{ members: Member[] }>(`/v1/delivery-companies/${enc(id)}/team`);
  const { data, error, reload } = useRemote<{ invitations: TeamInvite[] }>(invitations);
  const [contact, setContact] = useState("");
  const [role, setRole] = useState("merchant");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const run = async (path: string, body: object, done: (r: { emailed?: boolean }) => string) => {
    setFailed(null);
    setBusy(true);
    try {
      toast(done(await command<{ emailed?: boolean }>(path, body)));
      return true;
    } catch (e) {
      setFailed(friendly(e));
      return false;
    } finally {
      setBusy(false);
      reload();
      team.reload();
    }
  };
  const add = async () => {
    if (await run(invitations, { contact, role }, (r) => (r.emailed ? "Invited. We are emailing them the link." : "Invited. Copy the link and send it to them."))) setContact("");
  };
  const waiting = data?.invitations.filter((i) => i.status === "pending") ?? [];
  return (
    <Section title="Administrators and dispatchers">
      <p className="mb-3 text-sm text-muted">Administrators can change vehicles, riders and company details. Dispatchers watch the map and handle jobs.{isOwner ? "" : " Only the owner can add or remove administrators."}</p>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        {isOwner && <Chips label="Role" value={role} options={[["merchant", "Dispatcher"], ["manager", "Administrator"]]} onChange={setRole} />}
        <div className="flex gap-2">
          <input type="email" autoCapitalize="none" aria-label="Their Google email" placeholder="Their Google email" value={contact} onChange={(e) => setContact(e.target.value)} className={inputClass} />
          <Button type="submit" disabled={busy || !contact.trim()}>Invite</Button>
        </div>
      </form>
      <div className="mt-3"><Notice error={failed ?? error ?? team.error} /></div>
      <ul className="mt-2 divide-y divide-line">
        {team.data?.members.map((m) => (
          <li key={m.uid} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className="min-w-0">
              <strong className="block truncate">{m.name}</strong>
              <span className="block truncate text-muted">{roleName(m.role)}{m.email ? `, ${m.email}` : ""}</span>
            </span>
            {(isOwner || m.role !== "manager") && (
              <Button tone="ghost" disabled={busy} aria-label={`Remove ${m.name}`} onClick={async () => (await confirmDialog(`Remove ${m.name}?`, "They lose access to this company at once.", "Remove")) && void run(`/v1/delivery-companies/${enc(id)}/team/remove`, { uid: m.uid }, () => `${m.name} was removed`)}>Remove</Button>
            )}
          </li>
        ))}
        {waiting.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
            <span className="min-w-0">
              <span className="block truncate">{i.contact}</span>
              <span className="text-muted">{roleName(i.role)}, not joined yet</span>
            </span>
            <span className="flex gap-1">
              <Button tone="secondary" onClick={() => void navigator.clipboard.writeText(`${location.origin}/team?token=${enc(i.token)}`).then(() => toast("Link copied. Send it to them."), () => toast("Could not copy the link"))}>Copy link</Button>
              {(isOwner || i.role !== "manager") && <Button tone="ghost" disabled={busy} onClick={() => void run(`${invitations}/${enc(i.id)}/revoke`, {}, () => "Invitation cancelled")}>Cancel</Button>}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
