import { useEffect, useState } from "react";
import { Copy, LoaderCircle, MessageCircle, RotateCcw, Star } from "lucide-react";
import { command, friendly, useRemote } from "../lib/api";
import { requireLogin, useUser } from "../lib/auth";
import { claimDeliveries } from "../lib/people";
import { useNearby } from "../lib/nearby";
import { ios, standalone } from "../lib/pwa";
import { Link, navigate } from "../lib/router";
import { act, clock, COLLECTED, day, enc, ENDED, minutes, money, otherStops, PARCELS, SEARCHING, sendAgain, statusText, statusTone, vehicleLabel, whatsapp, type Delivery } from "../lib/send";
import { useSeo } from "../lib/seo";
import { sendPath } from "../lib/start";
import { LiveMap, type Pin } from "../components/LiveMap";
import { Busy, Button, inputClass, Notice, Status } from "../components/forms";
import { DeliveryHelp } from "../components/Reports";
import { PushNudge } from "../components/PushCard";
import { confirmDialog, toast } from "../components/Toast";
import { Empty, Face, LiveNote, Progress, Reach, Section, SignInGate, Stops, useNow } from "../components/ui";

export function DeliveriesPage() {
  useSeo({ title: "Your deliveries", noindex: true });
  return (
    <SignInGate guests reason="See the parcels you have sent and where they are.">
      <List />
    </SignInGate>
  );
}

function List() {
  const { data, error, reload } = useRemote<{ deliveries: Delivery[] }>("/v1/deliveries", 10000);
  if (!data) return error ? <Notice error={error} retry={reload} /> : <Busy />;
  if (!data.deliveries.length)
    return (
      <Empty title="No deliveries yet">
        <Link href={sendPath} className="mt-3 inline-block rounded-full bg-flash px-5 py-2.5 font-bold text-white">
          Send a parcel
        </Link>
      </Empty>
    );
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="text-2xl font-extrabold">Your deliveries</h1>
      {data.deliveries.map((d) => (
        <Link key={d.id} href={`/deliveries/${enc(d.id)}`} className="block rounded-2xl bg-white p-4 ring-1 ring-line hover:ring-ink">
          <div className="mb-3 flex items-center justify-between gap-3">
            <Status status={statusTone(d)}>{statusText(d)}</Status>
            <strong>{money(d.agreedPriceMinor ?? d.quotedFareMinor)}</strong>
          </div>
          <Stops from={d.pickupAddress} to={`${d.recipientName ? `${d.recipientName}, ` : ""}${d.destinationAddress}`} />
          <p className="mt-3 text-xs text-muted">
            {day(d.createdAt)}
            {d.companyName ? ` · ${d.companyName}` : ""}
          </p>
        </Link>
      ))}
    </div>
  );
}

/** With `home` it sits inside a company's own site: guests may see it, and nothing leaves that page. */
type Frame = { home?: string; onStatus?: (status: string) => void };
export function DeliveryPage({ id, ...frame }: { id: string } & Frame) {
  useSeo({ title: "Your delivery", noindex: true });
  return (
    <SignInGate reason="Sign in with the account that sent this parcel." guests>
      <Detail id={id} {...frame} />
    </SignInGate>
  );
}

function Detail({ id, home, onStatus }: { id: string } & Frame) {
  const { data, error, reload } = useRemote<{ ride: Delivery }>(`/v1/rides/${enc(id)}`, 3000);
  const d = data?.ride;
  const live = !!d && !ENDED.includes(d.status);
  const pin = useRemote<{ code: string | null }>(live ? `/v1/rides/${enc(id)}/pin` : null).data?.code;
  const dropCode = useRemote<{ code: string | null }>(live && d?.concurrent ? `/v1/rides/${enc(id)}/delivery-code` : null).data?.code;
  // Every delivery notification opens this page; a rider's job is on /ride.
  const uid = useUser()?.uid;
  const mine = !d || ![d.driverId, d.notifiedDriverId].includes(uid);
  useEffect(() => {
    if (uid && !mine && !home) navigate("/ride", { replace: true });
  }, [uid, mine, home]);
  const status = d?.status;
  useEffect(() => void (status && onStatus?.(status)), [status, onStatus]);
  const [busy, setBusy] = useState(false);
  const now = useNow(1000);
  const nearby = useNearby(mine && d && !d.onlyCompanyId && SEARCHING.includes(d.status) ? { rideId: id } : null, 8000);
  if (!d) return error ? <Notice error={error} retry={reload} /> : <Busy />;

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
  const collected = COLLECTED.includes(d.status);
  const byCompany = !!d.companyId;
  const share = () => {
    // Opened during the tap: phones block a tab opened after a network wait.
    // The installed iPhone app would show that tab as an empty sheet, and it
    // opens WhatsApp from a plain link anyway.
    const tab = ios() && standalone() ? null : window.open("", "_blank");
    return run(async () => {
      const { token } = await command<{ token: string }>(`/v1/rides/${enc(id)}/share`, {}).catch((e) => {
        tab?.close();
        throw e;
      });
      const text = `Hello${d.recipientName ? ` ${d.recipientName}` : ""}, a parcel from ${d.riderName} is coming to you. Follow it here: ${location.origin}/track/${token}${byCompany && dropCode ? `\nGive the rider code ${dropCode} when you have the parcel in your hands.` : ""}`;
      const link = whatsapp(d.recipientPhone, text);
      if (tab) {
        tab.opener = null;
        tab.location.href = link;
      } else location.href = link;
    });
  };
  const pins: Pin[] = [
    { id: "from", at: d.pickupCoords, kind: "pickup", label: "Pickup" },
    { id: "to", at: d.destinationCoords, kind: "dropoff", label: "Drop-off" },
    ...nearby,
    ...(d.driverLocation ? [{ id: "rider", at: d.driverLocation, kind: "rider" as const, label: d.driverProfile?.name.split(" ")[0] }] : []),
  ];
  const v = d.vehicle ?? d.driverProfile?.vehicleDetails;
  const vehicleText = [v?.color, v?.make, v?.model].filter(Boolean).join(" ") || vehicleLabel(d.vehicleType);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,27rem)_1fr] lg:items-start">
      <div className="space-y-4">
        <section className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5" aria-live="polite">
          <h1 className="flex items-center gap-2 text-2xl font-extrabold">
            {SEARCHING.includes(d.status) && <LoaderCircle className="h-6 w-6 animate-spin text-flash" />}
            {statusText(d)}
          </h1>
          {SEARCHING.includes(d.status) && <p className="mt-1 text-sm text-muted">{!d.onlyCompanyId ? "We ask the best rider near the pickup first, then the next." : d.dispatch === "manual" ? "The delivery company is choosing a rider for you." : "We are asking the delivery company's nearest rider."} {home ? "Keep this page open to follow it." : "You can close this page."}</p>}
          {d.eta && !collected ? <p className="mt-1">{d.eta.pickupSeconds ? `At the pickup in about ${minutes(d.eta.pickupSeconds)}, delivered` : "Delivered"} by about {clock(d.eta.arrivalAt)}.</p> : null}
          {d.eta && d.status === "in_progress" && <p className="mt-1">Arriving at about {clock(d.eta.arrivalAt)}.</p>}
          {!!d.eta?.stopsBefore && <p className="mt-1">Your rider has {otherStops(d.eta.stopsBefore)} before this drop-off.</p>}
          <Progress d={d} />
          {!d.unconfirmed && live && d.driverId && <LiveNote live={!!d.driverLocation} seconds={d.driverLocation?.receivedAt && d.serverNow ? Math.max(0, Math.round((d.serverNow - d.driverLocation.receivedAt) / 1000)) : null} />}
          {d.closedReason && <p className="mt-1 text-sm">{d.companyName}: {d.closedReason}</p>}
          {d.cancelledBy === "unconfirmed" && <p className="mt-1 text-sm">You did not sign up in time, so we let the rider go. Send it again when you are ready.</p>}
          {d.status === "expired" && <p className="mt-1 text-sm text-muted">Nobody was free this time. Try again in a few minutes, or with another vehicle.</p>}
          {d.status === "search_decision" && (
            <div className="mt-3 space-y-3">
              <p className="text-sm">
                No rider was free. Keep looking{d.onlyCompanyId ? "" : " for ten more minutes"}?{" "}
                {d.decisionExpiresAt && <span className="text-muted">This request ends in {Math.max(0, Math.round((d.decisionExpiresAt - now) / 1000))} s.</span>}
              </p>
              <div className="flex gap-2">
                <Button disabled={busy} onClick={() => run(() => act(d, "keep_searching"))}>Keep looking</Button>
                <Button tone="danger" disabled={busy} onClick={() => run(() => act(d, "cancel"))}>Stop</Button>
              </div>
            </div>
          )}
        </section>

        {d.unconfirmed && live && <SignUp d={d} reload={reload} />}
        {live && !home && !d.unconfirmed && <PushNudge />}

        {d.driverProfile && live && (
          <Section title="Your rider">
            <div className="flex items-center gap-3">
              <Face src={d.driverProfile.photoUrl} name={d.driverProfile.name} className="h-14 w-14" />
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {d.driverProfile.name}
                  {!!d.driverProfile.ratingCount && (
                    <span className="ml-2 inline-flex items-center gap-0.5 text-sm font-semibold text-muted">
                      <Star className="h-3.5 w-3.5 fill-gold text-gold" /> {d.driverProfile.rating}
                    </span>
                  )}
                </p>
                <p className="text-sm text-muted">{d.companyName || "Independent Aura driver"}</p>
                <p className="mt-1 text-sm">
                  {vehicleText}
                  {v?.plate && <strong className="ml-2 rounded bg-gray-100 px-2 py-0.5">{v.plate}</strong>}
                </p>
              </div>
              <Reach name={d.driverProfile.name} phone={d.driverProfile.phone} />
            </div>
            {d.vehicle?.photoUrl && <img src={d.vehicle.photoUrl} alt="The rider's vehicle" className="mt-3 h-36 w-full rounded-xl object-cover ring-1 ring-line" />}
          </Section>
        )}

        {live && d.driverId && (collected ? byCompany && dropCode : pin) && (
          <section className="rounded-2xl bg-ink p-4 text-white sm:p-5">
            <p className="text-sm text-white/75">{collected ? "Delivery code" : "Pickup PIN"}</p>
            <p className="text-4xl font-extrabold tracking-[0.25em]">{collected ? dropCode : pin}</p>
            <p className="mt-1 text-sm text-white/85">{collected ? `${d.recipientName || "Whoever receives it"} gives this to the rider once the parcel is in their hands.` : "Give this to the rider when you hand over the parcel, after checking the plate."}</p>
          </section>
        )}

        {live && d.driverId && d.concurrent && (
          <Button tone="secondary" className="w-full" disabled={busy} onClick={share}>
            <MessageCircle className="h-4 w-4" /> {d.recipientName ? `Send tracking to ${d.recipientName}` : "Share tracking"}
          </Button>
        )}

        {d.status === "completed" && <Rate id={d.id} name={d.driverName || "the rider"} />}

        <Section title="Details">
          <Stops from={d.pickupAddress} to={d.destinationAddress} />
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            {[
              ["Price", money(d.agreedPriceMinor ?? d.quotedFareMinor)],
              ["Paid by", d.payer === "recipient" ? "Recipient, at drop-off" : "Sender, at pickup"],
              ["Parcel", `${PARCELS.find((p) => p.value === d.parcelType)?.label ?? "Parcel"}, ${d.parcelSize}`],
              ["Recipient", d.recipientName || d.recipientPhone || "Not given"],
            ].map(([k, val]) => (
              <div key={k}>
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="font-semibold">{val}</dd>
              </div>
            ))}
          </dl>
          {d.notes && <p className="mt-3 text-sm">Note: {d.notes}</p>}
          <button type="button" onClick={() => void navigator.clipboard?.writeText(d.id).then(() => toast("Reference copied"))} className="mt-4 flex items-center gap-1.5 text-xs text-muted">
            <Copy className="h-3 w-3" /> {d.id}
          </button>
        </Section>

        {mine && <DeliveryHelp d={d} />}

        {live && !collected && d.status !== "search_decision" && (
          <Button tone="danger" className="w-full" disabled={busy} onClick={async () => (await confirmDialog("Cancel this delivery?", d.driverId ? "A rider is already on the way to you." : "We'll stop looking for a rider.", "Cancel delivery")) && run(() => act(d, "cancel"))}>
            Cancel delivery
          </Button>
        )}
        {!live && (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              tone="secondary"
              onClick={() => {
                sendAgain.from = d;
                navigate(home ?? sendPath);
              }}
            >
              <RotateCcw className="h-4 w-4" /> Send this again
            </Button>
            <Link href={home ?? sendPath} className="block rounded-full bg-flash px-5 py-3 text-center font-bold text-white">
              New delivery
            </Link>
          </div>
        )}
      </div>
      <LiveMap label="Delivery map" pins={pins} road={{ trip: d.route?.polyline?.encodedPolyline, leg: d.eta?.path, at: d.driverLocation }} className="order-first -mx-3 -mt-4 h-[45dvh] min-h-72 sm:-mx-4 lg:sticky lg:top-20 lg:order-none lg:m-0 lg:h-[calc(100dvh-6.5rem)] lg:rounded-2xl lg:ring-1 lg:ring-line" />
    </div>
  );
}

function Rate({ id, name }: { id: string; name: string }) {
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState(false);
  const save = async () => {
    try {
      await command(`/v1/rides/${enc(id)}/rating`, { stars, comment });
      setDone(true);
    } catch (e) {
      toast(friendly(e));
    }
  };
  if (done) return <Section title="Thank you">Your rating helps us choose the best rider next time.</Section>;
  return (
    <Section title={`How was ${name}?`}>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n} star${n > 1 ? "s" : ""}`} aria-pressed={n <= stars} onClick={() => setStars(n)} className="p-1">
            <Star className={`h-8 w-8 ${n <= stars ? "fill-gold text-gold" : "text-gray-300"}`} />
          </button>
        ))}
      </div>
      {stars > 0 && (
        <div className="mt-3 flex gap-2">
          <input aria-label="Comment (optional)" placeholder="Anything to add? (optional)" maxLength={600} value={comment} onChange={(e) => setComment(e.target.value)} className={inputClass} />
          <Button onClick={() => void save()}>Send</Button>
        </div>
      )}
    </Section>
  );
}

/** A guest's order. The rider sets off once the sender has an account. */
function SignUp({ d, reload }: { d: Delivery; reload: () => void }) {
  const user = useUser();
  const real = !!user && !user.isAnonymous;
  const found = d.status === "accepted";
  const ask = async () => (await requireLogin(found ? "Your rider is ready. Sign up and they set off right away." : "Sign up now and your rider can set off the moment we find one.")) && reload();
  // Ask by itself once, the moment a rider is found.
  useEffect(() => void (found && !real && ask()), [found]);
  // Signed up already, but the order was not moved over (a lost connection).
  useEffect(() => void (real && claimDeliveries().then(reload, () => {})), [real, found]);
  const left = Math.max(0, Math.ceil(((d.confirmBy ?? 0) - (d.serverNow ?? 0)) / 1000));
  return (
    <section aria-live="polite" className={`space-y-3 rounded-2xl p-4 sm:p-5 ${found ? "bg-white ring-2 ring-flash" : "bg-flash/5"}`}>
      <div>
        <h2 className="text-lg font-extrabold">{real ? "Confirming your order…" : found ? "Sign up to confirm your rider" : "Save time while we look"}</h2>
        {!real && <p className="text-sm text-muted">{found ? `${d.driverName?.split(" ")[0] || "Your rider"} sets off as soon as you do. We hold them for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}.` : "Sign up now, and your rider can set off the moment we find one."}</p>}
      </div>
      {!real && (
        <Button className="w-full" tone={found ? undefined : "secondary"} onClick={() => void ask()}>
          Sign up
        </Button>
      )}
    </section>
  );
}
