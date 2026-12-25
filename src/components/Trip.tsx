import { useEffect, useState } from "react";
import { command, friendly } from "../lib/api";
import { canTake, clock, MAX_PARCELS, minutes, money, vehicleLabel, type FleetRider, type Job, type TripPlan, type TripStop, type Vehicle } from "../lib/send";
import type { Pin } from "./LiveMap";
import { Button, Notice } from "./forms";
import { Dialog, Dropdown } from "./Pickers";

type Parcel = { id: string; customerName?: string; riderName?: string; recipientName?: string; pickupAddress: string; destinationAddress: string };

export const stopPins = (stops: TripStop[]): Pin[] => stops.map((s, i) => ({ id: s.rideId + s.kind, at: s.at, kind: s.kind, n: i + 1, label: s.kind === "pickup" ? "Pickup" : "Drop-off" }));

/** The stops of a trip, in the order to visit them. */
export function TripStops({ stops, parcels = [], fresh, selected, onPick }: { stops: TripStop[]; parcels?: Parcel[]; /** Marks these parcels as new. */ fresh?: string[]; selected?: string; onPick?: (rideId: string) => void }) {
  return (
    <ol className="space-y-1 text-sm">
      {stops.map((s, i) => {
        const p = parcels.find((x) => x.id === s.rideId);
        const pickup = s.kind === "pickup";
        const name = s.name || (pickup ? p?.customerName ?? p?.riderName : p?.recipientName);
        const row = (
          <>
            <span aria-hidden className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${pickup ? "bg-ok" : "bg-deal"}`}>{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold break-words">
                {pickup ? "Collect from" : "Deliver to"} {name || (pickup ? "the sender" : "the recipient")}
                {fresh?.includes(s.rideId) && <span className="ml-2 rounded bg-flash/10 px-1.5 py-0.5 text-xs text-flash-dark">New</span>}
              </span>
              <span className="block break-words text-muted">{s.address ?? (pickup ? p?.pickupAddress : p?.destinationAddress)}</span>
            </span>
            {!!s.arrivalAt && <span className="shrink-0 font-semibold">{clock(s.arrivalAt)}</span>}
          </>
        );
        return (
          <li key={s.rideId + s.kind}>
            {onPick ? (
              <button type="button" aria-pressed={selected === s.rideId} onClick={() => onPick(s.rideId)} className={`flex w-full gap-3 rounded-xl p-2 text-left ${selected === s.rideId ? "bg-flash/10" : "hover:bg-page"}`}>
                {row}
              </button>
            ) : (
              <span className="flex gap-3 py-1">{row}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Puts several waiting orders on one rider, in the best stop order. */
export function TripPlanner({ base, orders, riders, vehicles, onClose, send }: { base: string; orders: Job[]; riders: FleetRider[]; vehicles: Vehicle[]; onClose: () => void; send: (path: string, body: object, done?: string) => Promise<boolean> }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [uid, setUid] = useState("");
  const [plan, setPlan] = useState<TripPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Orders can be cancelled or taken while this is open.
  const chosen = orders.filter((o) => picked.includes(o.id));
  const free = riders.filter(canTake);
  const rider = free.find((r) => r.uid === uid);
  const room = MAX_PARCELS - (rider?.jobs?.length ?? 0);
  const key = rider && chosen.length && chosen.length <= room ? `${uid} ${chosen.map((o) => o.id).join(" ")}` : "";
  useEffect(() => {
    setPlan(null);
    setError(null);
    if (!key) return;
    let live = true;
    const [to, ...rideIds] = key.split(" ");
    const timer = setTimeout(() => {
      command<TripPlan>(`${base}/trip-preview`, { uid: to, rideIds }).then(
        (p) => live && setPlan(p),
        (e) => live && setError(friendly(e)),
      );
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, base]);
  const go = async () => {
    setBusy(true);
    const ok = await send("trips", { uid, orders: chosen.map((o) => ({ id: o.id, expectedVersion: o.version })) }, "The rider is alerted and can accept the whole trip");
    setBusy(false);
    if (ok) onClose();
  };
  const last = plan?.stops.at(-1);
  return (
    <Dialog
      title="Plan a trip"
      wide
      onClose={onClose}
      footer={
        <Button className="w-full" disabled={busy || !plan} onClick={() => void go()}>
          {chosen.length ? `Send ${chosen.length} ${chosen.length === 1 ? "parcel" : "parcels"} to ${rider?.name.split(" ")[0] ?? "a rider"}` : "Choose orders and a rider"}
        </Button>
      }
    >
      <div className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="mb-2 font-bold">Orders</legend>
          {orders.map((o) => {
            const on = picked.includes(o.id);
            return (
              <label key={o.id} className={`flex cursor-pointer gap-3 rounded-xl p-3 text-sm ring-1 ${on ? "bg-flash/5 ring-flash" : "ring-line"} ${!on && chosen.length >= room ? "opacity-50" : ""}`}>
                <input type="checkbox" checked={on} disabled={!on && chosen.length >= room} onChange={() => setPicked(on ? picked.filter((x) => x !== o.id) : [...picked, o.id])} className="mt-1 h-5 w-5 shrink-0 accent-flash" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold break-words">{o.pickupAddress}</span>
                  <span className="block break-words text-muted">to {o.destinationAddress}</span>
                </span>
                <strong className="shrink-0">{money(o.priceMinor)}</strong>
              </label>
            );
          })}
        </fieldset>
        <div>
          <p className="mb-2 font-bold">Rider</p>
          <Dropdown label="Rider" className="w-full" buttonClassName="w-full justify-between" placeholder={free.length ? "Choose a rider" : "No rider is free"} value={rider ? uid : ""} disabled={!free.length} options={free.map((r) => ({ value: r.uid, label: riderLabel(r, vehicles) }))} onChange={setUid} />
          <p className="mt-2 text-sm text-muted">A rider carries up to {MAX_PARCELS} parcels at once.</p>
          {rider && chosen.length > room && <Notice error={`${rider.name} has room for ${room} more. Untick some orders.`} />}
        </div>
        <Notice error={error} />
        {key && !plan && !error && <p className="text-sm text-muted">Working out the best order…</p>}
        {plan && last && (
          <div>
            <p className="mb-2 font-bold">
              Best order, done in about {minutes(last.seconds)}
            </p>
            <TripStops stops={plan.stops} fresh={rider?.jobs?.length ? chosen.map((o) => o.id) : undefined} />
            {plan.approximate && <p className="mt-2 text-sm text-muted">Times are estimates: live traffic is not available right now.</p>}
          </div>
        )}
      </div>
    </Dialog>
  );
}

export const riderLabel = (r: FleetRider, vehicles: Vehicle[]) => {
  const n = r.jobs?.length ?? 0;
  return `${r.name}, ${vehicleLabel(vehicles.find((v) => v.id === r.vehicleId)?.type)}${n ? `, has ${n} ${n === 1 ? "parcel" : "parcels"}` : ""}`;
};
export const tripRoad = (trip: TripPlan | null | undefined, at?: { lat: number; lng: number } | null) => ({ trip: trip?.paths, leg: trip?.paths[0], at });
