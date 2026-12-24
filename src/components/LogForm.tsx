import { useRef, useState } from "react";
import { Camera, CircleAlert, ClipboardCheck, Fuel, Receipt, Wrench } from "lucide-react";
import { command, friendly } from "../lib/api";
import { CATEGORIES, CHECKS, isMoney, logMoney, logStatus, logTitle, PROBLEMS, type Check, type Log, type LogKind } from "../lib/logs";
import { uploadPhoto } from "../lib/photo";
import { day, money, newKey, type Vehicle } from "../lib/send";
import { Button, Chips, Field, inputClass, Notice, Status, Switch } from "./forms";
import { Dialog, Dropdown } from "./Pickers";
import { toast } from "./Toast";

export const KINDS: Record<LogKind, { name: string; Icon: typeof Fuel }> = {
  fuel: { name: "Fuel", Icon: Fuel },
  maintenance: { name: "Maintenance", Icon: Wrench },
  expense: { name: "Other expense", Icon: Receipt },
  problem: { name: "Problem", Icon: CircleAlert },
  check: { name: "Start-of-day check", Icon: ClipboardCheck },
};
const amount = (text: string) => (text.trim() ? Number(text.replace(/,(?=\d{3}\b)/g, "").replace(",", ".")) : NaN);

/** One entry in the log. A company also picks the vehicle; its own costs are approved at once. */
export function LogForm({ kind, path, uploads, rate, odometerKm, vehicles, onClose, onSaved }: { kind: LogKind; path: string; uploads: string; rate: number | null; odometerKm?: number | null; vehicles?: Vehicle[]; onClose: () => void; onSaved: () => void }) {
  const company = !!vehicles;
  const [f, setF] = useState({ amount: "", currency: "USD" as "USD" | "LRD", litres: "", odometer: "", note: "", garage: "", service: false, category: "", problem: "", canRide: null as boolean | null, paidBy: "rider" as "rider" | "company", vehicleId: "" });
  const [checks, setChecks] = useState<Partial<Record<Check, boolean>>>({});
  const [photo, setPhoto] = useState<{ id: string; url: string } | null>(null);
  const [busy, setBusy] = useState<"photo" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(newKey);
  const file = useRef<HTMLInputElement>(null);
  const patch = (p: Partial<typeof f>) => setF((v) => ({ ...v, ...p }));
  const cash = kind === "fuel" || kind === "maintenance" || kind === "expense";
  const paid = Math.round(amount(f.amount) * 100);
  const last = company ? vehicles.find((v) => v.id === f.vehicleId)?.odometerKm : odometerKm;
  const work = async (what: "photo" | "save", fn: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(friendly(e));
    }
    setBusy(null);
  };
  const save = () =>
    work("save", async () => {
      if (company && kind !== "expense" && !f.vehicleId) throw new Error("Choose the vehicle.");
      if (cash && !(paid > 0)) throw new Error("Enter the amount paid.");
      if (kind === "problem" && f.canRide === null) throw new Error("Say whether you can still ride.");
      if (kind === "check" && CHECKS.some(([k]) => checks[k] === undefined)) throw new Error("Answer every check.");
      const reading = f.odometer.replace(/[\s,.]/g, "");
      if (reading && !/^\d+$/.test(reading)) throw new Error("Enter the odometer in whole km.");
      await command(
        path,
        {
          kind,
          note: f.note,
          ...(reading ? { odometerKm: Number(reading) } : {}),
          ...(photo ? { photoId: photo.id } : {}),
          ...(company && f.vehicleId ? { vehicleId: f.vehicleId } : {}),
          ...(cash ? { amountMinor: paid, currency: f.currency, paidBy: f.paidBy } : {}),
          ...(kind === "fuel" ? { litres: amount(f.litres) } : {}),
          ...(kind === "maintenance" ? { garage: f.garage, service: f.service } : {}),
          ...(kind === "expense" ? { category: f.category } : {}),
          ...(kind === "problem" ? { problem: f.problem, canRide: f.canRide } : {}),
          ...(kind === "check" ? { checks } : {}),
        },
        key,
      );
      toast(kind === "problem" ? "Your dispatcher has been told" : cash && !company ? "Sent for approval" : "Saved");
      onSaved();
      onClose();
    });
  const text = (k: "note" | "garage" | "litres" | "odometer" | "amount", max: number, mode?: "decimal" | "numeric") => (
    <input inputMode={mode} maxLength={max} value={f[k]} onChange={(e) => patch({ [k]: e.target.value })} className={inputClass} />
  );
  const noteLabel = kind === "maintenance" ? "What was done" : kind === "problem" ? "What happened" : "Note";
  const noteNeeded = kind === "maintenance" || (kind === "expense" && f.category === "other") || (kind === "problem" && f.problem === "other");
  return (
    <Dialog title={KINDS[kind].name} onClose={onClose} footer={<Button className="w-full" disabled={!!busy} onClick={() => void save()}>{busy === "save" ? "Saving…" : kind === "problem" ? "Tell my dispatcher" : cash && !company ? "Send for approval" : "Save"}</Button>}>
      <div className="space-y-4">
        {company && (
          <Dropdown label="Vehicle" showLabel value={f.vehicleId} onChange={(vehicleId) => patch({ vehicleId })} placeholder="Choose the vehicle" options={[...(kind === "expense" ? [{ value: "", label: "No vehicle" }] : []), ...vehicles.filter((v) => v.status !== "retired").map((v) => ({ value: v.id, label: v.plate }))]} />
        )}
        {kind === "expense" && <Chips label="What was it for?" value={f.category} options={CATEGORIES} onChange={(category) => patch({ category })} />}
        {kind === "problem" && (
          <>
            <Chips label="What is wrong?" value={f.problem} options={PROBLEMS} onChange={(problem) => patch({ problem })} />
            <div>
              <p className="mb-1.5 text-sm font-semibold">Can you still ride?</p>
              <Chips label="Can you still ride?" value={f.canRide === null ? "" : f.canRide ? "yes" : "no"} options={[["yes", "Yes"], ["no", "No, I had to stop"]]} onChange={(v) => patch({ canRide: v === "yes" })} />
              {f.canRide === false && <p className="mt-2 text-xs text-muted">You get no new jobs until your company puts the vehicle back on the road.</p>}
            </div>
          </>
        )}
        {kind === "check" && (
          <ul className="divide-y divide-line">
            {CHECKS.map(([k, name]) => (
              <li key={k} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-sm font-semibold">{name}</span>
                <Chips label={name} value={checks[k] === undefined ? "" : checks[k] ? "yes" : "no"} options={[["yes", "Yes"], ["no", "No"]]} onChange={(v) => setChecks((c) => ({ ...c, [k]: v === "yes" }))} />
              </li>
            ))}
          </ul>
        )}
        {cash && (
          <div className="space-y-2">
            <Field label={f.currency === "LRD" ? "Amount paid, in Liberian dollars" : "Amount paid, in US dollars"} hint={f.currency === "LRD" && rate && paid > 0 ? `About ${money(Math.round(paid / rate))} at your company's rate.` : undefined}>
              {text("amount", 12, "decimal")}
            </Field>
            {!!rate && <Chips label="Currency" value={f.currency} options={[["USD", "US$"], ["LRD", "L$"]]} onChange={(currency) => patch({ currency })} />}
          </div>
        )}
        {kind === "fuel" && <Field label="Litres">{text("litres", 7, "decimal")}</Field>}
        {(!company || f.vehicleId) && kind !== "expense" && (
          <Field label="Odometer, in km (optional)" hint={last != null ? `The last reading was ${last.toLocaleString()} km.` : "It lets your company see fuel use and when a service is due."}>
            {text("odometer", 9, "numeric")}
          </Field>
        )}
        {kind !== "check" && <Field label={noteNeeded ? noteLabel : `${noteLabel} (optional)`}>{text("note", 300)}</Field>}
        {kind === "maintenance" && (
          <>
            <Field label="Garage (optional)">{text("garage", 100)}</Field>
            <Switch checked={f.service} onChange={(service) => patch({ service })} label="This was the regular service" hint="The next service is counted from here." />
          </>
        )}
        {cash && !company && (
          <div>
            <p className="mb-1.5 text-sm font-semibold">Who paid?</p>
            <Chips label="Who paid?" value={f.paidBy} options={[["rider", "I paid"], ["company", "The company paid"]]} onChange={(paidBy) => patch({ paidBy })} />
            {f.paidBy === "rider" && <p className="mt-2 text-xs text-muted">Once approved, it comes off the cash you hand in.</p>}
          </div>
        )}
        {kind !== "check" && (
          <div className="flex items-center gap-3">
            {photo && <img src={photo.url} alt="Your photo" className="h-16 w-16 rounded-xl object-cover ring-1 ring-line" />}
            <Button tone="secondary" disabled={!!busy} onClick={() => file.current?.click()}>
              <Camera className="h-4 w-4" /> {busy === "photo" ? "Uploading…" : photo ? "Change photo" : cash ? "Add receipt photo" : "Add a photo"}
            </Button>
            {!photo && <span className="text-xs text-muted">{!company && (kind === "fuel" || kind === "maintenance") ? "Needed" : "Optional"}</span>}
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" aria-label={cash ? "Receipt photo" : "Photo"} className="hidden" onChange={(e) => {
              const chosen = e.target.files?.[0];
              e.target.value = "";
              // Receipts have small print, so they keep more detail than a face.
              if (chosen) void work("photo", async () => setPhoto(await uploadPhoto(uploads, chosen, 1600)));
            }} />
          </div>
        )}
        <Notice error={error} />
      </div>
    </Dialog>
  );
}

/** What an entry says, for the rider and the company alike. */
export function LogLine({ log, who }: { log: Log; who?: boolean }) {
  const { Icon } = KINDS[log.kind];
  const [tone, word] = logStatus[log.status];
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-flash/8 text-flash"><Icon className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <strong>{logTitle(log)}</strong>
          <Status status={tone}>{word}</Status>
        </p>
        <p className="text-muted">{[who && log.name, log.plate, day(log.createdAt)].filter(Boolean).join(", ")}</p>
        {(log.note || log.garage) && <p>{[log.note, log.garage && `at ${log.garage}`].filter(Boolean).join(", ")}</p>}
        <p className="text-muted">
          {[log.odometerKm != null && `${log.odometerKm.toLocaleString()} km`, log.canRide === false && "Off the road", isMoney(log) && (log.paidBy === "company" ? "Company paid" : who ? "Rider paid" : "You paid"), log.settlementId && "Settled"].filter(Boolean).join(", ")}
          {log.photoUrl && <> <a href={log.photoUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-flash-dark underline">{isMoney(log) ? "Receipt" : "Photo"}</a></>}
        </p>
        {log.reason && <p className="font-semibold text-deal">{log.reason}</p>}
      </div>
      {isMoney(log) && <strong className="shrink-0 text-sm">{logMoney(log)}</strong>}
    </div>
  );
}
