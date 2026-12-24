import { useState } from "react";
import { Flag, Mail } from "lucide-react";
import { command, friendly, useRemote } from "../lib/api";
import { day, enc, type Delivery } from "../lib/send";
import { reasonText, REASONS, SUPPORT_EMAIL, supportLink, type Report } from "../lib/support";
import { Button, Field, inputClass, Notice, Status } from "./forms";
import { Dialog } from "./Pickers";
import { toast } from "./Toast";
import { Reach, Section } from "./ui";

/** Help with one delivery: the company first, Aura's support by email. */
export function DeliveryHelp({ d }: { d: Delivery }) {
  const company = !!(d.companyId || d.onlyCompanyId);
  const { data, reload } = useRemote<{ report: Report | null }>(company ? `/v1/rides/${enc(d.id)}/report` : null, 30000);
  const [open, setOpen] = useState(false);
  const report = data?.report;
  return (
    <Section title="Need help?">
      {report && (
        <div className="mb-3 space-y-1 rounded-xl bg-page p-3 text-sm">
          <p className="flex flex-wrap items-center gap-2"><strong>You reported: {reasonText(report.reason).toLowerCase()}</strong><Status status={report.status === "open" ? "pending" : "approved"}>{report.status === "open" ? "Sent" : "Answered"}</Status></p>
          <p>{report.message}</p>
          {report.reply ? <p className="border-t border-line pt-2"><strong>{report.companyName}:</strong> {report.reply}</p> : <p className="text-muted">{report.companyName} will answer here.</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {company && data && !report && <Button tone="secondary" onClick={() => setOpen(true)}><Flag className="h-4 w-4" /> Report a problem</Button>}
        <a href={supportLink(`Delivery ${d.id}`)} className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold ring-1 ring-line hover:ring-ink"><Mail className="h-4 w-4" /> Email Aura support</a>
      </div>
      <p className="mt-2 text-xs text-muted">{company ? `Reports go to ${d.companyName || "the delivery company"}. For anything else, write to ${SUPPORT_EMAIL}.` : `Write to ${SUPPORT_EMAIL}.`}</p>
      {open && <ReportForm d={d} onClose={() => setOpen(false)} onSent={reload} />}
    </Section>
  );
}

function ReportForm({ d, onClose, onSent }: { d: Delivery; onClose: () => void; onSent: () => void }) {
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await command(`/v1/rides/${enc(d.id)}/report`, { reason, message });
      toast("Your report was sent");
      onSent();
      onClose();
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  };
  return (
    <Dialog title="Report a problem" onClose={onClose} footer={<Button className="w-full" disabled={busy || !reason || message.trim().length < 5} onClick={() => void send()}>{busy ? "Sending…" : `Send to ${d.companyName || "the delivery company"}`}</Button>}>
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-sm font-semibold">What went wrong?</p>
          <div role="group" aria-label="What went wrong?" className="flex flex-wrap gap-2">
            {REASONS.map(([k, name]) => <button key={k} type="button" aria-pressed={reason === k} onClick={() => setReason(k)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ${reason === k ? "bg-ink text-white ring-ink" : "ring-line hover:ring-ink"}`}>{name}</button>)}
          </div>
        </div>
        <Field label="What happened?" hint="The company sees your name, phone number and this message.">
          <textarea rows={4} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} className={inputClass} />
        </Field>
        <Notice error={error} />
      </div>
    </Dialog>
  );
}

/** What customers reported about a company's deliveries. */
export function CompanyReports({ base, count, changed }: { base: string; count: number; changed: () => void }) {
  const { data, error, reload } = useRemote<{ open: Report[]; closed: Report[] }>(`${base}/reports`, 30000);
  const [answering, setAnswering] = useState<Report | null>(null);
  if (!data) return error && count ? <Notice error={error} retry={reload} /> : null;
  if (!data.open.length && !data.closed.length) return null;
  const about = (r: Report) => [r.driverName, r.plate, r.destinationAddress].filter(Boolean).join(", ");
  return (
    <Section title={`Customer reports (${data.open.length})`}>
      <ul className="divide-y divide-line">
        {data.open.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start gap-3 py-3 text-sm">
            <div className="min-w-56 flex-1">
              <p className="flex flex-wrap items-center gap-2"><strong>{reasonText(r.reason)}</strong><span className="text-muted">{day(r.createdAt)}</span></p>
              <p>{r.message}</p>
              <p className="text-muted">{r.customerName}{about(r) ? `, about ${about(r)}` : ""}</p>
            </div>
            <Reach name={r.customerName || "Customer"} phone={r.customerPhone} text="Hello, about the delivery you reported." />
            <Button onClick={() => setAnswering(r)}>Answer</Button>
          </li>
        ))}
      </ul>
      {!data.open.length && <p className="text-sm text-muted">Every report is answered.</p>}
      {!!data.closed.length && (
        <details className="mt-3 border-t border-line pt-3">
          <summary className="cursor-pointer text-sm font-semibold">Answered reports</summary>
          <ul className="mt-2 divide-y divide-line text-sm">
            {data.closed.map((r) => <li key={r.id} className="py-2"><strong>{reasonText(r.reason)}</strong> <span className="text-muted">{r.customerName}, {day(r.createdAt)}</span><p>{r.message}</p><p className="text-muted">You answered: {r.reply}</p></li>)}
          </ul>
        </details>
      )}
      {answering && <Answer base={base} report={answering} onClose={() => setAnswering(null)} onSent={() => (reload(), changed())} />}
    </Section>
  );
}

function Answer({ base, report, onClose, onSent }: { base: string; report: Report; onClose: () => void; onSent: () => void }) {
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await command(`${base}/reports`, { reportId: report.id, reply });
      toast("Answer sent");
      onSent();
      onClose();
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  };
  return (
    <Dialog title={`Answer ${report.customerName || "the customer"}`} onClose={onClose} footer={<Button className="w-full" disabled={busy || reply.trim().length < 5} onClick={() => void send()}>{busy ? "Sending…" : "Send and close the report"}</Button>}>
      <div className="space-y-4">
        <p className="rounded-xl bg-page p-3 text-sm"><strong>{reasonText(report.reason)}.</strong> {report.message}</p>
        <Field label="Your answer" hint="The customer sees this on their delivery. You can answer once, so call them first if you need to.">
          <textarea rows={4} maxLength={1000} value={reply} onChange={(e) => setReply(e.target.value)} className={inputClass} />
        </Field>
        <Notice error={error} />
      </div>
    </Dialog>
  );
}
