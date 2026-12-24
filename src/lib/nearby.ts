import { useEffect, useState } from "react";
import type { Pin } from "../components/LiveMap";
import { command } from "./api";
import { ensureAccount } from "./auth";
import type { Point } from "./maps";
import type { VehicleType } from "./send";

type Search = { rideId: string } | { pickupCoords: Point; vehicleType: VehicleType; requestType: "delivery" };

/** Free riders near a pickup, or near a request that is still looking. Positions are rounded by the API. */
export function useNearby(search: Search | null, everyMs: number) {
  const [pins, setPins] = useState<Pin[]>([]);
  const body = search && JSON.stringify(search);
  useEffect(() => {
    setPins([]);
    if (!body) return;
    let live = true;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        await ensureAccount();
        const { vehicles } = await command<{ vehicles: (Point & { id: string })[] }>("/v1/rides/nearby", JSON.parse(body));
        if (live) setPins(vehicles.map((v) => ({ id: `near-${v.id}`, at: { lat: v.lat, lng: v.lng }, kind: "rider", quiet: true })));
      } catch {
        /* a nicety: the map works without it */
      }
    };
    void load();
    const timer = setInterval(load, everyMs);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [body, everyMs]);
  return pins;
}
