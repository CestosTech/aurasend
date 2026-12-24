import { useMemo, useState } from "react";
import { command, friendly, useRemote } from "../lib/api";
import { day, enc, money, newKey, riderStatus, statusText, type FleetRider, type Job } from "../lib/send";
import { useSeo } from "../lib/seo";
import { LiveMap, type Pin } from "../components/LiveMap";
import { Dialog } from "../components/Pickers";
import { Busy, Button, Field, inputClass, Notice, Status } from "../components/forms";
import { toast } from "../components/Toast";
import { PinScreen, Reach, Section, SignInGate, Stops } from "../components/ui";

type Row = { id: string; name: string; phone: string; address: string; description: string; status: string; active: boolean; createdAt: string; reviewVersion: number; vehicles: number; riders: number; online: number; delivering: number };
type Overview = { companies: Row[]; riders: FleetRider[]; waiting: Job[] };
type Action = "approve" | "request_changes" | "reject" | "suspend";
const words: Record<Action, string> = { approve: "Approve", request_changes: "Ask for changes", reject: "Reject", suspend: "Suspend" };

export function AdminPage() {
  useSeo({ title: "All delivery companies", noindex: true });
  return (
    <SignInGate reason="For Aura administrators.">
      <All />
    </SignInGate>
  );
}

/** Aura's own view: every company, every rider online, and parcels still waiting. */
function All() {
  const { data, error, reload } = useRemote<Overview>("/v1/admin/delivery-companies", 30000);
  const [review, setReview] = useState<{ company: Row; action: Action } | null>(null);
  const name = (id: string) => data?.companies.find((c) => c.id === id)?.name ?? "";
  const pins = useMemo<Pin[]>(
    () => [
      ...(data?.riders ?? []).filter((r) => r.location).map((r) => ({ id: r.uid, at: r.location!, kind: "rider" as const, label: `${r.name.split(" ").slice(-1)[0]}, ${name(r.companyId)}`, color: riderStatus[r.status].color, faded: r.stale })),
      ...(data?.waiting ?? []).map((j) => ({ id: j.id, at: j.pickupCoords, kind: "pickup" as const, label: "Waiting" })),
    ],
    [data],
  );
  if (!data) return error ? <Notice error={error} retry={reload} /> : <Busy />;
  const rows = [...data.companies].sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending") || a.name.localeCompare(b.name));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">All delivery companies</h1>
        <PinScreen path="/admin" />
      </div>
      <LiveMap label="Every rider online" pins={pins} className="h-80 rounded-2xl ring-1 ring-line lg:h-[26rem]" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[1fr_22rem] lg:items-start">
        <Section title={`Companies (${rows.length})`}>
          <ul className="divide-y divide-line">
            {rows.map((c) => (
              <li key={c.id} className="space-y-2 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-lg">{c.name}</strong>
                  <Status status={c.status}>{c.status.replace("_", " ")}</Status>
                </div>
                <p className="text-sm">{c.vehicles} vehicle{c.vehicles === 1 ? "" : "s"}, {c.riders} rider{c.riders === 1 ? "" : "s"}, {c.online} online, {c.delivering} on a job</p>
                <p className="text-sm text-muted">{c.address}. Registered {day(Date.parse(c.createdAt))}.</p>
                {c.description && <p className="text-sm">{c.description}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  {(c.active ? (["suspend"] as Action[]) : (["approve", "request_changes", "reject"] as Action[])).map((action) => (
                    <Button key={action} tone={action === "approve" ? "primary" : action === "request_changes" ? "secondary" : "danger"} onClick={() => setReview({ company: c, action })}>{words[action]}</Button>
                  ))}
                  <Reach name={c.name} phone={c.phone} text={`Hello ${c.name}, this is Aura.`} />
                </div>
              </li>
            ))}
          </ul>
        </Section>
        <Section title={`Parcels waiting (${data.waiting.length})`}>
          {!data.waiting.length && <p className="text-sm text-muted">Every parcel has a rider.</p>}
          <ul className="divide-y divide-line">
            {data.waiting.map((j) => (
              <li key={j.id} className="space-y-2 py-3 text-sm">
                <p className="flex justify-between"><span>{statusText(j)}</span><strong>{money(j.priceMinor)}</strong></p>
                <Stops from={j.pickupAddress} to={j.destinationAddress} />
              </li>
            ))}
          </ul>
        </Section>
      </div>
      {review && <Review {...review} onClose={() => setReview(null)} onDone={reload} />}
    </div>
  );
}

function Review({ company, action, onClose, onDone }: { company: Row; action: Action; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(newKey);
  const save = async () => {
    setBusy(true);
    try {
      await command(`/v1/admin/applications/${enc(company.id)}/review`, { action, reason, expectedVersion: company.reviewVersion }, key);
      toast("Saved");
      onDone();
      onClose();
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  };
  return (
    <Dialog title={`${words[action]}: ${company.name}`} onClose={onClose} footer={<Button className="w-full" tone={action === "approve" ? "primary" : "danger"} disabled={busy || (action !== "approve" && reason.trim().length < 5)} onClick={() => void save()}>{words[action]}</Button>}>
      <div className="space-y-3">
        <p className="text-sm">{action === "approve" ? "Its riders start getting jobs at once, and the company answers for them. Check its registration first." : action === "suspend" ? "Its riders stop getting new jobs at once. Parcels already with a rider can still be finished." : "The company sees your reason."}</p>
        <Field label={action === "approve" ? "Note (optional)" : "Reason"}>
          <textarea rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} />
        </Field>
        <Notice error={error} />
      </div>
    </Dialog>
  );
}
