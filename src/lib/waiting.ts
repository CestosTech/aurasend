import { useSyncExternalStore } from "react";

// Orders waiting for a rider: the open control panel knows, the menu shows it.
let now = { id: "", count: 0 };
const listeners = new Set<() => void>();
export function setWaiting(id: string, count: number) {
  if (now.id === id && now.count === count) return;
  now = { id, count };
  listeners.forEach((l) => l());
}
export function useWaiting(id?: string) {
  const w = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => now);
  return id && w.id === id ? w.count : 0;
}
