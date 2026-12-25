import { command, useRemote } from "./api";
import { beforeSignOut, beforeWelcome } from "./auth";
import type { Contact } from "./profile";
import type { Delivery } from "./send";

// The people on a delivery: who usually sends from this phone, and who they
// have sent to before, so nobody types the same details twice.

const KEY = "aura_send_sender";
type Sender = { name: string; phone: string };

export function savedSender(): Sender | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
}
// The next person on a shared phone starts with an empty form.
beforeSignOut.add(async () => localStorage.removeItem(KEY));

/** Remembers the sender on this phone, and on their profile where it is still empty. */
export async function rememberSender(sender: Sender, account: boolean) {
  try {
    localStorage.setItem(KEY, JSON.stringify(sender));
  } catch {
    /* private browsing */
  }
  if (account) await fillProfile(sender);
}

async function fillProfile(sender: Sender) {
  const { details } = await command<{ details: Contact | null }>("/v1/me/delivery");
  if (details?.name && details.phone) return;
  await command("/v1/me/delivery", { address: "", area: "", coords: null, ...details, name: details?.name || sender.name, phone: details?.phone || sender.phone });
}

/** Signing up or in turns guest orders into real ones, on whichever account they chose. */
export async function claimDeliveries(guestToken?: string | null) {
  await command("/v1/deliveries/claim", { guestToken: guestToken ?? undefined });
}
beforeWelcome.add(async (guestToken) => {
  const sender = savedSender();
  await Promise.all([claimDeliveries(guestToken), sender && fillProfile(sender).catch(() => {})]);
});

export type Person = { name: string; phone: string };
/** People this account has sent to, latest first. `companyId` keeps a dispatcher's customers apart from their own friends. */
export function usePastRecipients(on: boolean, companyId?: string): Person[] {
  const { data } = useRemote<{ deliveries: (Delivery & { source?: string })[] }>(on ? "/v1/deliveries" : null);
  const seen = new Map<string, Person>();
  for (const d of data?.deliveries ?? []) {
    if (companyId ? d.onlyCompanyId !== companyId : d.source === "desk") continue;
    const name = d.recipientName?.trim() ?? "";
    const phone = d.recipientPhone ?? "";
    if (name && phone && !seen.has(phone)) seen.set(phone, { name, phone });
  }
  return [...seen.values()].slice(0, 12);
}
