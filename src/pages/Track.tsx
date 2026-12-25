import { useEffect, useState } from "react";
import { friendly, request } from "../lib/api";
import { between, type Point } from "../lib/maps";
import { clock, ENDED, km, money, otherStops, statusText, vehicleLabel } from "../lib/send";
import { SUPPORT_EMAIL, supportLink } from "../lib/support";
import { useSeo } from "../lib/seo";
import { LiveMap, type Pin } from "../components/LiveMap";
import { Busy, Notice } from "../components/forms";
import { Face, LiveNote, Progress, Stops } from "../components/ui";

type Trip = { status: string; path?: string | null; leg?: string | null; outcome?: string | null; driverName: string | null; driverPhotoUrl?: string; companyName?: string; vehicleType: string; vehicle: { make: string; model: string; color: string; plate: string; photoUrl?: string } | null; arrivalAt?: number | null; stopsBefore?: number; pickupAddress: string; destinationAddress: string; pickupCoords?: Point; destinationCoords?: Point; driverLocation: Point | null; priceMinor?: number | null; recipientName?: string };

/** What a recipient sees from the sender's link. No account needed. */
export function TrackPage({ token }: { token: string }) {
  useSeo({ title: "Track a parcel", noindex: true });
  const [trip, setTrip] = useState<Trip | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      let ended = false;
      try {
        const r = await request<{ trip: Trip }>(`/v1/trips/${encodeURIComponent(token)}`);
        if (!live) return;
        setTrip(r.trip);
        setError(null);
        ended = ENDED.includes(r.trip.status);
      } catch (e) {
        if (live) setError(friendly(e));
      }
      if (live && !ended) timer = setTimeout(load, 5000);
    };
    void load();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [token]);
  if (!trip) return error ? <Notice error={error} /> : <Busy />;
  const pins: Pin[] = [
    ...(trip.pickupCoords ? [{ id: "from", at: trip.pickupCoords, kind: "pickup" as const, label: "Pickup" }] : []),
    ...(trip.destinationCoords ? [{ id: "to", at: trip.destinationCoords, kind: "dropoff" as const, label: "Drop-off" }] : []),
    ...(trip.driverLocation ? [{ id: "rider", at: trip.driverLocation, kind: "rider" as const, label: trip.driverName ?? "Rider" }] : []),
  ];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <LiveMap label="Parcel map" pins={pins} road={{ trip: trip.path, leg: trip.leg, at: trip.driverLocation }} className="-mx-3 -mt-4 h-[50dvh] sm:mx-0 sm:mt-0 sm:rounded-2xl sm:ring-1 sm:ring-line" />
      <section className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-line" aria-live="polite">
        <div>
          <p className="text-sm text-muted">{trip.recipientName ? `Parcel for ${trip.recipientName}` : "Your parcel"}</p>
          <h1 className="text-2xl font-extrabold">{statusText(trip)}</h1>
          {!!trip.arrivalAt && !ENDED.includes(trip.status) && <p className="mt-1 text-lg font-semibold text-flash-dark">Arriving at about {clock(trip.arrivalAt)}</p>}
          {!!trip.stopsBefore && !ENDED.includes(trip.status) && <p className="mt-1">Your rider has {otherStops(trip.stopsBefore)} before this drop-off.</p>}
          {trip.status === "in_progress" && trip.driverLocation && trip.destinationCoords && <p className="mt-1">About {km(between(trip.driverLocation, trip.destinationCoords))} from the drop-off, in a straight line.</p>}
          <Progress d={trip} />
          {trip.driverName && !ENDED.includes(trip.status) && <LiveNote live={!!trip.driverLocation} />}
          {trip.driverName && (
            <div className="mt-3 flex items-center gap-3">
              <Face src={trip.driverPhotoUrl} name={trip.driverName} className="h-14 w-14" />
              <p>
              {trip.driverName}
              {trip.companyName ? ` from ${trip.companyName}` : ""}, {[trip.vehicle?.color, trip.vehicle?.make].filter(Boolean).join(" ") || vehicleLabel(trip.vehicleType)}
              {trip.vehicle?.plate && <strong className="ml-2 rounded bg-gray-100 px-2 py-0.5">{trip.vehicle.plate}</strong>}
              </p>
              {trip.vehicle?.photoUrl && <img src={trip.vehicle.photoUrl} alt="The rider's vehicle" className="ml-auto h-14 w-20 shrink-0 rounded-xl object-cover ring-1 ring-line" />}
            </div>
          )}
        </div>
        {trip.priceMinor != null && !ENDED.includes(trip.status) && <p className="rounded-xl bg-gold/20 p-3 font-semibold">Pay the rider {money(trip.priceMinor)} when it arrives.</p>}
        <Stops from={trip.pickupAddress} to={trip.destinationAddress} />
        {trip.status === "in_progress" && <p className="text-sm text-muted">Give the rider the delivery code only once you have the parcel. The sender has it if you don't.</p>}
        <p className="text-sm text-muted">A problem with this parcel? Tell the sender, who can report it to the delivery company, or write to <a href={supportLink("Parcel tracking")} className="font-semibold text-flash-dark underline">{SUPPORT_EMAIL}</a>.</p>
        <Notice error={error} />
      </section>
    </div>
  );
}
