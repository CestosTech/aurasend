import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bike, Camera, ClipboardList, Download, Map as MapIcon, MapPin, Plus, Share2 } from "lucide-react";
import { command, friendly, useRemote } from "../lib/api";
import { HomePage } from "./Home";
import { authConfigured, likelySignedIn, requireLogin, useAuthState } from "../lib/auth";
import type { Point } from "../lib/maps";
import { Link, navigate } from "../lib/router";
import { ago, canTake, COLLECTED, day, enc, ENDED, etaText, km, money, newKey, riderStatus, statusText, statusTone, VEHICLES, vehicleLabel, whatsapp, type FleetRider, type Job, type Vehicle, type VehicleType } from "../lib/send";
import { uploadPhoto } from "../lib/photo";
import { COLOURS, makesFor, modelsFor } from "../lib/vehicles";
import { setWaiting } from "../lib/waiting";
import { companyGuide } from "../lib/guide";
import { COMPANY_SEO, SITE_URL, useSeo } from "../lib/seo";
import { downloadCsv } from "../lib/csv";
import type { Mine } from "../components/Layout";
import { CompanyReports } from "../components/Reports";
import { Guide } from "../components/Guide";
import { LiveMap, type Pin } from "../components/LiveMap";
import { riderLabel, stopPins, TripPlanner, tripRoad, TripStops } from "../components/Trip";
import { DateTimeField, Dialog, Dropdown } from "../components/Pickers";
import { CostsTab, LogsTab, RateSetting, VehiclePages } from "./CompanyLogs";
import { Busy, Button, Chips, Field, inputClass, Notice, Status, Switch } from "../components/forms";
import { confirmDialog, toast } from "../components/Toast";
import { Empty, Face, PinScreen, Reach, Section, SignInGate, Stops } from "../components/ui";

const PlacePicker = lazy(() => import("../components/PlacePicker"));
type Company = { id: string; name: string; phone: string; address: string; area: string; description: string; coords: Point | null; status: string; active: boolean; canManage: boolean; isOwner: boolean; dispatchMode?: "auto" | "manual"; booking?: boolean; lrdPerUsd?: number | null };
type Invite = { id: string; name: string; phone: string; email: string; token: string; vehicleId: string | null; expiresAt: number };
type Fleet = { company: Company; waiting: number; logsWaiting: number; reportsOpen?: number; riders: FleetRider[]; vehicles: Vehicle[]; invites: Invite[]; at: number };

export function CompanyPage({ id, tab }: { id?: string; tab?: string }) {
  useSeo(id ? { title: "Fleet control panel", noindex: true } : COMPANY_SEO);
  const { user, ready } = useAuthState();
  if (!id && authConfigured && (ready ? !user || user.isAnonymous : !likelySignedIn())) return <Welcome />;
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
          <button type="button" onClick={() => void requireLogin("Sign in to register your company.")} className="rounded-full bg-white px-6 py-3 font-extrabold text-flash-dark">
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
      <Guide title="How to get started" content={companyGuide} />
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
  useEffect(() => void (data && setWaiting(id, data.waiting + (data.reportsOpen ?? 0), data.logsWaiting ?? 0)), [id, data]);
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
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold">{company.name}</h1>
        <PinScreen path={`/company/${id}`} />
      </div>
      {error && <Notice error={`Showing the last update. ${error}`} />}
      {!company.active && (
        <div className="rounded-2xl bg-gold/20 p-4 ring-1 ring-gold/40">
          <p className="font-bold">{company.status === "changes_requested" ? "Aura asked for changes" : "Waiting for Aura's approval"}</p>
          <p className="text-sm">{company.status === "changes_requested" ? "Check your notifications, then update your details in Settings." : "Set up your vehicles and riders now. Jobs start once you are approved."}</p>
        </div>
      )}
      {company.active && company.dispatchMode === "manual" && data.waiting > 0 && tab !== "jobs" && (
        <Link href={`/company/${enc(id)}/jobs`} className="fx-rise block rounded-2xl bg-ink p-4 font-bold text-white">
          {data.waiting === 1 ? "1 order needs a rider" : `${data.waiting} orders need a rider`}. <span className="underline">Choose now</span>
        </Link>
      )}
      {tab === "map" && <MapTab fleet={data} send={send} />}
      {["vehicles", "logs", "costs"].includes(tab) && <VehiclePages id={id} tab={tab} waiting={data.logsWaiting ?? 0} canManage={company.canManage} />}
      {tab === "logs" && <LogsTab base={base} canManage={company.canManage} vehicles={data.vehicles} rate={company.lrdPerUsd ?? null} changed={reload} />}
      {tab === "costs" && company.canManage && <CostsTab base={base} />}
      {tab === "vehicles" && <VehiclesTab fleet={data} base={base} send={send} reload={reload} />}
      {tab === "riders" && <RidersTab fleet={data} base={base} send={send} reload={reload} />}
      {tab === "jobs" && <CompanyReports base={base} count={data.reportsOpen ?? 0} changed={reload} />}
      {tab === "jobs" && <JobsTab fleet={data} base={base} send={send} />}
      {tab === "report" && (
        <div className="space-y-4">
          {company.canManage && <Cash base={base} />}
          <ReportTab base={base} />
        </div>
      )}
      {tab === "settings" && company.canManage && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <CompanyForm company={company} onDone={reload} />
          <div className="space-y-4">
            <Orders company={company} base={base} onSaved={reload} />
            <RateSetting base={base} rate={company.lrdPerUsd ?? null} onSaved={reload} />
            <Team id={id} isOwner={company.isOwner} />
          </div>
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
  const [open, setOpen] = useState<string | null>(null);
  const trip = rider?.trip?.stops.length ? rider.trip : null;
  const pins = useMemo<Pin[]>(
    () => [
      ...riders.filter((r) => r.location && r.status !== "paused" && (r.status !== "offline" || (r.lastSeenSeconds ?? 1e9) < 86400)).map((r) => ({ id: r.uid, at: r.location!, kind: "rider" as const, label: r.name.split(" ").slice(-1)[0], color: riderStatus[r.status].color, faded: r.stale })),
      ...(trip ? stopPins(trip.stops) : rider?.job ? [{ id: "from", at: rider.job.pickupCoords, kind: "pickup" as const, label: "Pickup" }, { id: "to", at: rider.job.destinationCoords, kind: "dropoff" as const, label: "Drop-off" }] : []),
    ],
    [riders, rider?.job?.id, trip],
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[22rem_1fr]">
      <div className="space-y-3 lg:max-h-[calc(100dvh-11rem)] lg:overflow-y-auto lg:p-px">
        <p className="text-sm">
          <strong>{working}</strong> on a job, <strong>{free}</strong> available, <strong>{riders.length - working - free}</strong> off duty
        </p>
        {riders.map((r) => (
          <div key={r.uid} className={`rounded-2xl bg-white ring-1 ${selected === r.uid ? "ring-2 ring-flash" : "ring-line"}`}>
            <button type="button" aria-expanded={selected === r.uid} onClick={() => setSelected(selected === r.uid ? null : r.uid)} className="flex w-full items-center justify-between gap-3 p-3 text-left">
              <Face src={r.photoUrl} name={r.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{r.name}</span>
                <span className="block text-xs text-muted">
                  {plate(r) ? `${vehicleLabel(plate(r)!.type)} ${plate(r)!.plate}` : "No vehicle"}
                  {r.stale ? `, seen ${ago(r.lastSeenSeconds)}` : ""}
                </span>
                {(r.jobs?.length ?? 0) > 1 && <span className="block text-xs font-semibold">{r.jobs!.length} parcels on this trip</span>}
                {r.job && etaText(r.job) && <span className="block text-xs font-semibold text-flash-dark">{etaText(r.job)}</span>}
              </span>
              <Dot status={r.status} />
            </button>
            {selected === r.uid && (
              <div className="space-y-3 border-t border-line p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm">{r.phone}</span>
                  <Reach name={r.name} phone={r.phone} text={`Hello ${r.name}, this is ${fleet.company.name} dispatch.`} />
                </div>
                {!!r.trip?.stops.length && <TripStops stops={r.trip.stops} parcels={r.jobs} selected={(r.jobs!.find((j) => j.id === open) ?? r.job)?.id} onPick={setOpen} />}
                {r.job && <JobView key={(r.jobs?.find((j) => j.id === open) ?? r.job).id} job={r.jobs?.find((j) => j.id === open) ?? r.job} send={send} />}
              </div>
            )}
          </div>
        ))}
      </div>
      <LiveMap label="Fleet map" pins={pins} selected={selected} onSelect={setSelected} road={trip ? tripRoad(trip, rider!.location) : rider?.job ? { trip: rider.job.path, leg: rider.job.eta?.path, at: rider.location } : undefined} className="order-first h-72 rounded-2xl ring-1 ring-line lg:order-none lg:h-[calc(100dvh-11rem)]" />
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
      {etaText(job) && <p className="font-semibold text-flash-dark">{etaText(job)}</p>}
      <Stops from={`${job.customerName}, ${job.pickupAddress}`} to={`${job.recipientName ? `${job.recipientName}, ` : ""}${job.destinationAddress}`} />
      {job.closedReason && <p>{job.closedReason}</p>}
      {live && (
        <>
          <div className="flex items-center justify-between gap-2">
            <span>{collected && job.recipientPhone ? "Recipient" : "Sender"}</span>
            <Reach name={collected && job.recipientPhone ? job.recipientName ?? "" : job.customerName} phone={(collected && job.recipientPhone) || job.customerPhone} />
          </div>
          {collected ? (
            <div className="flex flex-wrap gap-2">
              <Button tone="secondary" onClick={() => setClosing("delivered")}>Delivered, no code</Button>
              <Button tone="danger" onClick={() => setClosing("returned")}>Return to sender</Button>
            </div>
          ) : (
            <Button tone="secondary" onClick={async () => (await confirmDialog("Give this job to another rider?", `${job.driverName} comes off it and ${!job.own ? "the search starts again. It may go to another company" : job.dispatch === "manual" ? "you choose someone else" : "your other riders are asked"}.`, "Find another rider")) && send(path, { action: "release", expectedVersion: job.version }, "Looking for another rider")}>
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
              {v.photoUrl ? <img src={v.photoUrl} alt="" className="h-14 w-20 shrink-0 rounded-xl object-cover ring-1 ring-line" /> : <span aria-hidden className="flex h-14 w-20 shrink-0 items-center justify-center rounded-xl bg-page text-muted"><Bike className="h-6 w-6" /></span>}
              <span className="min-w-36 flex-1">
                <strong className="block">{v.plate}</strong>
                <span className="text-sm text-muted">{[vehicleLabel(v.type), v.color, v.make, v.model].filter(Boolean).join(", ")}</span>
                {v.odometerKm != null && <span className="block text-sm text-muted">{v.odometerKm.toLocaleString()} km</span>}
                {v.reminders?.map((r) => <span key={r.kind} className={`block text-sm font-semibold ${r.overdue ? "text-deal" : "text-amber-800"}`}>{r.text}</span>)}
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
  const [photo, setPhoto] = useState<{ id: string | null; url: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const shown = photo ? photo.url : vehicle.photoUrl;
  const addPhoto = async (chosen: File) => {
    setUploading(true);
    setError(null);
    try {
      setPhoto(await uploadPhoto(`${base}/vehicle/uploads`, chosen, 1200));
    } catch (e) {
      setError(friendly(e));
    }
    setUploading(false);
  };
  const [care, setCare] = useState({ km: String(vehicle.serviceEveryKm ?? ""), days: String(vehicle.serviceEveryDays ?? ""), odometer: String(vehicle.odometerKm ?? "") });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [key] = useState(newKey);
  const patch = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const whole = (text: string) => {
        const digits = text.replace(/[\s,]/g, "");
        if (!/^\d*$/.test(digits)) throw new Error("Use whole numbers for the odometer and service.");
        return digits ? Number(digits) : null;
      };
      const odometer = whole(care.odometer);
      await command(`${base}/vehicles`, { ...form, ...(photo ? { photoId: photo.id } : {}), serviceEveryKm: whole(care.km), serviceEveryDays: whole(care.days), ...(odometer !== null && odometer !== vehicle.odometerKm ? { correctOdometerKm: odometer } : {}) }, key);
      onSaved();
      onClose();
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  };
  return (
    <Dialog title={vehicle.id ? "Edit vehicle" : "Add vehicle"} onClose={onClose} footer={<Button className="w-full" disabled={busy || uploading || !form.plate.trim()} onClick={() => void save()}>{busy ? "Saving…" : "Save vehicle"}</Button>}>
      <div className="space-y-4">
        <Chips label="Vehicle type" value={form.type} options={VEHICLES.map((v) => [v.value, v.label])} onChange={(type) => patch({ type })} />
        <Field label="Plate number">
          <input maxLength={15} autoCapitalize="characters" value={form.plate} onChange={(e) => patch({ plate: e.target.value.toUpperCase() })} className={inputClass} />
        </Field>
        <div className="grid grid-cols-3 gap-2">
          {([
            ["Make", form.make, makesFor(form.type), (make: string) => make !== form.make && patch({ make, model: "" })],
            ["Model", form.model, modelsFor(form.type, form.make), (model: string) => patch({ model })],
            ["Colour", form.color, COLOURS, (color: string) => patch({ color })],
          ] as const).map(([name, value, options, onChange]) => (
            <div key={name} className="min-w-0 space-y-1.5">
              <span aria-hidden className="block text-sm font-semibold">{name}</span>
              <Dropdown label={name} value={value} options={[...(value ? [{ value: "", label: "Not set" }] : []), ...options]} onChange={onChange} placeholder="Choose" allowCustom className="w-full" buttonClassName="w-full min-w-0 rounded-xl! py-2.5!" />
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3">
          {shown && <img src={shown} alt="The vehicle" className="h-16 w-24 shrink-0 rounded-xl object-cover ring-1 ring-line" />}
          <Button tone="secondary" disabled={uploading} onClick={() => file.current?.click()}>
            <Camera className="h-4 w-4" /> {uploading ? "Uploading…" : shown ? "Change photo" : "Add photo (optional)"}
          </Button>
          {shown && <button type="button" onClick={() => setPhoto({ id: null, url: "" })} className="text-sm font-semibold text-deal underline">Remove</button>}
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Vehicle photo" className="hidden" onChange={(e) => {
            const chosen = e.target.files?.[0];
            e.target.value = "";
            if (chosen) void addPhoto(chosen);
          }} />
        </div>
        {vehicle.id && <Chips label="Status" value={form.status} options={[["active", "On the road"], ["maintenance", "In repair"], ["retired", "Retired"]]} onChange={(status) => patch({ status })} />}
        <details open={!!vehicle.reminders?.length} className="rounded-xl p-3 ring-1 ring-line">
          <summary className="cursor-pointer text-sm font-semibold">Service, insurance and registration</summary>
          <div className="mt-3 space-y-3">
            <Field label="Odometer now, in km" hint="Riders update this when they log fuel. Correct it here if a reading was wrong.">
              <input inputMode="numeric" maxLength={9} value={care.odometer} onChange={(e) => setCare({ ...care, odometer: e.target.value })} className={inputClass} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Service every (km)"><input inputMode="numeric" maxLength={7} value={care.km} onChange={(e) => setCare({ ...care, km: e.target.value })} className={inputClass} /></Field>
              <Field label="or every (days)"><input inputMode="numeric" maxLength={4} value={care.days} onChange={(e) => setCare({ ...care, days: e.target.value })} className={inputClass} /></Field>
            </div>
            <Expiry label="Insurance ends" value={form.insuranceUntil} onChange={(insuranceUntil) => patch({ insuranceUntil })} />
            <Expiry label="Registration ends" value={form.registrationUntil} onChange={(registrationUntil) => patch({ registrationUntil })} />
            <p className="text-xs text-muted">Reminders show under Vehicles before each one is due.</p>
          </div>
        </details>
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

/** A date that may not be set. Kept as 2027-01-31, without a time zone. */
function Expiry({ label, value, onChange }: { label: string; value?: string | null; onChange: (v: string | null) => void }) {
  const text = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  if (!value) return <Button tone="secondary" onClick={() => onChange(text(Date.now() + 365 * 86400000))}><Plus className="h-4 w-4" /> {label}</Button>;
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1"><DateTimeField label={label} withTime={false} value={new Date(`${value}T12:00:00`).getTime()} onChange={(at) => onChange(text(at))} /></div>
      <button type="button" onClick={() => onChange(null)} className="text-sm font-semibold text-deal underline">Remove</button>
    </div>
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
              <Face src={r.photoUrl} name={r.name} />
              <span className="min-w-36 flex-1">
                <strong className="block">{r.name}</strong>
                {!r.profileDone && <span className="block text-sm font-semibold text-deal">Must add a photo, full name and phone first</span>}
                <span className="text-sm text-muted">
                  {[r.phone, r.ratingCount && `${r.rating} stars`, r.trips && `${r.trips} ${r.trips === 1 ? "trip" : "trips"}`].filter(Boolean).join(", ")}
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
      <Field label="Rider's first and last name">
        <input maxLength={80} value={form.name} onChange={(e) => patch({ name: e.target.value })} className={inputClass} />
      </Field>
      <Field label="Rider's phone" hint="Customers see this once the rider takes their job.">
        <input type="tel" maxLength={25} placeholder="0770 400 338" value={form.phone} onChange={(e) => patch({ phone: e.target.value })} className={inputClass} />
      </Field>
    </>
  );
}

function InviteForm({ base, vehicles, onClose, onSaved }: { base: string; vehicles: { value: string; label: string }[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: "", email: "", vehicleId: "" });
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
        <Field label="Rider's first and last name" hint="They add their own photo and phone number when they join.">
          <input maxLength={80} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className={inputClass} />
        </Field>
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

/** An order of the company's own that no rider has accepted yet. */
function WaitingOrder({ job, fleet, send }: { job: Job & { mine: boolean }; fleet: Fleet; send: Send }) {
  const [uid, setUid] = useState("");
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const asked = fleet.riders.find((r) => r.uid === job.askedUid);
  const free = fleet.riders.filter(canTake);
  const act = async (body: object, done: string) => {
    setBusy(true);
    const ok = await send(`jobs/${enc(job.id)}`, { ...body, expectedVersion: job.version }, done);
    setBusy(false);
    return ok;
  };
  return (
    <li className="space-y-3 py-3 text-sm">
      <p className="flex justify-between gap-3">
        <span className="font-semibold">{asked ? `Waiting for ${asked.name} to answer` : job.dispatch === "manual" ? "Choose a rider" : job.status === "search_decision" ? "None of your riders has taken it" : statusText(job)}</span>
        <strong>{money(job.priceMinor)}</strong>
      </p>
      <p className="text-muted">
        {[vehicleLabel(job.vehicleType), job.source === "booking" ? "from your booking page" : "", job.externalRef ? `your number ${job.externalRef}` : "", day(job.createdAt)].filter(Boolean).join(", ")}
      </p>
      <Stops from={`${job.customerName}, ${job.pickupAddress}`} to={`${job.recipientName ? `${job.recipientName}, ` : ""}${job.destinationAddress}`} />
      <div className="flex flex-wrap items-center gap-2">
        <Dropdown label="Rider" className="w-60" placeholder={free.length ? "Choose a rider" : "No rider is free"} value={uid} disabled={!free.length} options={free.map((r) => ({ value: r.uid, label: riderLabel(r, fleet.vehicles) }))} onChange={setUid} />
        <Button disabled={busy || !free.some((r) => r.uid === uid)} onClick={async () => (await act({ action: "assign", uid }, "The rider is alerted and has a minute to accept")) && setUid("")}>Send to rider</Button>
        <Reach name={job.customerName} phone={job.customerPhone} text={`Hello ${job.customerName}, this is ${fleet.company.name} about your delivery.`} />
        {job.mine && <Link href={`/deliveries/${enc(job.id)}`} className="font-semibold text-flash-dark underline">Open</Link>}
        <button type="button" onClick={() => setReason("")} className="font-semibold text-deal underline">Cancel order</button>
      </div>
      {reason !== null && (
        <Dialog title="Cancel this order" onClose={() => setReason(null)} footer={<Button tone="danger" className="w-full" disabled={busy || reason.trim().length < 5} onClick={async () => (await act({ action: "cancel", reason }, "Order cancelled")) && setReason(null)}>Cancel the order</Button>}>
          <Field label="Why?" hint="The customer sees this.">
            <textarea rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} />
          </Field>
        </Dialog>
      )}
    </li>
  );
}

function JobsTab({ fleet, base, send }: { fleet: Fleet; base: string; send: Send }) {
  const [before, setBefore] = useState<number[]>([]);
  const [planning, setPlanning] = useState(false);
  const cursor = before.at(-1);
  const { data, error, reload } = useRemote<{ waiting: (Job & { mine: boolean })[]; jobs: Job[]; next: number | null }>(`${base}/jobs${cursor ? `?before=${cursor}` : ""}`, 10000);
  if (!data) return error ? <Notice error={error} retry={reload} /> : <Busy />;
  if (!data.jobs.length && !data.waiting.length) return <Empty title="No jobs yet">Deliveries your riders accept show here, and so do orders you enter yourself.</Empty>;
  // Orders nobody is being asked about right now.
  const loose = data.waiting.filter((j) => ["requested", "searching", "search_decision"].includes(j.status));
  const sent: Send = async (...a) => { const ok = await send(...a); reload(); return ok; };
  return (
    <div className="space-y-3">
      {planning && <TripPlanner base={base} orders={loose} riders={fleet.riders} vehicles={fleet.vehicles} send={sent} onClose={() => setPlanning(false)} />}
      {!!data.waiting.length && (
        <Section title={`Your orders without a rider (${data.waiting.length})`}>
          {loose.length > 1 && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-flash/5 p-3">
              <p className="text-sm">One rider can take several of these on one trip.</p>
              <Button onClick={() => setPlanning(true)}>Plan a trip</Button>
            </div>
          )}
          <ul className="divide-y divide-line">
            {data.waiting.map((j) => (
              <WaitingOrder key={j.id} job={j} fleet={fleet} send={async (...a) => { const ok = await send(...a); reload(); return ok; }} />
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
            {/* The fleet has the arrival times of the jobs under way. */}
            <JobView job={{ ...j, eta: fleet.riders.flatMap((r) => r.jobs ?? (r.job ? [r.job] : [])).find((x) => x.id === j.id && x.status === j.status)?.eta }} send={async (...a) => { const ok = await send(...a); reload(); return ok; }} />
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
    <Section
      title="Deliveries and money"
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Chips label="Period" value={days} options={[["1", "Today"], ["7", "7 days"], ["30", "30 days"]]} onChange={setDays} />
          <Button
            tone="secondary"
            disabled={!data}
            onClick={() =>
              data &&
              downloadCsv(`deliveries-last-${days}-days.csv`, [
                ["Rider", "Delivered", "Returned", "Cancelled", "Distance km", "Total US$"],
                ...[...data.riders, { ...data.totals, name: "All riders" }].map((r) => [r.name ?? "", r.delivered, r.returned, r.cancelled, Number((r.meters / 1000).toFixed(1)), Number((r.totalMinor / 100).toFixed(2))]),
              ])
            }
          >
            <Download className="h-4 w-4" /> Export
          </Button>
        </div>
      }
    >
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

// ---- Money riders still hold ----

type Owed = { uid: string; name: string; jobs: number; totalMinor: number; expensesMinor?: number; since: number };
const due = (r: Pick<Owed, "totalMinor" | "expensesMinor">) => r.totalMinor - (r.expensesMinor ?? 0);
type Settled = { id: string; name: string; jobs: number; totalMinor: number; expensesMinor?: number; receivedMinor: number; createdAt: number };

/** What each rider collected and has not handed in. */
function Cash({ base }: { base: string }) {
  const { data, error, reload } = useRemote<{ riders: Owed[]; history: Settled[]; partial: boolean }>(`${base}/cash`, 30000);
  const [open, setOpen] = useState<Owed | null>(null);
  if (!data) return error ? <Notice error={error} retry={reload} /> : <Busy />;
  const short = (s: Settled) => due(s) - s.receivedMinor;
  return (
    <Section title="Cash with riders" action={<strong className="text-lg">{money(data.riders.reduce((sum, r) => sum + Math.max(0, due(r)), 0))}</strong>}>
      <p className="mb-2 text-sm text-muted">What each rider collected and has not handed in, for deliveries from the last 60 days. Expenses you approved are taken off.</p>
      {data.partial && <Notice error="Only the latest 5,000 jobs are counted. Settle these first." />}
      {!data.riders.length && <p className="py-3 text-sm">Nothing to collect.</p>}
      <ul className="divide-y divide-line">
        {data.riders.map((r) => (
          <li key={r.uid} className="flex flex-wrap items-center gap-3 py-3">
            <span className="min-w-36 flex-1">
              <strong className="block">{r.name}</strong>
              <span className="text-sm text-muted">{r.jobs} {r.jobs === 1 ? "delivery" : "deliveries"} since {day(r.since)}</span>
              {!!r.expensesMinor && <span className="block text-sm text-muted">{money(r.totalMinor)} collected, {money(r.expensesMinor)} in expenses</span>}
            </span>
            <strong>{due(r) < 0 ? `You owe ${money(-due(r))}` : money(due(r))}</strong>
            <Button onClick={() => setOpen(r)}>Settle</Button>
          </li>
        ))}
      </ul>
      {!!data.history.length && (
        <details className="mt-3 border-t border-line pt-3">
          <summary className="cursor-pointer text-sm font-semibold">Past settlements</summary>
          <ul className="mt-2 divide-y divide-line text-sm">
            {data.history.map((s) => (
              <li key={s.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{s.name}, {day(s.createdAt)}, {s.jobs} {s.jobs === 1 ? "delivery" : "deliveries"}</span>
                <span>
                  {due(s) < 0 ? <>Paid out <strong>{money(-s.receivedMinor)}</strong> of {money(-due(s))}</> : <><strong>{money(s.receivedMinor)}</strong> of {money(due(s))}</>}
                  {!!s.expensesMinor && <span className="text-muted"> after {money(s.expensesMinor)} in expenses</span>}
                  {short(s) !== 0 && <span className="ml-2 font-semibold text-deal">{money(Math.abs(short(s)))} {short(s) > 0 ? "short" : "over"}</span>}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {open && <SettleForm base={base} rider={open} onClose={() => (setOpen(null), reload())} />}
    </Section>
  );
}

function SettleForm({ base, rider, onClose }: { base: string; rider: Owed; onClose: () => void }) {
  const [amount, setAmount] = useState((Math.abs(due(rider)) / 100).toFixed(2));
  // The rider spent more than they collected, so the money goes the other way.
  const paying = due(rider) < 0;
  const [key] = useState(newKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const received = amount.trim() ? Math.round(Number(amount.replace(",", ".")) * 100) : NaN;
  const ok = Number.isInteger(received) && received >= 0 && (!paying || received <= -due(rider));
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await command(`${base}/settle`, { uid: rider.uid, totalMinor: rider.totalMinor, expensesMinor: rider.expensesMinor ?? 0, receivedMinor: paying ? 0 - received : received }, key);
      toast(`${rider.name} is settled`);
      onClose();
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  };
  return (
    <Dialog title={`Settle with ${rider.name}`} onClose={onClose} footer={<Button className="w-full" disabled={!ok || busy} onClick={() => void save()}>{busy ? "Saving…" : `${paying ? "I paid" : "I received"} ${money(ok ? received : null)}`}</Button>}>
      <div className="space-y-4">
        <p>
          {rider.name} collected <strong>{money(rider.totalMinor)}</strong> from {rider.jobs} {rider.jobs === 1 ? "delivery" : "deliveries"}
          {rider.expensesMinor ? <> and paid <strong>{money(rider.expensesMinor)}</strong> for expenses you approved. {paying ? "You owe them" : "They hand in"} <strong>{money(Math.abs(due(rider)))}</strong></> : null}.
        </p>
        <Field label={paying ? "Amount you paid the rider, in US dollars" : "Amount you received, in US dollars"} hint="If it is less, the difference is shown as short in past settlements.">
          <input inputMode="decimal" maxLength={10} value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
        </Field>
        <Notice error={error} />
      </div>
    </Dialog>
  );
}

// ---- The company's own orders ----

/** Who hands out the company's orders, and the form for its website or app. */
function Orders({ company, base, onSaved }: { company: Company; base: string; onSaved: () => void }) {
  const [saved, setSaved] = useState({ dispatchMode: company.dispatchMode ?? "auto", booking: company.booking ?? false });
  const [busy, setBusy] = useState(false);
  const save = async (change: Partial<typeof saved>) => {
    const next = { ...saved, ...change };
    setBusy(true);
    try {
      await command(`${base}/order-settings`, next);
      setSaved(next);
      toast("Saved");
      onSaved();
    } catch (e) {
      toast(friendly(e));
    }
    setBusy(false);
  };
  const link = `${import.meta.env.DEV ? location.origin : SITE_URL}/book/${enc(company.id)}`;
  const title = `Book a delivery with ${company.name}`.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const code = `<iframe src="${link}" title="${title}" allow="geolocation" style="width:100%;height:800px;border:0"></iframe>`;
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => toast("Copied"), () => toast("Could not copy it"));
  const modes = [
    ["auto", "Automatic", "Your nearest free rider with the right vehicle is asked, then the next."],
    ["manual", "We choose the rider", "Orders wait in Jobs, your team is alerted, and you send each one to a rider."],
  ] as const;
  return (
    <Section title="Your own orders">
      <p className="mb-3 text-sm text-muted">Orders you enter, and orders from your booking form. Only your riders get them. Jobs from the AuraSend site are always handed out automatically.</p>
      <div role="radiogroup" aria-label="Who picks the rider" className="space-y-2">
        {modes.map(([value, name, text]) => (
          <button key={value} type="button" role="radio" aria-checked={saved.dispatchMode === value} disabled={busy} onClick={() => saved.dispatchMode !== value && void save({ dispatchMode: value })} className={`block w-full rounded-xl p-3 text-left ring-1 ${saved.dispatchMode === value ? "bg-flash/8 ring-2 ring-flash" : "ring-line hover:ring-ink"}`}>
            <strong className="block text-sm">{name}</strong>
            <span className="block text-xs text-muted">{text}</span>
          </button>
        ))}
      </div>
      <h3 className="mt-5 mb-2 font-bold">Booking form for your website or app</h3>
      <Switch checked={saved.booking} disabled={busy} onChange={(booking) => void save({ booking })} label="Take orders through your booking form" hint="Customers order without signing in, at Aura's prices." />
      {saved.booking && (
        <div className="mt-3 space-y-3">
          {!company.active && <Notice error="The form opens once Aura approves your company." />}
          <Field label="Link" hint="Open it in your app's web view, or share it.">
            <input readOnly value={link} onFocus={(e) => e.target.select()} className={inputClass} />
          </Field>
          <Field label="Code for your website">
            <textarea readOnly rows={4} value={code} onFocus={(e) => e.target.select()} className={`${inputClass} font-mono text-xs`} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button tone="secondary" onClick={() => copy(link)}>Copy link</Button>
            <Button tone="secondary" onClick={() => copy(code)}>Copy code</Button>
            <a href={link} target="_blank" rel="noopener" className="px-3 py-2.5 text-sm font-semibold text-flash-dark underline">See the form</a>
          </div>
          <p className="text-xs text-muted">To match an order with your own system, add <code>?ref=YOUR-NUMBER</code> to the link. It shows on the job here.</p>
        </div>
      )}
    </Section>
  );
}
