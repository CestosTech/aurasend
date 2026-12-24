import { useState } from "react";
import { command, friendly, useRemote } from "../lib/api";
import { useAuthState } from "../lib/auth";
import { navigate, useLocation } from "../lib/router";
import { enc } from "../lib/send";
import { useSeo } from "../lib/seo";
import { Busy, Button, Notice } from "../components/forms";
import { toast } from "../components/Toast";
import { Section, SignInGate } from "../components/ui";

export function JoinRiderPage({ token }: { token: string }) {
  useSeo({ title: "Join as a rider", noindex: true });
  return (
    <SignInGate reason="Sign in on the phone you will ride with to accept your company's invitation.">
      <JoinRider token={token} />
    </SignInGate>
  );
}

function JoinRider({ token }: { token: string }) {
  const { data, error } = useRemote<{ invite: { companyName: string; name: string; email: string; status: string } }>(`/v1/delivery-invites/${enc(token)}`);
  const { user } = useAuthState();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (!data) return error ? <Notice error={error} /> : <Busy />;
  const { companyName, name, email, status } = data.invite;
  const accept = async () => {
    setBusy(true);
    try {
      await command(`/v1/delivery-invites/${enc(token)}`, {});
      toast(`You ride for ${companyName}`);
      navigate("/ride", { replace: true });
    } catch (e) {
      setFailed(friendly(e));
      setBusy(false);
    }
  };
  return (
    <Section title={`Ride for ${companyName}`} className="mx-auto max-w-md">
      {status === "pending" ? (
        <>
          <p className="text-sm">
            This invitation is for <strong>{name}</strong>. Once you join, {companyName} sees where you are while you are online, and gives you your vehicle.
          </p>
          <p className="mt-2 text-sm">
            Use the Google account <strong className="break-all">{email}</strong>.{user?.email ? ` You are signed in as ${user.email}.` : ""}
          </p>
          <p className="mt-2 text-sm text-muted">You can ride for one company at a time. If you also drive passengers with Aura, you'll get parcels only while you are with this company.</p>
          <div className="mt-4 space-y-3">
            <Notice error={failed} />
            <Button className="w-full" disabled={busy} onClick={() => void accept()}>
              {busy ? "Joining…" : "Join as a rider"}
            </Button>
          </div>
        </>
      ) : (
        <p className="text-sm">{status === "accepted" ? "This invitation was already used." : "This invitation is no longer valid."} Ask {companyName} for a new link if you need one.</p>
      )}
    </Section>
  );
}

/** For administrators and dispatchers: the invitation is tied to their email. */
export function JoinTeamPage() {
  useSeo({ title: "Join a delivery company", noindex: true });
  const token = useLocation().params.get("token") ?? "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const accept = async () => {
    setBusy(true);
    try {
      const r = await command<{ merchantId: string; businessName: string }>("/v1/team-invitations/accept", { token });
      toast(`You joined ${r.businessName}`);
      navigate(`/company/${enc(r.merchantId)}`, { replace: true });
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  };
  return (
    <SignInGate reason="Sign in with the email address your invitation was sent to.">
      <Section title="Join a delivery company" className="mx-auto max-w-md">
        <p className="mb-4 text-sm">You will see the company's live map and jobs. Administrators can also change vehicles, riders and company details.</p>
        <div className="space-y-3">
          <Notice error={error} />
          <Button className="w-full" disabled={busy || !token} onClick={() => void accept()}>
            {busy ? "Joining…" : "Accept invitation"}
          </Button>
        </div>
      </Section>
    </SignInGate>
  );
}
