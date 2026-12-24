import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Bike, Car, MapPin, Truck } from "lucide-react";
import { ApiError, command, friendly, usePublic } from "../lib/api";
import { ensureAccount, requireLogin, useUser } from "../lib/auth";
import type { Place, Point } from "../lib/maps";
import { fullPhone, useContact } from "../lib/profile";
import { Link, navigate } from "../lib/router";
import { clock, enc, km, minutes, money, newKey, PARCELS, SIZES, VEHICLES, type Delivery, type VehicleType } from "../lib/send";
import { useSeo } from "../lib/seo";
import { LiveMap, type Pin } from "../components/LiveMap";
import { Busy, Button, Chips, Field, inputClass, Notice } from "../components/forms";

const PlacePicker = lazy(() => import("../components/PlacePicker"));

type Stop = { address: string; coords: Point };
type Quote = { id: string; fareMinor: number; tripSeconds: number; pickupSeconds: number | null; arrivalAt: number | null; distanceMeters: number; expiresAt: number; reasons: string[] };
const icons = { motorbike: Bike, kekeh: Bike, taxi: Car, suv: Truck };

const getQuote = async (from: Stop, to: Stop, vehicleType: VehicleType, parcelSize: string) =>
  (await command<{ quote: Quote }>("/v1/rides/quote", { pickupCoords: from.coords, destinationCoords: to.coords, vehicleType, requestType: "delivery", parcelSize })).quote;

function StopField({ name, stop, tone, onPick, onAddress }: { name: string; stop: Stop | null; tone: string; onPick: () => void; onAddress: (v: string) => void }) {
  if (!stop)
    return (
      <button type="button" onClick={onPick} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3.5 text-left ring-1 ring-line hover:ring-ink">
        <MapPin className={`h-5 w-5 shrink-0 ${tone}`} />
        <span className="font-semibold">Choose {name}</span>
      </button>
    );
  return (
    <div className="flex items-end gap-2">
      <label className="min-w-0 flex-1 space-y-1">
        <span className="flex items-center gap-1.5 text-sm font-semibold">
          <MapPin className={`h-4 w-4 ${tone}`} /> {name === "pickup" ? "Pickup" : "Drop-off"}
        </span>
        <input value={stop.address} maxLength={300} placeholder="Street and landmark" onChange={(e) => onAddress(e.target.value)} className={inputClass} />
      </label>
      <Button tone="secondary" onClick={onPick} aria-label={`Change ${name}`}>
        Change
      </Button>
    </div>
  );
}

export function HomePage() {
  useSeo({ path: "/" });
  const user = useUser();
  const real = !!user && !user.isAnonymous;
  const contact = useContact(real).data?.details;
  const [from, setFrom] = useState<Stop | null>(null);
  const [to, setTo] = useState<Stop | null>(null);
  const [picking, setPicking] = useState<"pickup" | "drop-off" | null>(null);
  const [size, setSize] = useState("small");
  const [vehicle, setVehicle] = useState<VehicleType>("motorbike");
  const [quotes, setQuotes] = useState<Partial<Record<VehicleType, Quote>> | null>(null);
  const [round, setRound] = useState(0);
  const [form, setForm] = useState({ parcelType: "other", senderName: "", senderPhone: "", recipientName: "", recipientPhone: "", notes: "", payer: "sender" as "sender" | "recipient" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const quotedFor = useRef("");
  const request = useRef({ body: "", key: "" });
  const patch = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));
  const quote = quotes?.[vehicle];

  // The saved profile fills in the sender, without replacing what was typed.
  useEffect(() => {
    if (contact) setForm((f) => ({ ...f, senderName: f.senderName || contact.name || "", senderPhone: f.senderPhone || contact.phone || "" }));
  }, [contact]);

  // Prices for every vehicle, again whenever the trip changes or they run out.
  useEffect(() => {
    if (!from || !to) return;
    let live = true;
    setQuotes(null);
    setQuoteError(null);
    void (async () => {
      try {
        quotedFor.current = (await ensureAccount()).uid;
        const one = async (vehicleType: VehicleType) => [vehicleType, await getQuote(from, to, vehicleType, size)] as const;
        // The first call works out the route; the others reuse it.
        const first = await one(VEHICLES[0].value);
        const rest = await Promise.all(VEHICLES.slice(1).map((v) => one(v.value)));
        if (live) setQuotes(Object.fromEntries([first, ...rest]));
      } catch (e) {
        if (live) setQuoteError(friendly(e));
      }
    })();
    return () => {
      live = false;
    };
  }, [from?.coords, to?.coords, size, round]);
  const expires = quote?.expiresAt;
  useEffect(() => {
    if (!expires) return;
    const t = setTimeout(() => setRound((n) => n + 1), Math.max(5000, expires - Date.now() - 10000));
    return () => clearTimeout(t);
  }, [expires]);

  const send = async () => {
    if (!from || !to || !quote) return;
    const senderPhone = fullPhone(form.senderPhone);
    const recipientPhone = fullPhone(form.recipientPhone);
    if (!from.address.trim() || !to.address.trim()) return setError("Describe both places: a street or landmark the rider can find.");
    if (!form.senderName.trim() || !senderPhone) return setError("Add the sender's name and a phone number, for example 0770 400 338.");
    if (!form.recipientName.trim() || !recipientPhone) return setError("Add the recipient's name and a phone number, for example 0770 400 338.");
    setError(null);
    if (!(await requireLogin("Sign in to request a rider. You'll follow the parcel from your account."))) return;
    setBusy(true);
    let quoteId = quote.id;
    try {
      // A quote belongs to one account. Signing in may have changed it, so ask
      // again, and stop only if the price they accepted went up.
      const { uid } = await ensureAccount();
      if (uid !== quotedFor.current) {
        const fresh = await getQuote(from, to, vehicle, size);
        quotedFor.current = uid;
        setQuotes((q) => ({ ...q, [vehicle]: fresh }));
        if (fresh.fareMinor > quote.fareMinor) {
          setBusy(false);
          return setError("The price changed while you signed in. Check it and press the button again.");
        }
        quoteId = fresh.id;
      }
    } catch (e) {
      setBusy(false);
      return setError(friendly(e));
    }
    const body = {
      ...form, senderPhone, recipientPhone, quoteId, concurrent: true, requestType: "delivery", vehicleType: vehicle, parcelSize: size,
      pickupCoords: from.coords, pickupAddress: from.address.trim(), destinationCoords: to.coords, destinationAddress: to.address.trim(),
    };
    // Pressing again after a lost connection must not send two riders.
    const text = JSON.stringify(body);
    if (request.current.body !== text) request.current = { body: text, key: newKey() };
    try {
      const { ride } = await command<{ ride: Delivery }>("/v1/rides", body, request.current.key);
      navigate(`/deliveries/${enc(ride.id)}`);
    } catch (e) {
      const code = (e as ApiError).code;
      if (code === "INVALID_QUOTE" || code === "QUOTE_EXPIRED") {
        setRound((n) => n + 1);
        setError("The price was refreshed. Check it and press the button again.");
      } else setError(friendly(e));
      setBusy(false);
    }
  };

  const pins = useMemo<Pin[]>(() => [...(from ? [{ id: "from", at: from.coords, kind: "pickup" as const, label: "Pickup" }] : []), ...(to ? [{ id: "to", at: to.coords, kind: "dropoff" as const, label: "Drop-off" }] : [])], [from?.coords, to?.coords]);

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,27rem)_1fr] lg:items-start">
        <div className="space-y-4">
          <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
            <h1 className="text-2xl font-extrabold tracking-tight">Send a parcel</h1>
            <StopField name="pickup" stop={from} tone="text-aura-dark" onPick={() => setPicking("pickup")} onAddress={(address) => setFrom((s) => s && { ...s, address })} />
            <StopField name="drop-off" stop={to} tone="text-deal" onPick={() => setPicking("drop-off")} onAddress={(address) => setTo((s) => s && { ...s, address })} />
            <div>
              <p className="mb-1.5 text-sm font-semibold">Parcel size</p>
              <Chips label="Parcel size" value={size} options={SIZES} onChange={setSize} />
            </div>
          </section>

          {from && to && (
            <section className="fx-rise space-y-2 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
              <h2 className="text-lg font-extrabold">Choose a vehicle</h2>
              {quote && <p className="text-sm text-muted">{km(quote.distanceMeters)} trip. The price you accept is the price you pay.</p>}
              <Notice error={quoteError} retry={() => setRound((n) => n + 1)} />
              {!quotes && !quoteError && <Busy text="Getting prices…" />}
              {quotes && (
                <div role="radiogroup" aria-label="Vehicle" className="space-y-2">
                  {VEHICLES.map((v) => {
                    const q = quotes[v.value]!;
                    const Icon = icons[v.value];
                    const on = v.value === vehicle;
                    return (
                      <button key={v.value} type="button" role="radio" aria-checked={on} onClick={() => setVehicle(v.value)} className={`flex w-full items-center gap-3 rounded-xl p-3 text-left ring-1 transition ${on ? "bg-flash/8 ring-2 ring-flash" : "ring-line hover:ring-ink"}`}>
                        <Icon className={`h-7 w-7 shrink-0 ${on ? "text-flash" : "text-muted"}`} strokeWidth={1.7} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold">{v.label}</span>
                          <span className="block text-xs text-muted">{q.pickupSeconds == null ? "No free rider nearby right now" : `Rider about ${minutes(q.pickupSeconds)} away`}</span>
                          <span className="block text-xs text-muted">{v.fits}</span>
                        </span>
                        <strong className="text-lg">{money(q.fareMinor)}</strong>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {quote && (
            <form
              className="fx-rise space-y-4 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <h2 className="text-lg font-extrabold">Who and what</h2>
              <div>
                <p className="mb-1.5 text-sm font-semibold">What are you sending?</p>
                <Chips label="What are you sending?" value={form.parcelType} options={PARCELS.map((p) => [p.value, p.label])} onChange={(parcelType) => patch({ parcelType })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Sender's name">
                  <input autoComplete="name" maxLength={100} value={form.senderName} onChange={(e) => patch({ senderName: e.target.value })} className={inputClass} />
                </Field>
                <Field label="Sender's phone">
                  <input type="tel" autoComplete="tel" maxLength={25} placeholder="0770 400 338" value={form.senderPhone} onChange={(e) => patch({ senderPhone: e.target.value })} className={inputClass} />
                </Field>
                <Field label="Recipient's name">
                  <input maxLength={100} value={form.recipientName} onChange={(e) => patch({ recipientName: e.target.value })} className={inputClass} />
                </Field>
                <Field label="Recipient's phone">
                  <input type="tel" maxLength={25} placeholder="0880 123 456" value={form.recipientPhone} onChange={(e) => patch({ recipientPhone: e.target.value })} className={inputClass} />
                </Field>
              </div>
              <Field label="Note for the rider (optional)">
                <input maxLength={300} placeholder="Fragile, blue gate, call on arrival" value={form.notes} onChange={(e) => patch({ notes: e.target.value })} className={inputClass} />
              </Field>
              <div>
                <p className="mb-1.5 text-sm font-semibold">Who pays the rider?</p>
                <Chips label="Who pays the rider?" value={form.payer} options={[["sender", "Sender, at pickup"], ["recipient", "Recipient, at drop-off"]]} onChange={(payer) => patch({ payer })} />
              </div>
              <Notice error={error} />
              <Button type="submit" disabled={busy} className="w-full bg-flash py-3.5 text-base hover:bg-flash-dark">
                {busy ? "Requesting…" : `Accept ${money(quote.fareMinor)} and find a rider`}
              </Button>
              {quote.arrivalAt && <p className="text-center text-sm text-muted">Delivered by about {clock(quote.arrivalAt)}. Pay the rider directly.</p>}
            </form>
          )}
        </div>
        <LiveMap label="Pickup and drop-off map" pins={pins} line={from && to ? [from.coords, to.coords] : undefined} className="order-first h-52 rounded-2xl ring-1 ring-line lg:sticky lg:top-20 lg:order-none lg:h-[calc(100dvh-6.5rem)]" />
      </div>
      <Companies />
      {picking && (
        <Suspense fallback={null}>
          <PlacePicker
            title={picking === "pickup" ? "Where is the parcel?" : "Where is it going?"}
            initial={(picking === "pickup" ? from : to)?.coords ?? null}
            onClose={() => setPicking(null)}
            onChoose={(p: Place) => {
              (picking === "pickup" ? setFrom : setTo)({ address: p.address, coords: p.coords });
              setPicking(null);
            }}
          />
        </Suspense>
      )}
    </>
  );
}

function Companies() {
  const { data } = usePublic<{ companies: { id: string; name: string; area: string; description: string }[] }>("/v1/delivery-companies");
  return (
    <section className="mt-8 flex flex-col gap-5 rounded-2xl bg-aura-deep p-5 text-white sm:p-7 md:flex-row md:items-center md:justify-between">
      <div className="max-w-2xl">
        <h2 className="text-xl font-extrabold">Run a delivery company?</h2>
        <p className="mt-1 text-white/80">Register your vehicles, invite your riders and watch your whole fleet on one map. Jobs near your riders reach them automatically.</p>
        {!!data?.companies.length && <p className="mt-3 text-sm text-white/80">Delivering now: {data.companies.slice(0, 12).map((c) => c.name).join(", ")}</p>}
      </div>
      <Link href="/company" className="shrink-0 rounded-full bg-gold px-5 py-3 text-center text-sm font-extrabold text-ink">
        Register your company
      </Link>
    </section>
  );
}
