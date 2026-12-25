import { useEffect, useRef, useState } from "react";
import { Camera, Navigation } from "lucide-react";
import { command, friendly, useRemote, type ApiError } from "../lib/api";
import { usePushState } from "../lib/push";
import type { Point } from "../lib/maps";
import { uploadRiderPhoto } from "../lib/photo";
import { ios, standalone } from "../lib/pwa";
import { act, directions, enc, etaText, km, money, PARCELS, statusText, vehicleLabel, type Delivery, type TripPlan, type TripStop, type Vehicle } from "../lib/send";
import { useSeo } from "../lib/seo";
import { RideLogs } from "./RideLogs";
import { LiveMap, type Pin } from "../components/LiveMap";
import { stopPins, tripRoad, TripStops } from "../components/Trip";
import { Busy, Button, Field, inputClass, Notice, Switch } from "../components/forms";
import { PushSetting } from "../components/PushCard";
import { confirmDialog, toast } from "../components/Toast";
import { Empty, Face, PinScreen, Reach, Section, SignInGate, Stops, useNow } from "../components/ui";

type Courier = { /** Parcels on board, the offer to answer, and the stops of a trip with several. */ jobs?: Delivery[]; offers?: Delivery[]; trip?: TripPlan | null; offerStops?: TripStop[]; company: { id: string; name: string; phone: string }; name: string; phone: string; photoUrl: string; profileDone: boolean; vehicle: Vehicle | null; ready: boolean; reason: string; presence: { online: boolean; location: Point | null } | null; job: Delivery | null; serverNow: number };

export function RidePage() {
  useSeo({ title: "Ride", noindex: true });
  return (
    <SignInGate reason="Sign in with the account you joined your delivery company with.">
      <Ride />
    </SignInGate>
  );
}

/** Sends this phone's position every 10 seconds while the rider is online. */
function useSharing(on: boolean, vehicleType: string | undefined, after: () => void) {
  const [at, setAt] = useState<Point | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const done = useRef(after);
  done.current = after;
  useEffect(() => {
    if (!on || !vehicleType) return;
    if (!navigator.geolocation) return setProblem("This browser can't share your location.");
    let last: GeolocationPosition | null = null;
    let sent = 0;
    let sending = false;
    const send = async () => {
      // The same fix is never sent twice; the server refuses old ones.
      if (!last || sending || last.timestamp <= sent || Date.now() - last.timestamp > 25000) return;
      sending = true;
      const { latitude: lat, longitude: lng, accuracy } = last.coords;
      const capturedAt = Math.round(last.timestamp);
      try {
        await command("/v1/ride-driver/presence", { online: true, available: true, vehicleType, location: { lat, lng, accuracy, capturedAt } });
        const first = !sent;
        sent = capturedAt;
        setAt({ lat, lng });
        setProblem(null);
        if (first) done.current();
      } catch (e) {
        setProblem(accuracy > 100 ? "Your GPS signal is weak. Move into the open for a clearer signal." : friendly(e));
      } finally {
        sending = false;
      }
    };
    const refused = (e: GeolocationPositionError) => {
      // One slow reading is normal; warn only once the last position is old.
      if (e.code !== 1 && last && Date.now() - last.timestamp < 30000) return;
      setProblem(e.code === 1 ? (ios() ? `Allow location in iPhone Settings, Privacy & Security, Location Services, ${standalone() ? "AuraSend or Safari Websites" : "Safari Websites"}, then go online again.` : "Allow location for this site in your browser settings, then go online again.") : "Waiting for a GPS signal…");
    };
    const found = (p: GeolocationPosition) => {
      const first = !last;
      last = p;
      if (first) void send();
    };
    const watch = navigator.geolocation.watchPosition(found, refused, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    // A parked phone may stop reporting, so ask for a new fix each time too.
    const locate = () => navigator.geolocation.getCurrentPosition((p) => ((last = p), void send()), refused, { enableHighAccuracy: true, maximumAge: 0, timeout: 9000 });
    const timer = setInterval(locate, 10000);
    // Riders stay findable only while the page is awake, so keep the screen on.
    let lock: { release: () => Promise<void> } | null = null;
    const lockScreen = () => void (navigator as any).wakeLock?.request("screen").then((l: any) => (lock = l)).catch(() => {});
    lockScreen();
    // Phones pause the page while a rider is in Maps or on a call: catch up at once on return.
    const stayAwake = () => {
      if (document.visibilityState !== "visible") return;
      lockScreen();
      locate();
    };
    document.addEventListener("visibilitychange", stayAwake);
    return () => {
      navigator.geolocation.clearWatch(watch);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", stayAwake);
      void lock?.release().catch(() => {});
    };
  }, [on, vehicleType]);
  return { at, problem };
}

/** What customers see: a real photo, first and last name, and a phone number. */
function ProfileForm({ data, onSaved, onClose }: { data: Courier; onSaved: () => void; onClose?: () => void }) {
  const [form, setForm] = useState({ name: data.name, phone: data.phone });
  const [photo, setPhoto] = useState<{ id: string; url: string } | null>(null);
  const [busy, setBusy] = useState<"photo" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const src = photo?.url ?? data.photoUrl;
  const work = async (what: "photo" | "save", fn: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(friendly(e));
    }
    setBusy(null);
  };
  const save = () =>
    work("save", async () => {
      if (!src) throw new Error("Add a clear photo of your face.");
      if (form.name.trim().split(/\s+/).filter((w) => w.length > 1).length < 2) throw new Error("Enter your first and last name.");
      await command("/v1/delivery-courier/profile", { ...form, ...(photo ? { photoId: photo.id } : {}) });
      toast("Your details are saved");
      onSaved();
      onClose?.();
    });
  return (
    <form
      className="mx-auto max-w-md space-y-4 rounded-2xl bg-white p-5 ring-1 ring-line"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div>
        <h1 className="text-2xl font-extrabold">{data.profileDone ? "Your details" : "Finish your rider profile"}</h1>
        <p className="mt-1 text-sm text-muted">Customers see this when you take their delivery, so they know who is at the door.{data.profileDone ? "" : " You need it before you can go online."}</p>
      </div>
      <div className="flex items-center gap-4">
        <Face src={src} name={form.name} className="h-24 w-24 text-2xl" />
        <div>
          <Button tone="secondary" disabled={!!busy} onClick={() => file.current?.click()}>
            <Camera className="h-4 w-4" /> {busy === "photo" ? "Uploading…" : src ? "Change photo" : "Add photo"}
          </Button>
          <p className="mt-1.5 text-xs text-muted">Your face, in good light, without a helmet.</p>
        </div>
        <input
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Your photo"
          className="hidden"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            e.target.value = "";
            if (chosen) void work("photo", async () => setPhoto(await uploadRiderPhoto(chosen)));
          }}
        />
      </div>
      <Field label="First and last name">
        <input autoComplete="name" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} />
      </Field>
      <Field label="Phone number" hint="Customers and your dispatcher call this number.">
        <input type="tel" autoComplete="tel" maxLength={25} placeholder="0770 400 338" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputClass} />
      </Field>
      <Notice error={error} />
      <Button type="submit" disabled={!!busy} className="w-full py-3">{busy === "save" ? "Saving…" : "Save"}</Button>
      {onClose && <Button tone="ghost" className="w-full" onClick={onClose}>Cancel</Button>}
    </form>
  );
}

function Ride() {
  const { data, error, reload } = useRemote<Courier>("/v1/delivery-courier", 3000);
  const [wants, setWants] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  // A stop the rider opened instead of the next one, until that stop is done.
  const [picked, setPicked] = useState<string | null>(null);
  const left = data?.trip?.stops.length ?? 0;
  useEffect(() => setPicked(null), [left]);
  const alerts = usePushState();
  const online = wants ?? data?.presence?.online ?? false;
  useEffect(() => {
    // A finished tap counts for sound on iPhones; a press does not.
    for (const type of ["touchend", "click"]) window.addEventListener(type, unlockSound);
    return () => ["touchend", "click"].forEach((type) => window.removeEventListener(type, unlockSound));
  }, []);
  const { at, problem } = useSharing(online && !!data?.vehicle, data?.vehicle?.type, reload);
  if (!data)
    return error ? (
      <Empty title="Not a rider yet">
        <p>{error}</p>
        <Button className="mt-4" tone="secondary" onClick={reload}>Try again</Button>
      </Empty>
    ) : (
      <Busy />
    );

  const { vehicle } = data;
  const asking = data.job?.status === "driver_notified";
  const offers = data.offers ?? (asking ? [data.job!] : []);
  const jobs = data.jobs ?? (data.job && !asking ? [data.job] : []);
  const trip = data.trip?.stops.length ? data.trip : null;
  const next = trip?.stops[0].rideId;
  const current = jobs.find((j) => j.id === picked) ?? jobs.find((j) => j.id === next) ?? jobs[0] ?? null;
  const offered = !!offers.length;
  const job = current ?? offers[0] ?? null;
  // A parcel in hand always comes first.
  if (!job && (editing || !data.profileDone)) return <ProfileForm data={data} onSaved={reload} onClose={data.profileDone ? () => setEditing(false) : undefined} />;
  const setOnline = async (on: boolean) => {
    setWants(on);
    if (on || !vehicle) return;
    try {
      await command("/v1/ride-driver/presence", { online: false, available: false, vehicleType: vehicle.type });
      reload();
    } catch (e) {
      setWants(true);
      toast(friendly(e));
    }
  };
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast(friendly(e));
    } finally {
      reload();
      setBusy(false);
    }
  };
  const me = at ?? data.presence?.location ?? null;
  const pins: Pin[] = [
    ...(me ? [{ id: "me", at: me, kind: "rider" as const, label: "You" }] : []),
    ...(offered && data.offerStops?.length ? stopPins(data.offerStops) : trip ? stopPins(trip.stops) : job ? [{ id: "from", at: job.pickupCoords, kind: "pickup" as const, label: "Pickup" }, { id: "to", at: job.destinationCoords, kind: "dropoff" as const, label: "Drop-off" }] : []),
  ];

  const card = current && <JobCard key={current.id} job={current} companyId={data.company.id} companyPhone={data.company.phone} busy={busy} run={run} />;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,27rem)_1fr] lg:items-start">
      <div className="space-y-4">
        {/* A new offer goes above everything, so Accept is on screen at once. */}
        {offered && <OfferCard key={offers[0].id} offers={offers} jobs={jobs} stops={data.offerStops ?? []} busy={busy} run={run} serverNow={data.serverNow} />}
        {/* The work in hand comes before the profile and settings. */}
        {trip && (
          <Section title={`Your trip, ${jobs.length} ${jobs.length === 1 ? "parcel" : "parcels"}`}>
            <TripStops stops={trip.stops} parcels={jobs} selected={current?.id} onPick={setPicked} />
          </Section>
        )}
        {card}
        <div className="flex flex-wrap items-start gap-3">
          <Face src={data.photoUrl} name={data.name} className="h-14 w-14" />
          <div className="min-w-48 flex-1">
            <h1 className="text-2xl font-extrabold">{data.name}</h1>
            <p className="text-sm text-muted">
              {data.company.name}
              {vehicle ? `, ${vehicleLabel(vehicle.type)} ${vehicle.plate}` : ""}
            </p>
            {!job && <button type="button" onClick={() => setEditing(true)} className="text-left text-sm font-semibold text-flash-dark underline">Edit your details</button>}
          </div>
          <PinScreen path="/ride" />
        </div>
        {alerts !== "on" && (
          <div className="space-y-2">
            <p className="text-sm font-semibold">Without notifications you miss jobs when your phone is locked or you are in Maps.</p>
            <PushSetting />
          </div>
        )}
        {!data.ready && !job && <Notice error={data.reason} />}
        {!jobs.length && <Switch checked={online} disabled={!data.ready && !online} onChange={(v) => void setOnline(v)} label={online ? "You are online" : "You are offline"} hint={online ? "Keep this page open to get jobs." : "Go online to get jobs near you."} />}
        {online && <Notice error={problem} />}
        {!card && !offered && online && !problem && <Section title="Waiting for a job">New jobs show here and ring. You have about 40 seconds to accept.</Section>}
        <RideLogs hasVehicle={!!vehicle} onJob={!!job} changed={reload} />
        {alerts === "on" && <PushSetting />}
      </div>
      <LiveMap label="Your map" pins={pins} road={offered && data.offerStops?.length ? undefined : trip ? tripRoad(trip, me) : job ? { trip: job.route?.polyline?.encodedPolyline, leg: job.eta?.path, at: me } : undefined} className={`${offered ? "" : "order-first"} h-56 rounded-2xl ring-1 ring-line lg:sticky lg:top-20 lg:order-none lg:h-[calc(100dvh-6.5rem)]`} />
    </div>
  );
}

// Phones stay silent unless the sound was started by a tap, and iPhones stop
// it again after a call or a locked screen. Every tap on this page readies it.
let audio: AudioContext | null = null;
function unlockSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state !== "running") void audio.resume().catch(() => {});
  } catch {
    /* no sound here; the job still shows */
  }
}

function ring() {
  navigator.vibrate?.([300, 150, 300]);
  unlockSound();
  if (!audio) return;
  try {
    const out = audio;
    [0, 0.35, 0.7].forEach((t) => {
      const o = out.createOscillator();
      const g = out.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, out.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, out.currentTime + t + 0.3);
      o.connect(g).connect(out.destination);
      o.start(out.currentTime + t);
      o.stop(out.currentTime + t + 0.3);
    });
  } catch {
    /* the browser wants a tap first */
  }
}

type Run = (fn: () => Promise<unknown>) => Promise<void>;
const parcelText = (job: Delivery) => `${PARCELS.find((p) => p.value === job.parcelType)?.label ?? "Parcel"}, ${job.parcelSize}`;

/** One delivery, or a whole trip, to accept or skip in one tap. */
function OfferCard({ offers, jobs, stops, busy, run, serverNow }: { offers: Delivery[]; jobs: Delivery[]; stops: TripStop[]; busy: boolean; run: Run; serverNow: number }) {
  const job = offers[0];
  const now = useNow(1000);
  const skew = useRef(serverNow - Date.now());
  skew.current = serverNow - Date.now() > skew.current ? serverNow - Date.now() : skew.current;
  useEffect(() => {
    window.scrollTo({ top: 0 });
    // Keeps ringing until the rider answers or the offer moves on.
    ring();
    const again = setInterval(ring, 4000);
    return () => clearInterval(again);
  }, []);

  const respond = (action: "accept" | "reject") =>
    run(async () => {
      // Straight after unlocking, the phone may still be finding its position.
      for (let left = 4; ; left--) {
        try {
          return await command(`/v1/rides/${enc(job.id)}/respond`, { action, expectedVersion: job.version });
        } catch (e) {
          if ((e as ApiError).code !== "STALE_DRIVER" || !left) throw e;
          await new Promise((done) => setTimeout(done, 2500));
        }
      }
    });
  const many = offers.length > 1;
    const left = Math.max(0, Math.round(((job.offerExpiresAt ?? 0) - now - skew.current) / 1000));
    return (
      <section className="space-y-4 rounded-2xl bg-white p-5 ring-2 ring-flash" aria-live="assertive">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-bold text-flash-dark">{many ? `New trip, ${offers.length} parcels` : jobs.length ? "Add to your trip" : "New delivery"}, {left} s to answer</p>
            <p className="text-3xl font-extrabold">{money(offers.reduce((sum, o) => sum + (o.quotedFareMinor ?? 0), 0))}</p>
          </div>
          <p className="text-right text-sm text-muted">
            {many ? `${stops.length} stops` : km(job.distanceMeters)}
            <br />
            {many ? "in total" : parcelText(job)}
          </p>
        </div>
        {stops.length ? <TripStops stops={stops} parcels={[...jobs, ...offers]} fresh={jobs.length ? offers.map((o) => o.id) : undefined} /> : <Stops from={job.pickupAddress} to={job.destinationAddress} />}
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <Button tone="secondary" disabled={busy} onClick={() => void respond("reject")}>Skip</Button>
          <Button className="py-3.5 text-base" disabled={busy} onClick={() => void respond("accept")}>{busy ? "One moment…" : many ? "Accept all" : "Accept"}</Button>
        </div>
      </section>
    );
}

function JobCard({ job, companyId, companyPhone, busy, run }: { job: Delivery; companyId: string; companyPhone: string; busy: boolean; run: Run }) {
  const [code, setCode] = useState("");
  useEffect(() => setCode(""), [job.status]);
  const price = money(job.agreedPriceMinor ?? job.quotedFareMinor);

  const step = {
    accepted: { title: "Job accepted", label: "Start, going to pickup", action: "driver_en_route" },
    driver_en_route: { title: "Go to the pickup", label: "I'm at the pickup", action: "driver_arrived" },
    driver_arrived: { title: "Collect the parcel", label: "Parcel collected", action: "in_progress", code: "Pickup PIN", hint: "The sender has a 4-digit PIN." },
    in_progress: { title: "Take it to the drop-off", label: "Parcel delivered", action: "completed", code: "Delivery code", hint: job.recipientName ? `${job.recipientName} has a 4-digit code.` : "Whoever receives it has a 4-digit code. The sender has it too." },
  }[job.status] as { title: string; label: string; action: string; code?: string; hint?: string } | undefined;
  const collected = job.status === "in_progress";
  // No recipient given: the sender arranges the drop-off.
  const toSender = !collected || !job.recipientPhone;
  const person = !toSender ? { name: job.recipientName || "Recipient", phone: job.recipientPhone } : { name: job.riderName || "Sender", phone: job.riderPhone };
  const collectHere = job.payer === "recipient" ? collected : !collected;
  // Parcels sent from the main Aura app have no recipient code.
  const needsCode = !!step?.code && (!collected || !!job.concurrent);
  return (
    <section className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-line">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xl font-extrabold">{step?.title ?? statusText(job)}</h2>
        <strong className="text-xl">{price}</strong>
      </div>
      {etaText(job) && <p className="font-semibold text-flash-dark">{etaText(job)}</p>}
      <Stops from={job.pickupAddress} to={job.destinationAddress} />
      <div className="flex items-center gap-3 rounded-xl bg-page p-3">
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">{!toSender ? "Recipient" : collected ? "Sender, who arranges the drop-off" : "Sender"}</span>
          <span className="block truncate font-bold">{person.name}</span>
        </span>
        <Reach name={person.name} phone={person.phone} />
        <a href={directions(collected ? job.destinationCoords : job.pickupCoords)} target="_blank" rel="noopener noreferrer" className="flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-sm font-bold text-white">
          <Navigation className="h-4 w-4" /> Directions
        </a>
      </div>
      <p className="text-sm">
        {parcelText(job)}. {job.notes}
      </p>
      <p className={`rounded-xl p-3 text-sm font-semibold ${collectHere ? "bg-gold/20" : "bg-page"}`}>{collectHere ? `Collect ${price} from ${collected ? job.recipientName || "whoever receives it" : person.name} here.` : job.payer === "recipient" ? `The recipient pays ${price} at drop-off.` : "Already paid at pickup."}</p>
      {job.unconfirmed && <p role="status" className="rounded-xl bg-flash/8 p-3 text-sm font-semibold text-flash-dark">Wait here. The customer is confirming now, and this takes three minutes at most. We tell you when to set off.</p>}
      {step && !job.unconfirmed && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => act(job, step.action, collected ? { code } : { pin: code }));
          }}
        >
          {needsCode && (
            <Field label={step.code!} hint={step.hint}>
              <input inputMode="numeric" autoComplete="off" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className={`${inputClass} text-center text-2xl font-extrabold tracking-[0.4em]`} />
            </Field>
          )}
          <Button type="submit" className="w-full py-3.5 text-base" disabled={busy || (needsCode && code.length !== 4)}>
            {step.label}
          </Button>
        </form>
      )}
      {collected ? (
        <p className="text-sm text-muted">
          Can't deliver it, or no code? <a href={`tel:${companyPhone}`} className="font-semibold underline">Call your dispatcher</a>, who can close the job.
        </p>
      ) : (
        job.companyId && (
          <button type="button" disabled={busy} className="text-sm font-semibold text-deal underline" onClick={async () => (await confirmDialog("Give up this job?", "It goes to another rider.", "Give it up")) && run(() => command(`/v1/delivery-companies/${enc(companyId)}/jobs/${enc(job.id)}`, { action: "release", expectedVersion: job.version }))}>
            I can't do this job
          </button>
        )
      )}
    </section>
  );
}
