import { useState } from "react";
import { Download, Plus } from "lucide-react";
import { command, friendly, useRemote } from "../lib/api";
import { downloadCsv } from "../lib/csv";
import { isMoney, type Log, type LogKind } from "../lib/logs";
import { Link } from "../lib/router";
import { enc, money, type Vehicle } from "../lib/send";
import { Busy, Button, Chips, Field, inputClass, Notice } from "../components/forms";
import { KINDS, LogForm, LogLine } from "../components/LogForm";
import { Dialog } from "../components/Pickers";
import { toast } from "../components/Toast";
import { Section } from "../components/ui";

/** The three pages about vehicles, under one entry in the menu. */
export function VehiclePages({ id, tab, waiting, canManage }: { id: string; tab: string; waiting: number; canManage: boolean }) {
  const pages = [["vehicles", "Vehicles"], ["logs", waiting ? `Logs (${waiting} waiting)` : "Logs"], ...(canManage ? [["costs", "Costs"]] : [])];
  return (
    <nav aria-label="Vehicles" className="flex flex-wrap gap-2">
      {pages.map(([page, name]) => (
        <Link key={page} href={`/company/${enc(id)}/${page}`} aria-current={tab === page ? "page" : undefined} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ${tab === page ? "bg-ink text-white ring-ink" : "bg-white ring-line hover:ring-ink"}`}>{name}</Link>
      ))}
    </nav>
  );
}

export function LogsTab({ base, canManage, vehicles, rate, changed }: { base: string; canManage: boolean; vehicles: Vehicle[]; rate: number | null; changed: () => void }) {
  const [before, setBefore] = useState<number[]>([]);
  const cursor = before.at(-1);
  const { data, error, reload } = useRemote<{ waiting: Log[]; logs: Log[]; next: number | null }>(`${base}/logs${cursor ? `?before=${cursor}` : ""}`, 30000);
  const [adding, setAdding] = useState<LogKind | null>(null);
  const [refusing, setRefusing] = useState<Log | null>(null);
  const [busy, setBusy] = useState("");
  if (!data) return error ? <Notice error={error} retry={reload} /> : <Busy />;
  const refresh = () => (reload(), changed());
  const review = async (log: Log, body: object, done: string) => {
    setBusy(log.id);
    try {
      await command(`${base}/log-review`, { logId: log.id, ...body });
      toast(done);
      return true;
    } catch (e) {
      toast(friendly(e));
      return false;
    } finally {
      refresh();
      setBusy("");
    }
  };
  const parked = (l: Log) => vehicles.find((v) => v.id === l.vehicleId)?.status === "maintenance";
  return (
    <div className="space-y-4">
      <Section title={`Needs a look (${data.waiting.length})`}>
        {!data.waiting.length && <p className="text-sm text-muted">Nothing is waiting. Fuel, repairs, expenses and problems your riders log show here.</p>}
        <ul className="divide-y divide-line">
          {data.waiting.map((l) => (
            <li key={l.id} className="space-y-3 py-3">
              <LogLine log={l} who />
              {canManage && (
                <div className="flex flex-wrap gap-2 pl-12">
                  {isMoney(l) ? (
                    <>
                      <Button disabled={busy === l.id} onClick={() => void review(l, { action: "approve" }, "Approved")}>Approve</Button>
                      <Button tone="danger" disabled={busy === l.id} onClick={() => setRefusing(l)}>Refuse</Button>
                    </>
                  ) : (
                    <>
                      <Button disabled={busy === l.id} onClick={() => void review(l, { action: "resolve", roadworthy: true }, "Marked as fixed")}>{parked(l) ? "Fixed, back on the road" : "Fixed"}</Button>
                      {parked(l) && <Button tone="secondary" disabled={busy === l.id} onClick={() => void review(l, { action: "resolve" }, "Closed")}>Close, keep in repair</Button>}
                    </>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Log book" action={canManage && <Button onClick={() => setAdding("fuel")}><Plus className="h-4 w-4" /> Add a cost</Button>}>
        {!data.logs.length && <p className="text-sm text-muted">No entries yet.</p>}
        <ul className="divide-y divide-line">
          {data.logs.map((l) => (
            <li key={l.id} className="py-3">
              <LogLine log={l} who />
              {canManage && isMoney(l) && !l.settlementId && (
                <button type="button" disabled={busy === l.id} onClick={() => (l.status === "approved" ? setRefusing(l) : void review(l, { action: "approve" }, "Approved"))} className="mt-1 pl-12 text-sm font-semibold text-flash-dark underline">
                  {l.status === "approved" ? "Take back approval" : "Approve after all"}
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="flex justify-center gap-2">
          {!!before.length && <Button tone="secondary" onClick={() => setBefore(before.slice(0, -1))}>Newer</Button>}
          {data.next && <Button tone="secondary" onClick={() => setBefore([...before, data.next!])}>Older</Button>}
        </div>
      </Section>
      {adding && <AddCost kind={adding} setKind={setAdding} base={base} rate={rate} vehicles={vehicles} onSaved={refresh} />}
      {refusing && <Refuse log={refusing} onClose={() => setRefusing(null)} onRefuse={async (reason) => (await review(refusing, { action: "refuse", reason }, "Refused")) && setRefusing(null)} />}
    </div>
  );
}

function AddCost({ kind, setKind, base, rate, vehicles, onSaved }: { kind: LogKind; setKind: (k: LogKind | null) => void; base: string; rate: number | null; vehicles: Vehicle[]; onSaved: () => void }) {
  const [chosen, setChosen] = useState(false);
  if (chosen) return <LogForm kind={kind} path={`${base}/logs`} uploads={`${base}/receipt/uploads`} rate={rate} vehicles={vehicles} onClose={() => setKind(null)} onSaved={onSaved} />;
  return (
    <Dialog title="Add a cost the company paid" onClose={() => setKind(null)}>
      <div className="space-y-2">
        {(["fuel", "maintenance", "expense"] as const).map((k) => {
          const { name, Icon } = KINDS[k];
          return <button key={k} type="button" onClick={() => (setKind(k), setChosen(true))} className="flex w-full items-center gap-3 rounded-xl p-3.5 text-left text-sm font-semibold ring-1 ring-line hover:ring-ink"><Icon className="h-5 w-5 text-flash" /> {name}</button>;
        })}
      </div>
    </Dialog>
  );
}

function Refuse({ log, onClose, onRefuse }: { log: Log; onClose: () => void; onRefuse: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <Dialog title="Refuse this expense" onClose={onClose} footer={<Button tone="danger" className="w-full" disabled={reason.trim().length < 3} onClick={() => onRefuse(reason)}>Refuse {money(log.amountMinor)}</Button>}>
      <Field label="Why?" hint={log.uid ? `${log.name} sees this.` : undefined}>
        <input maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} />
      </Field>
    </Dialog>
  );
}

type Cost = { id: string; plate: string; fuelMinor: number; maintenanceMinor: number; expenseMinor: number; totalMinor: number; litres: number; jobs: number; km: number; kmFromOdometer: boolean; collectedMinor: number; perKmMinor: number | null; perJobMinor: number | null; highFuel: { last: number; usual: number } | null };
type Totals = Pick<Cost, "fuelMinor" | "maintenanceMinor" | "expenseMinor" | "totalMinor" | "jobs" | "km" | "collectedMinor" | "litres">;

export function CostsTab({ base }: { base: string }) {
  const [days, setDays] = useState("30");
  const { data, error, reload } = useRemote<{ vehicles: Cost[]; totals: Totals; waitingMinor: number; partial: boolean }>(`${base}/costs?days=${days}`);
  const cell = "px-3 py-2.5 text-right tabular-nums";
  const cells = (r: Totals) => (
    <>
      {[r.fuelMinor, r.maintenanceMinor, r.expenseMinor].map((v, i) => <td key={i} className={cell}>{money(v)}</td>)}
      <td className={`${cell} font-bold`}>{money(r.totalMinor)}</td>
      <td className={cell}>{r.km.toLocaleString()} km</td>
      <td className={cell}>{r.jobs}</td>
    </>
  );
  const high = data?.vehicles.filter((v) => v.highFuel) ?? [];
  return (
    <Section
      title="What each vehicle costs"
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Chips label="Period" value={days} options={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]} onChange={setDays} />
          <Button tone="secondary" disabled={!data} onClick={() => data && downloadCsv(`vehicle-costs-last-${days}-days.csv`, [
            ["Vehicle", "Fuel US$", "Maintenance US$", "Other US$", "Total US$", "Litres", "Distance km", "Deliveries", "Cost per km US$", "Cost per delivery US$", "Collected US$"],
            ...data.vehicles.map((v) => [v.plate, v.fuelMinor / 100, v.maintenanceMinor / 100, v.expenseMinor / 100, v.totalMinor / 100, v.litres, v.km, v.jobs, v.perKmMinor == null ? "" : Number((v.perKmMinor / 100).toFixed(3)), v.perJobMinor == null ? "" : v.perJobMinor / 100, v.collectedMinor / 100]),
          ])}><Download className="h-4 w-4" /> Export</Button>
        </div>
      }
    >
      {!data ? (error ? <Notice error={error} retry={reload} /> : <Busy />) : (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([["Collected by riders", money(data.totals.collectedMinor)], ["Costs", money(data.totals.totalMinor)], ["Left after costs", `${data.totals.collectedMinor < data.totals.totalMinor ? "-" : ""}${money(Math.abs(data.totals.collectedMinor - data.totals.totalMinor))}`], ["Waiting for approval", money(data.waitingMinor)]] as const).map(([name, value]) => (
              <div key={name} className="rounded-xl bg-page p-3"><dt className="text-xs text-muted">{name}</dt><dd className="text-lg font-extrabold">{value}</dd></div>
            ))}
          </dl>
          {data.partial && <Notice error="Only the latest 5,000 entries are counted. Choose a shorter period for exact totals." />}
          {high.map((v) => <p key={v.id} className="rounded-xl bg-gold/20 p-3 text-sm"><strong>{v.plate} is using more fuel than usual.</strong> {v.highFuel!.last} litres per 100 km at the last fill, usually {v.highFuel!.usual}. Check the vehicle, the receipt and the odometer.</p>)}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-sm">
              <thead className="text-xs text-muted"><tr><th className="py-2 text-left font-semibold">Vehicle</th>{["Fuel", "Maintenance", "Other", "Total", "Distance", "Deliveries", "Per km", "Per delivery"].map((h) => <th key={h} className="px-3 text-right font-semibold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {data.vehicles.map((v) => <tr key={v.id}><th scope="row" className="text-left font-semibold whitespace-nowrap">{v.plate}</th>{cells(v)}<td className={cell}>{v.perKmMinor == null ? "–" : `US$${(v.perKmMinor / 100).toFixed(3)}`}</td><td className={cell}>{money(v.perJobMinor)}</td></tr>)}
              </tbody>
              <tfoot className="border-t-2 border-ink"><tr><th scope="row" className="text-left">All</th>{cells(data.totals)}<td /><td /></tr></tfoot>
            </table>
          </div>
          <p className="text-xs text-muted">Only approved costs count. Distance comes from odometer readings, or from deliveries alone when there are too few readings, so it can be lower than what was really driven.</p>
        </div>
      )}
    </Section>
  );
}

/** Liberian dollars in one US dollar, so riders can log what they really paid. */
export function RateSetting({ base, rate, onSaved }: { base: string; rate: number | null; onSaved: () => void }) {
  const [value, setValue] = useState(rate ? String(rate) : "");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const rate = value.trim() ? Number(value.replace(",", ".")) : null;
    if (rate !== null && !(rate >= 1)) return toast("Enter the rate as a number, such as 190.");
    setBusy(true);
    try {
      await command(`${base}/rate`, { lrdPerUsd: rate });
      toast("Saved");
      onSaved();
    } catch (e) {
      toast(friendly(e));
    }
    setBusy(false);
  };
  return (
    <Section title="Liberian dollar rate">
      <Field label="L$ for one US dollar" hint="Riders can then log expenses in Liberian dollars. A new rate changes only new entries. Leave it empty for US dollars only.">
        <input inputMode="decimal" maxLength={8} value={value} onChange={(e) => setValue(e.target.value)} className={inputClass} />
      </Field>
      <Button className="mt-3" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save rate"}</Button>
    </Section>
  );
}
