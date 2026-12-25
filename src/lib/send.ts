import { command } from "./api";
import { between, type Point } from "./maps";

// Shared words, shapes and small helpers for deliveries.

export type VehicleType = "motorbike" | "kekeh" | "taxi" | "suv";
export const VEHICLES: { value: VehicleType; label: string; fits: string }[] = [
  { value: "motorbike", label: "Motorbike", fits: "Documents, food, small boxes" },
  { value: "kekeh", label: "Kekeh", fits: "Several bags or boxes" },
  { value: "taxi", label: "Car", fits: "Fragile or larger items" },
  { value: "suv", label: "Van or SUV", fits: "Bulky or heavy loads" },
];
export const vehicleLabel = (type?: string) => VEHICLES.find((v) => v.value === type)?.label ?? "Vehicle";

export const PARCELS = [
  { value: "document", label: "Documents" },
  { value: "food", label: "Food" },
  { value: "clothing", label: "Clothing" },
  { value: "electronics", label: "Electronics" },
  { value: "other", label: "Something else" },
];
export const SIZES: [string, string][] = [
  ["small", "Small"],
  ["medium", "Medium"],
  ["large", "Large"],
];

export type Delivery = {
  id: string;
  status: string;
  version: number;
  outcome?: string | null;
  closedReason?: string;
  vehicleType: VehicleType;
  parcelType?: string;
  parcelSize?: string;
  notes?: string;
  payer?: "sender" | "recipient";
  pickupAddress: string;
  destinationAddress: string;
  pickupCoords: Point;
  destinationCoords: Point;
  riderName?: string;
  riderPhone?: string;
  recipientName?: string;
  recipientPhone?: string;
  quotedFareMinor?: number;
  agreedPriceMinor?: number | null;
  distanceMeters?: number;
  companyId?: string | null;
  companyName?: string | null;
  concurrent?: boolean;
  /** A guest's order: the rider waits until they sign up, or until confirmBy. */
  unconfirmed?: boolean;
  confirmBy?: number | null;
  cancelledBy?: string;
  notifiedDriverId?: string | null;
  onlyCompanyId?: string;
  dispatch?: "auto" | "manual";
  riderId: string;
  driverId?: string | null;
  driverName?: string | null;
  driverLocation?: (Point & { receivedAt?: number }) | null;
  driverProfile?: { name: string; companyName?: string; phone?: string; photoUrl?: string; rating?: number; ratingCount?: number; trips?: number; vehicleDetails?: Record<string, string> } | null;
  vehicle?: { type: string; plate: string; make?: string; model?: string; color?: string; photoUrl?: string } | null;
  eta?: { pickupSeconds: number | null; arrivalAt: number; path?: string | null; stopsBefore?: number } | null;
  route?: { polyline?: { encodedPolyline?: string } } | null;
  offerExpiresAt?: number;
  decisionExpiresAt?: number;
  createdAt: number;
  updatedAt: number;
  serverNow?: number;
};

/** When a rider gets there, in words. Empty while their position is unknown. */
export function etaText(d: Pick<Delivery, "status" | "eta">) {
  if (!d.eta) return "";
  const first = d.eta.stopsBefore ? ` after ${otherStops(d.eta.stopsBefore)}` : "";
  if (d.status === "in_progress") return `Drop-off at about ${clock(d.eta.arrivalAt)}${first}`;
  if (!["accepted", "driver_en_route", "driver_arrived"].includes(d.status)) return "";
  return `${d.eta.pickupSeconds ? `Pickup in about ${minutes(d.eta.pickupSeconds)}, drop-off` : "Drop-off"} at about ${clock(d.eta.arrivalAt)}${first}`;
}
export const otherStops = (n: number) => `${n} other ${n === 1 ? "stop" : "stops"}`;

/** A rider with several parcels visits these, in this order. */
export type TripStop = { rideId: string; kind: "pickup" | "dropoff"; at: Point; seconds?: number; arrivalAt?: number; address?: string; name?: string; carried?: boolean };
export type TripPlan = { stops: TripStop[]; paths: (string | null)[]; approximate: boolean };
export const MAX_PARCELS = 5;
/** Free, or on the road with room for more parcels. */
export const canTake = (r: FleetRider) => !!r.profileDone && !r.paused && !r.asked && (r.status === "available" || (!!r.jobs?.length && r.jobs.length < MAX_PARCELS));
export type Job = Delivery & { path?: string | null; customerName: string; customerPhone: string; priceMinor: number | null; plate: string; own?: boolean; source?: string; externalRef?: string; askedUid?: string | null };
export type FleetRider = { uid: string; name: string; phone: string; photoUrl?: string; profileDone?: boolean; paused: boolean; vehicleId: string | null; companyId: string; status: string; location: Point | null; lastSeenSeconds: number | null; stale: boolean; job: Job | null; /** Everything on board, next stop first. */ jobs?: Job[]; trip?: TripPlan; asked?: boolean; rating?: number; ratingCount?: number; trips?: number };
export type Vehicle = { id: string; type: VehicleType; plate: string; make: string; model: string; color: string; label: string; status: "active" | "maintenance" | "retired"; assignedUid: string | null; photoUrl?: string; odometerKm?: number | null; serviceEveryKm?: number | null; serviceEveryDays?: number | null; insuranceUntil?: string | null; registrationUntil?: string | null; reminders?: { kind: string; overdue: boolean; text: string }[] };

/** A past delivery to fill the form with, set by "Send again" just before going home. */
export const sendAgain: { from: Delivery | null } = { from: null };

export const SEARCHING = ["requested", "searching", "driver_notified", "price_proposed"];
export const ENDED = ["completed", "cancelled", "expired"];
export const COLLECTED = ["in_progress", "completed"];

export function statusText(d: Pick<Delivery, "status" | "outcome">) {
  if (d.outcome === "returned") return "Returned to sender";
  return (
    {
      scheduled: "Scheduled",
      requested: "Finding a rider",
      searching: "Finding a rider",
      driver_notified: "Asking a rider nearby",
      price_proposed: "Asking a rider nearby",
      search_decision: "No rider yet",
      accepted: "Rider found",
      driver_en_route: "Rider on the way to pickup",
      driver_arrived: "Rider at pickup",
      in_progress: "On the way to drop-off",
      completed: "Delivered",
      cancelled: "Cancelled",
      expired: "No rider found",
    }[d.status] ?? "In progress"
  );
}
export const statusTone = (d: Pick<Delivery, "status" | "outcome">) =>
  d.status === "completed" ? "completed" : ["cancelled", "expired"].includes(d.status) ? "cancelled" : ["search_decision", ...SEARCHING].includes(d.status) ? "pending" : "confirmed";

export const riderStatus: Record<string, { text: string; color: string }> = {
  delivering: { text: "Delivering", color: "#1d5bff" },
  at_pickup: { text: "At pickup", color: "#7c3aed" },
  to_pickup: { text: "Going to pickup", color: "#7c3aed" },
  offered: { text: "Has an offer", color: "#d97706" },
  available: { text: "Available", color: "#048747" },
  paused: { text: "Paused", color: "#6b7280" },
  offline: { text: "Offline", color: "#9ca3af" },
};

export const money = (minor?: number | null) => (minor == null ? "–" : `US$${(minor / 100).toFixed(2)}`);
export const km = (meters?: number | null) => (meters == null ? "" : meters < 950 ? `${Math.round(meters / 50) * 50} m` : `${(meters / 1000).toFixed(1)} km`);
export const minutes = (seconds?: number | null) => (seconds == null ? "" : `${Math.max(1, Math.round(seconds / 60))} min`);
export const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
export const day = (at: number) => new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const ago = (s: number | null) => (s == null ? "never" : s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`);
export const newKey = () => crypto.randomUUID();
export const enc = encodeURIComponent;
export const whatsapp = (phone: string | undefined, text: string) => `https://wa.me/${(phone ?? "").replace(/\D/g, "")}?text=${enc(text)}`;
export const directions = (p: Point) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
export const near = (a: Point | null | undefined, b: Point) => !!a && between(a, b) < 50;

/** One step forward (or a cancel) on a delivery. */
export const act = (d: Pick<Delivery, "id" | "version">, action: string, extra: object = {}) =>
  command<{ ride: Delivery }>(`/v1/rides/${enc(d.id)}/action`, { action, expectedVersion: d.version, ...extra });
