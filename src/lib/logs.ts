import { money } from "./send";

export type LogKind = "fuel" | "maintenance" | "expense" | "problem" | "check";
export type Log = {
  id: string; uid: string | null; name: string; vehicleId: string | null; plate: string; kind: LogKind; note: string; createdAt: number;
  status: "pending" | "approved" | "refused" | "open" | "resolved" | "ok"; reason?: string; photoUrl: string | null; odometerKm?: number;
  amountMinor?: number; currency?: "USD" | "LRD"; paidMinor?: number; paidBy?: "rider" | "company"; settlementId?: string | null;
  litres?: number; garage?: string; service?: boolean; category?: string; problem?: string; canRide?: boolean; checks?: Record<Check, boolean>;
};
export type Check = "brakes" | "tyres" | "lights" | "fuel";

export const CATEGORIES: [string, string][] = [["parking", "Parking"], ["toll", "Toll"], ["phone", "Phone credit"], ["wash", "Washing"], ["papers", "Insurance or papers"], ["other", "Other"]];
export const PROBLEMS: [string, string][] = [["tyre", "Flat tyre"], ["engine", "Engine"], ["brakes", "Brakes"], ["accident", "Accident"], ["theft", "Theft"], ["other", "Other"]];
export const CHECKS: [Check, string][] = [["brakes", "Brakes work"], ["tyres", "Tyres are good"], ["lights", "Lights work"], ["fuel", "Enough fuel"]];
const named = (list: [string, string][], key?: string) => list.find(([k]) => k === key)?.[1] ?? "Other";

export const isMoney = (l: Log) => l.amountMinor != null;
export function logTitle(l: Log) {
  if (l.kind === "fuel") return `Fuel, ${l.litres} litres`;
  if (l.kind === "maintenance") return l.service ? "Service" : "Maintenance";
  if (l.kind === "expense") return named(CATEGORIES, l.category);
  if (l.kind === "problem") return l.problem === "other" ? "Problem" : `Problem: ${named(PROBLEMS, l.problem).toLowerCase()}`;
  const failed = CHECKS.filter(([k]) => !l.checks?.[k]).map(([k]) => k);
  return failed.length ? `Start-of-day check failed: ${failed.join(", ")}` : "Start-of-day check, all good";
}
export const logStatus: Record<Log["status"], [string, string]> = {
  pending: ["pending", "Waiting"],
  approved: ["approved", "Approved"],
  refused: ["rejected", "Refused"],
  open: ["pending", "Open"],
  resolved: ["approved", "Fixed"],
  ok: ["approved", "Good"],
};
/** "US$5.00", with what was really paid when that was in Liberian dollars. */
export const logMoney = (l: Log) => money(l.amountMinor) + (l.currency === "LRD" ? ` (L$${((l.paidMinor ?? 0) / 100).toLocaleString()})` : "");
