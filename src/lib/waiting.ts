import { useSyncExternalStore } from "react";

// Orders waiting for a rider, and rider logs waiting for a manager: the open control panel knows, the menu shows it.
let now = { id: "", count: 0, logs: 0 };
const listeners = new Set<() => void>();
export function setWaiting(id: string, count: number, logs: number) {
  if (now.id === id && now.count === count && now.logs === logs) return;
  now = { id, count, logs };
  listeners.forEach((l) => l());
}
export function useWaiting(id?: string) {
  const w = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => now, () => now);
  return id && w.id === id ? w : { count: 0, logs: 0 };
}
