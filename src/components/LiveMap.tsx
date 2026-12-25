import { useEffect, useMemo, useRef, useState } from "react";
import { ahead, decodePath, googleMaps, mapsKey, mapStyle, MONROVIA, type Point } from "../lib/maps";

// Pins and riders on one map. Google's map when this site has a key; a simple
// drawing of the same positions when it doesn't or Google can't be reached.

export type Pin = { id: string; at: Point; kind: "pickup" | "dropoff" | "rider"; label?: string; color?: string; faded?: boolean; /** Its place in a trip. */ n?: number; /** Shown for interest only: the map doesn't move to include it. */ quiet?: boolean };
const colors = { pickup: "#048747", dropoff: "#e11d2e", rider: "#1d5bff" };
const colorOf = (p: Pin) => (p.faded ? "#9ca3af" : p.color ?? colors[p.kind]);

const pinSvg = (p: Pin, active: boolean) => {
  const c = colorOf(p);
  const body =
    p.kind === "rider"
      ? `<circle cx="16" cy="16" r="${active ? 14 : 11}" fill="${c}" stroke="#fff" stroke-width="3"/><path d="M16 10l5 11-5-2.6L11 21z" fill="#fff"/>`
      : `<path d="M16 30s10-9.2 10-17A10 10 0 0 0 6 13c0 7.800 10 17 10 17z" fill="${c}" stroke="#fff" stroke-width="2"/>${p.n ? `<text x="16" y="17.500" text-anchor="middle" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#fff">${p.n}</text>` : '<circle cx="16" cy="13" r="4" fill="#fff"/>'}`;
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">${body}</svg>`)}`;
};

/** Roads as Google encodes them: the whole trip, and what the rider at `at` has left. A road we don't know is not drawn. */
export type Road = { /** In parts when there are several stops. */ trip?: string | (string | null)[] | null; leg?: string | null; at?: Point | null };

type Props = { pins: Pin[]; road?: Road; selected?: string | null; onSelect?: (id: string) => void; className?: string; label: string };

/** Slides a marker to its new place, so a rider moves instead of jumping. */
function glide(marker: any, to: Point) {
  clearInterval(marker.gliding);
  const from = marker.getPosition();
  const start = Date.now();
  const a = from && { lat: from.lat(), lng: from.lng() };
  if (!a || matchMedia("(prefers-reduced-motion: reduce)").matches || document.visibilityState !== "visible") return marker.setPosition(to);
  if (a.lat === to.lat && a.lng === to.lng) return;
  marker.gliding = setInterval(() => {
    const t = Math.min(1, (Date.now() - start) / 1000);
    marker.setPosition({ lat: a.lat + (to.lat - a.lat) * t, lng: a.lng + (to.lng - a.lng) * t });
    if (t === 1) clearInterval(marker.gliding);
  }, 40);
}

export function LiveMap(props: Props) {
  const [plain, setPlain] = useState(!mapsKey);
  return (
    <div role="region" aria-label={props.label} className={`relative overflow-hidden bg-[#edf1eb] ${props.className ?? ""}`}>
      {plain ? <DrawnMap {...props} /> : <GoogleMap {...props} onFail={() => setPlain(true)} />}
    </div>
  );
}

const parts = (road?: Road) => [road?.trip ?? []].flat().filter(Boolean) as string[];
function useRoad(road?: Road) {
  const key = parts(road).join();
  const trip = useMemo(() => parts(road).flatMap(decodePath), [key]);
  const leg = useMemo(() => decodePath(road?.leg), [road?.leg]);
  const rest = useMemo(() => ahead(leg, road?.at), [leg, road?.at?.lat, road?.at?.lng]);
  return { trip, leg: rest };
}

function GoogleMap({ pins, road, selected, onSelect, onFail }: Props & { onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<any>(null);
  const markers = useRef(new Map<string, any>());
  const select = useRef(onSelect);
  select.current = onSelect;
  useEffect(() => {
    let live = true;
    googleMaps(() => live && onFail()).then(
      (maps) => live && box.current && setMap(new maps.Map(box.current, { ...mapStyle, center: MONROVIA, zoom: 12 })),
      () => live && onFail(),
    );
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!map) return;
    const g = (window as any).google.maps;
    const seen = new Set(pins.map((p) => p.id));
    for (const [id, m] of markers.current)
      if (!seen.has(id)) {
        clearInterval(m.gliding);
        m.setMap(null);
        markers.current.delete(id);
      }
    for (const p of pins) {
      let m = markers.current.get(p.id);
      if (!m) {
        m = new g.Marker({ map });
        m.addListener("click", () => select.current?.(p.id));
        markers.current.set(p.id, m);
      }
      glide(m, p.at);
      m.setTitle(p.label ?? "");
      m.setIcon({ url: pinSvg(p, p.id === selected), anchor: new g.Point(16, p.kind === "rider" ? 16 : 30), labelOrigin: new g.Point(16, 40) });
      m.setLabel(p.kind === "rider" && p.label ? { text: p.label, fontSize: "11px", fontWeight: "700", color: "#111827", className: "map-label" } : null);
      m.setZIndex(p.kind === "rider" ? 10 : 1);
    }
  }, [map, pins, selected]);
  // The trip is drawn in full colour until a rider is on it; then what they
  // have left stands out and the trip stays behind it, lighter.
  const { trip, leg } = useRoad(road);
  const moving = leg.length > 1;
  const lines = useRef<any[]>([]);
  useEffect(() => {
    if (!map) return;
    const g = (window as any).google.maps;
    const make = (strokeColor: string, strokeWeight: number, zIndex: number) => new g.Polyline({ map, strokeColor, strokeWeight, strokeOpacity: 1, zIndex, clickable: false });
    lines.current = [make("#ffffff", 9, 1), make("#1d5bff", 5, 2), make("#ffffff", 9, 3), make("#1d5bff", 5, 4)];
    return () => lines.current.forEach((l) => l.setMap(null));
  }, [map]);
  useEffect(() => {
    const [under, whole] = lines.current;
    under?.setPath(trip);
    whole?.setPath(trip);
    whole?.setOptions({ strokeColor: moving ? "#a9c2ff" : "#1d5bff" });
  }, [map, trip, moving]);
  useEffect(() => {
    const [, , under, rest] = lines.current;
    under?.setPath(moving ? leg : []);
    rest?.setPath(moving ? leg : []);
  }, [map, leg, moving]);
  // Fit when the set of pins changes, not on every movement, so the map
  // doesn't jump while someone is looking at it.
  const framed = pins.filter((p) => !p.quiet);
  const fitKey = framed.map((p) => (p.kind === "rider" ? p.id : `${p.id}${p.at.lat}${p.at.lng}`)).sort().join() + parts(road).slice(1).join();
  useEffect(() => {
    if (!map || !framed.length) return;
    const g = (window as any).google.maps;
    if (framed.length === 1) {
      map.setCenter(framed[0].at);
      map.setZoom(14);
      return;
    }
    const bounds = new g.LatLngBounds();
    [...framed.map((p) => p.at), ...trip].forEach((at) => bounds.extend(at));
    map.fitBounds(bounds, 56);
  }, [map, fitKey]);
  // One rider being followed: bring them back if they ride off the edge.
  const riders = framed.filter((p) => p.kind === "rider");
  const followed = riders.length === 1 && !onSelect ? riders[0].at : null;
  useEffect(() => {
    if (map && followed && map.getBounds()?.contains(followed) === false) map.panTo(followed);
  }, [map, followed?.lat, followed?.lng]);
  useEffect(() => {
    const p = pins.find((x) => x.id === selected);
    if (!map || !p) return;
    if (!road) return void map.panTo(p.at);
    // Someone on a job: show the whole trip with them on it.
    const bounds = new (window as any).google.maps.LatLngBounds();
    [p.at, ...trip, ...leg].forEach((at) => bounds.extend(at));
    map.fitBounds(bounds, 56);
  }, [map, selected, parts(road).slice(1).join()]);
  return <div ref={box} className="absolute inset-0" />;
}

function DrawnMap({ pins, road, selected, onSelect }: Props) {
  const { trip, leg } = useRoad(road);
  const line = leg.length > 1 ? leg : trip;
  const points = [...pins.map((p) => p.at), ...line];
  const all = points.length ? points : [MONROVIA];
  const lats = all.map((p) => p.lat);
  const lngs = all.map((p) => p.lng);
  const mid = { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 };
  const span = Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lngs) - Math.min(...lngs), 0.01) * 1.5;
  // Percentages from the middle; the box is treated as square enough.
  const x = (p: Point) => 50 + ((p.lng - mid.lng) / span) * 100;
  const y = (p: Point) => 50 - ((p.lat - mid.lat) / span) * 100;
  return (
    <div className="absolute inset-0" style={{ backgroundImage: "linear-gradient(#dfe6dc 1px, transparent 1px), linear-gradient(90deg, #dfe6dc 1px, transparent 1px)", backgroundSize: "44px 44px" }}>
      {line.length > 1 && (
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <polyline points={line.map((p) => `${x(p)},${y(p)}`).join(" ")} fill="none" stroke="#1d5bff" strokeWidth="3" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      {pins.map((p) => {
        const style = { left: `${x(p.at)}%`, top: `${y(p.at)}%`, transform: `translate(-50%, ${p.kind === "rider" ? "-50%" : "-94%"})`, transition: "left 1s linear, top 1s linear" };
        const inside = (
          <>
            <img src={pinSvg(p, p.id === selected)} alt="" className="mx-auto h-8 w-8" />
            {p.label && <span className="absolute top-full left-1/2 -translate-x-1/2 rounded bg-white/90 px-1.5 text-[11px] font-bold whitespace-nowrap shadow-sm">{p.label}</span>}
          </>
        );
        return onSelect && p.kind === "rider" ? (
          <button key={p.id} type="button" aria-label={p.label} onClick={() => onSelect(p.id)} className="absolute" style={{ ...style, zIndex: p.id === selected ? 3 : 2 }}>
            {inside}
          </button>
        ) : (
          <span key={p.id} className="absolute" style={{ ...style, zIndex: 1 }}>
            {inside}
          </span>
        );
      })}
      <span className="absolute right-2 bottom-2 rounded bg-white/85 px-2 py-0.5 text-[11px] text-muted">Simple map: positions only</span>
    </div>
  );
}
