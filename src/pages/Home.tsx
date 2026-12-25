import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpDown, Bike, Car, ChevronRight, FileText, MapPin, Package, Shirt, Smartphone, Truck, Utensils } from "lucide-react";
import { ApiError, command, friendly, useRemote } from "../lib/api";
import { ensureAccount, useUser } from "../lib/auth";
import type { Place, Point } from "../lib/maps";
import { useNearby } from "../lib/nearby";
import { rememberSender, savedSender, usePastRecipients } from "../lib/people";
import { fullPhone, useContact } from "../lib/profile";
import { Link, navigate } from "../lib/router";
import { clock, enc, ENDED, km, minutes, money, newKey, PARCELS, sendAgain, SIZES, statusText, VEHICLES, type Delivery, type VehicleType } from "../lib/send";
import { customerGuide } from "../lib/guide";
import { useSeo } from "../lib/seo";
import { Guide } from "../components/Guide";
import { LiveMap, type Pin } from "../components/LiveMap";
import { Busy, Button, Chips, Field, inputClass, Notice } from "../components/forms";

const PlacePicker = lazy(() => import("../components/PlacePicker"));

type Stop = { address: string; coords: Point };
type Quote = { route?: Delivery["route"]; id: string; fareMinor: number; tripSeconds: number; pickupSeconds: number | null; arrivalAt: number | null; distanceMeters: number; expiresAt: number; reasons: string[] };
const icons = { motorbike: Bike, kekeh: Bike, taxi: Car, suv: Truck };

const kinds = { document: FileText, food: Utensils, clothing: Shirt, electronics: Smartphone, other: Package } as Record<string, typeof Bike>;

const getQuote = async (from: Stop, to: Stop, vehicleType: VehicleType, parcelSize: string) =>
  (await command<{ quote: Quote }>("/v1/rides/quote", { pickupCoords: from.coords, destinationCoords: to.coords, vehicleType, requestType: "delivery", parcelSize })).quote;

function StopField({ name, prompt, stop, tone, onPick, onAddress }: { name: string; prompt: string; stop: Stop | null; tone: string; onPick: () => void; onAddress: (v: string) => void }) {
  if (!stop)
    return (
      <button type="button" onClick={onPick} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3.5 text-left ring-1 ring-line hover:ring-ink">
        <MapPin className={`h-5 w-5 shrink-0 ${tone}`} />
        <span className="font-semibold">{prompt}</span>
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

export type Booking = { id: string; name: string; vehicleTypes: VehicleType[]; ref: string; home: string };

/** The customer's order form. With `booking` it sits on a company's own booking
 * page: guests can order, and only that company's riders get the job. With `company`, a dispatcher uses it to enter a
 * phone or walk-in order for their own riders. */
export function HomePage({ company, booking, onPlaced }: { company?: { id: string; name: string }; booking?: Booking; onPlaced?: (rideId: string) => void }) {
  useSeo(company ? { title: "New order", noindex: true } : booking ? { title: `Book a delivery with ${booking.name}`, noindex: true } : { path: "/" });
  // One company's order, so Aura's other riders don't matter.
  const own = !!company || !!booking;
  const [vehicles] = useState(() => {
    const some = VEHICLES.filter((v) => booking?.vehicleTypes.includes(v.value));
    return some.length ? some : VEHICLES;
  });
  const user = useUser();
  const real = !!user && !user.isAnonymous;
  // The dispatcher is not the sender, so their own details stay out of the form.
  const contact = useContact(real && !company).data?.details;
  const people = usePastRecipients(!!user, company?.id);
  const [device] = useState(() => (company ? null : savedSender()));
  // "Send again" fills in a past delivery; the person checks it before accepting a price.
  const [past] = useState(() => sendAgain.from);
  useEffect(() => void (sendAgain.from = null), []);
  const [from, setFrom] = useState<Stop | null>(past && { address: past.pickupAddress, coords: past.pickupCoords });
  const [to, setTo] = useState<Stop | null>(past && { address: past.destinationAddress, coords: past.destinationCoords });
  const [picking, setPicking] = useState<"pickup" | "drop-off" | null>(null);
  const [size, setSize] = useState(past?.parcelSize || "small");
  const [vehicle, setVehicle] = useState<VehicleType>(vehicles.find((v) => v.value === past?.vehicleType)?.value ?? vehicles[0].value);
  const [quotes, setQuotes] = useState<Partial<Record<VehicleType, Quote>> | null>(null);
  const [round, setRound] = useState(0);
  const [form, setForm] = useState({
    parcelType: past?.parcelType ?? "", senderName: past?.riderName ?? "", senderPhone: past?.riderPhone ?? "", recipientName: past?.recipientName ?? "",
    recipientPhone: past?.recipientPhone ?? "", notes: past?.notes ?? "", payer: past?.payer ?? ("sender" as "sender" | "recipient"),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const quotedFor = useRef("");
  const request = useRef({ body: "", key: "" });
  const patch = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));
  const quote = quotes?.[vehicle];
  // A company may charge its own price; empty means Aura's.
  const [price, setPrice] = useState("");
  const priceMinor = company && price.trim() ? Math.round(Number(price.replace(",", ".")) * 100) : null;
  const badPrice = priceMinor !== null && !(priceMinor >= 50 && priceMinor <= 100000);

  // The saved profile fills in the sender, without replacing what was typed.
  useEffect(() => {
    // An account's own details win over what this phone remembers.
    if (company || (real && contact === undefined)) return;
    const name = contact?.name || device?.name || "";
    const phone = contact?.phone || device?.phone || "";
    setForm((f) => ({ ...f, senderName: f.senderName || name, senderPhone: f.senderPhone || phone }));
  }, [contact, real]);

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
        const first = await one(vehicles[0].value);
        const rest = await Promise.all(vehicles.slice(1).map((v) => one(v.value)));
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
    if (!form.parcelType) return setError("Choose what you're sending, at the top.");
    if (!from.address.trim() || !to.address.trim()) return setError("Describe both places: a street or landmark the rider can find.");
    if (!form.senderName.trim() || !senderPhone) return setError("Add the sender's name and a phone number, for example 0770 400 338.");
    if (recipientPhone === null || (!recipientPhone && form.recipientPhone.trim())) return setError("Check the recipient's phone number, for example 0770 400 338, or leave it empty.");
    if (badPrice) return setError("Enter a price between US$0.50 and US$1,000.");
    setError(null);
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
      ...(priceMinor === null ? {} : { priceMinor }),
      ...(booking?.ref ? { externalRef: booking.ref } : {}),
    };
    // Pressing again after a lost connection must not send two riders.
    const text = JSON.stringify(body);
    if (request.current.body !== text) request.current = { body: text, key: newKey() };
    try {
      const { ride } = await command<{ ride: Delivery }>(company ? `/v1/delivery-companies/${enc(company.id)}/orders` : booking ? `/v1/delivery-companies/${enc(booking.id)}/book` : "/v1/rides", body, request.current.key);
      if (!company) void rememberSender({ name: form.senderName.trim(), phone: senderPhone }, real).catch(() => {});
      if (onPlaced) onPlaced(ride.id);
      else navigate(`/deliveries/${enc(ride.id)}`);
    } catch (e) {
      const code = (e as ApiError).code;
      if (code === "INVALID_QUOTE" || code === "QUOTE_EXPIRED") {
        setRound((n) => n + 1);
        setError("The price was refreshed. Check it and press the button again.");
      } else setError(friendly(e));
      setBusy(false);
    }
  };

  const food = form.parcelType === "food";
  const riders = useNearby(!own && from ? { pickupCoords: from.coords, vehicleType: vehicle, requestType: "delivery" } : null, 15000);
  const pins = useMemo<Pin[]>(() => [...riders, ...(from ? [{ id: "from", at: from.coords, kind: "pickup" as const, label: "Pickup" }] : []), ...(to ? [{ id: "to", at: to.coords, kind: "dropoff" as const, label: "Drop-off" }] : [])], [from?.coords, to?.coords, riders]);

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,27rem)_1fr] lg:items-start">
        <div className="space-y-4">
          {!company && <Moving signedIn={!!user} booking={booking} />}
          <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
            {company && (
              <p className="text-sm">
                <Link href={`/company/${enc(company.id)}/jobs`} className="font-semibold text-flash-dark underline">{company.name}</Link>, new order for your own riders
              </p>
            )}
            <h1 className="text-2xl font-extrabold tracking-tight">{company ? "What is being sent?" : "What are you sending?"}</h1>
            <div role="radiogroup" aria-label="What are you sending?" className="grid grid-cols-5 gap-1.5">
              {PARCELS.map((p) => {
                const Icon = kinds[p.value];
                const on = form.parcelType === p.value;
                return (
                  <button key={p.value} type="button" role="radio" aria-checked={on} aria-label={p.label} onClick={() => patch({ parcelType: p.value })} className={`flex min-w-0 flex-col items-center gap-1.5 rounded-xl py-3 text-[10px] font-semibold transition min-[400px]:text-[11px] ${on ? "bg-flash/8 text-flash-dark ring-2 ring-flash" : "bg-page hover:ring-1 hover:ring-ink"}`}>
                    <Icon className="h-6 w-6" strokeWidth={1.8} />
                    {p.value === "other" ? "Other" : p.label}
                  </button>
                );
              })}
            </div>
            <StopField name="pickup" prompt={food ? "Choose the restaurant or kitchen" : "Choose pickup"} stop={from} tone="text-ok" onPick={() => setPicking("pickup")} onAddress={(address) => setFrom((s) => s && { ...s, address })} />
            {from && to && (
              <button type="button" onClick={() => (setFrom(to), setTo(from))} className="mx-auto flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold text-flash-dark hover:bg-flash/8">
                <ArrowUpDown className="h-4 w-4" /> Swap
              </button>
            )}
            <StopField name="drop-off" prompt="Choose drop-off" stop={to} tone="text-deal" onPick={() => setPicking("drop-off")} onAddress={(address) => setTo((s) => s && { ...s, address })} />
            <div>
              <p className="mb-1.5 text-sm font-semibold">Size</p>
              <Chips label="Size" value={size} options={SIZES} onChange={setSize} />
            </div>
          </section>

          {from && to && (
            <section className="fx-rise space-y-2 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
              <h2 className="text-lg font-extrabold">Choose a vehicle</h2>
              {quote && <p className="text-sm text-muted">{km(quote.distanceMeters)} trip. {company ? "These are Aura's prices. You can set your own below." : "The price you accept is the price you pay."}</p>}
              <Notice error={quoteError} retry={() => setRound((n) => n + 1)} />
              {!quotes && !quoteError && <Busy text="Getting prices…" />}
              {quotes && (
                <div role="radiogroup" aria-label="Vehicle" className="space-y-2">
                  {vehicles.map((v) => {
                    const q = quotes[v.value]!;
                    const Icon = icons[v.value];
                    const on = v.value === vehicle;
                    return (
                      <button key={v.value} type="button" role="radio" aria-checked={on} onClick={() => setVehicle(v.value)} className={`flex w-full items-center gap-3 rounded-xl p-3 text-left ring-1 transition ${on ? "bg-flash/8 ring-2 ring-flash" : "ring-line hover:ring-ink"}`}>
                        <Icon className={`h-7 w-7 shrink-0 ${on ? "text-flash" : "text-muted"}`} strokeWidth={1.7} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold">{v.label}</span>
                          {!own && <span className="block text-xs text-muted">{q.pickupSeconds == null ? "No free rider nearby right now" : `Rider about ${minutes(q.pickupSeconds)} away`}</span>}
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
              <h2 className="text-lg font-extrabold">Who is sending it?</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Sender's name">
                  <input autoComplete="name" maxLength={100} value={form.senderName} onChange={(e) => patch({ senderName: e.target.value })} className={inputClass} />
                </Field>
                <Field label="Sender's phone">
                  <input type="tel" autoComplete="tel" maxLength={25} placeholder="0770 400 338" value={form.senderPhone} onChange={(e) => patch({ senderPhone: e.target.value })} className={inputClass} />
                </Field>
              </div>
              <div className="space-y-3">
                <div>
                  <h3 className="font-bold">Recipient (optional)</h3>
                  <p className="text-sm text-muted">Leave this empty if you would rather arrange the drop-off yourself.</p>
                </div>
                {!!people.length && (
                  <div role="group" aria-label="People you have sent to" className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
                    {people.map((p) => {
                      const on = fullPhone(form.recipientPhone) === p.phone && form.recipientName.trim() === p.name;
                      return (
                        <button key={p.phone} type="button" aria-pressed={on} onClick={() => patch(on ? { recipientName: "", recipientPhone: "" } : { recipientName: p.name, recipientPhone: p.phone })} className={`flex shrink-0 items-center gap-2 rounded-full py-1.5 pr-4 pl-1.5 text-left text-sm ring-1 ${on ? "bg-flash/8 ring-2 ring-flash" : "ring-line hover:ring-ink"}`}>
                          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-flash/10 font-bold text-flash-dark">{p.name[0].toUpperCase()}</span>
                          <span>
                            <span className="block max-w-36 truncate font-semibold">{p.name}</span>
                            <span className="block text-xs text-muted">{p.phone}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Recipient's name">
                  <input maxLength={100} value={form.recipientName} onChange={(e) => patch({ recipientName: e.target.value })} className={inputClass} />
                </Field>
                <Field label="Recipient's phone">
                  <input type="tel" maxLength={25} placeholder="0880 123 456" value={form.recipientPhone} onChange={(e) => patch({ recipientPhone: e.target.value })} className={inputClass} />
                </Field>
                </div>
              </div>
              <Field label="Note for the rider (optional)">
                <input maxLength={300} placeholder={food ? "Order number, name on the order, keep upright" : "Fragile, blue gate, call on arrival"} value={form.notes} onChange={(e) => patch({ notes: e.target.value })} className={inputClass} />
              </Field>
              <div>
                <p className="mb-1.5 text-sm font-semibold">Who pays the rider?</p>
                <Chips label="Who pays the rider?" value={form.payer} options={[["sender", "Sender, at pickup"], ["recipient", "Recipient, at drop-off"]]} onChange={(payer) => patch({ payer })} />
              </div>
              {company && (
                <Field label="Your price in US dollars (optional)" hint={`Leave empty to charge ${money(quote.fareMinor)}, Aura's price.`}>
                  <input inputMode="decimal" maxLength={8} placeholder={(quote.fareMinor / 100).toFixed(2)} value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
                </Field>
              )}
              <Notice error={error} />
              <Button type="submit" disabled={busy} className="w-full bg-flash py-3.5 text-base hover:bg-flash-dark">
                {busy ? "Requesting…" : company ? `Send to our riders for ${money(badPrice ? null : priceMinor ?? quote.fareMinor)}` : booking ? `Order for ${money(quote.fareMinor)}` : `Accept ${money(quote.fareMinor)} and find a rider`}
              </Button>
              {booking && <p className="text-center text-sm text-muted">Pay the rider directly.</p>}
              {quote.arrivalAt && !own && <p className="text-center text-sm text-muted">Delivered by about {clock(quote.arrivalAt)}. Pay the rider directly.</p>}
            </form>
          )}
        </div>
        <LiveMap label="Pickup and drop-off map" pins={pins} road={from && to ? { trip: Object.values(quotes ?? {})[0]?.route?.polyline?.encodedPolyline } : undefined} className={`order-first -mx-3 -mt-4 sm:-mx-4 ${from && to ? "h-[36dvh] min-h-60" : "h-[44dvh] min-h-72"} lg:sticky lg:top-20 lg:order-none lg:m-0 lg:h-[calc(100dvh-6.5rem)] lg:rounded-2xl lg:ring-1 lg:ring-line`} />
      </div>
      {!own && !real && <Guide title="How AuraSend works" content={customerGuide} />}
      {picking && (
        <Suspense fallback={null}>
          <PlacePicker
            title={picking === "pickup" ? (food ? "Where is the food?" : "Where is the parcel?") : "Where is it going?"}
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

/** Deliveries on the way right now, one tap from the live map. */
function Moving({ signedIn, booking }: { signedIn: boolean; booking?: Booking }) {
  const { data } = useRemote<{ deliveries: Delivery[] }>(signedIn ? "/v1/deliveries" : null, 15000);
  const moving = data?.deliveries.filter((d) => !ENDED.includes(d.status) && (!booking || d.onlyCompanyId === booking.id)) ?? [];
  if (!moving.length) return null;
  return (
    <section aria-label="On the way now" className="space-y-2">
      {moving.slice(0, 3).map((d) => (
        <Link key={d.id} href={`${booking?.home ?? "/deliveries"}/${enc(d.id)}`} className="fx-rise flex items-center gap-3 rounded-2xl bg-ink p-4 text-white">
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-ok" />
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{statusText(d)}</span>
            <span className="block truncate text-sm text-white/75">For {d.recipientName || d.destinationAddress}</span>
          </span>
          <span className="flex shrink-0 items-center text-sm font-bold">
            Track live <ChevronRight className="h-4 w-4" />
          </span>
        </Link>
      ))}
      {moving.length > 3 && !booking && (
        <Link href="/deliveries" className="block text-center text-sm font-semibold text-flash-dark">
          See all {moving.length} on the way
        </Link>
      )}
    </section>
  );
}
