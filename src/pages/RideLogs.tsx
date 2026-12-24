import { useState } from "react";
import { useRemote } from "../lib/api";
import type { Log, LogKind } from "../lib/logs";
import { Button, Busy, Notice } from "../components/forms";
import { KINDS, LogForm, LogLine } from "../components/LogForm";
import { Section } from "../components/ui";

/** Fuel, repairs, expenses and problems, logged from the rider's screen. */
export function RideLogs({ hasVehicle, onJob, changed }: { hasVehicle: boolean; onJob: boolean; changed: () => void }) {
  const { data, error, reload } = useRemote<{ logs: Log[]; lrdPerUsd: number | null; odometerKm: number | null; checkedToday: boolean }>("/v1/delivery-courier/logs", 60000);
  const [open, setOpen] = useState<LogKind | null>(null);
  const [all, setAll] = useState(false);
  if (!data) return error ? <Notice error={error} retry={reload} /> : <Busy />;
  const kinds: LogKind[] = hasVehicle ? ["fuel", "maintenance", "expense", "problem"] : ["expense"];
  const shown = all ? data.logs : data.logs.slice(0, 3);
  return (
    <>
      {!data.checkedToday && !onJob && hasVehicle && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-flash/8 p-4">
          <span className="min-w-40 flex-1 text-sm"><strong className="block">Start-of-day check</strong>Brakes, tyres, lights and fuel, before you ride.</span>
          <Button onClick={() => setOpen("check")}>Check now</Button>
        </div>
      )}
      <Section title="Vehicle and expenses">
        <div className="grid grid-cols-2 gap-2">
          {kinds.map((k) => {
            const { name, Icon } = KINDS[k];
            return (
              <button key={k} type="button" onClick={() => setOpen(k)} className="flex items-center gap-2.5 rounded-xl p-3 text-left text-sm font-semibold ring-1 ring-line hover:ring-ink">
                <Icon className="h-5 w-5 shrink-0 text-flash" /> {name}
              </button>
            );
          })}
        </div>
        {!!shown.length && <ul className="mt-3 divide-y divide-line">{shown.map((l) => <li key={l.id} className="py-3"><LogLine log={l} /></li>)}</ul>}
        {data.logs.length > 3 && <button type="button" onClick={() => setAll(!all)} className="text-sm font-semibold text-flash-dark underline">{all ? "Show less" : "Show all"}</button>}
      </Section>
      {open && <LogForm kind={open} path="/v1/delivery-courier/logs" uploads="/v1/delivery-courier/receipt/uploads" rate={data.lrdPerUsd} odometerKm={data.odometerKm} onClose={() => setOpen(null)} onSaved={() => (reload(), changed())} />}
    </>
  );
}
