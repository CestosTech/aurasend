import { useCallback, useState } from "react";
import { usePublic } from "../lib/api";
import { useAuthState } from "../lib/auth";
import { navigate } from "../lib/router";
import { enc, type VehicleType } from "../lib/send";
import { useSeo } from "../lib/seo";
import { Busy, Button } from "../components/forms";
import { Empty, Reach } from "../components/ui";
import { DeliveryPage } from "./Deliveries";
import { HomePage } from "./Home";

/** Tells the website or app around this page what happened. No names, phones or places. */
function tell(message: object) {
  const data = { source: "aurasend", ...message };
  if (window.parent !== window) window.parent.postMessage(data, "*");
  (window as any).ReactNativeWebView?.postMessage(JSON.stringify(data));
}

/** A company's own order form, made to sit inside its website or app. Nothing
 * here links to the rest of AuraSend: this is the only page others may frame. */
export function BookPage({ id, rideId }: { id: string; rideId?: string }) {
  const { data, error, reload } = usePublic<{ company: { id: string; name: string; phone: string }; vehicleTypes: VehicleType[] }>(`/v1/delivery-companies/${enc(id)}/booking`);
  const { ready } = useAuthState();
  // The company's own order number, kept while the person moves through the page.
  const [ref] = useState(() => (new URLSearchParams(location.search).get("ref") ?? "").slice(0, 60));
  useSeo({ title: data ? `Book a delivery with ${data.company.name}` : "Book a delivery", noindex: true });
  const home = `/book/${enc(id)}`;
  const onStatus = useCallback((status: string) => tell({ type: "status", id: rideId, ref, status }), [rideId, ref]);
  if (error)
    return (
      <Empty title="Not taking orders here">
        <p>{error}</p>
        <Button className="mt-4" tone="secondary" onClick={reload}>Try again</Button>
      </Empty>
    );
  if (!data || !ready) return <Busy />;
  const { company, vehicleTypes } = data;
  return (
    <>
      <header className="mb-6 flex items-center justify-between gap-3">
        <strong className="min-w-0 truncate text-lg">{company.name}</strong>
        <Reach name={company.name} phone={company.phone} text="Hello, about a delivery." />
      </header>
      {rideId ? (
        <DeliveryPage key={rideId} id={rideId} home={home} onStatus={onStatus} />
      ) : (
        <HomePage
          booking={{ id: company.id, name: company.name, vehicleTypes, ref, home }}
          onPlaced={(placed) => {
            tell({ type: "order", id: placed, ref });
            navigate(`${home}/${enc(placed)}`);
          }}
        />
      )}
      <footer className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
        <span>Tracking by AuraSend</span>
        <a href="/terms" target="_blank" rel="noopener" className="underline">Terms</a>
        <a href="/privacy" target="_blank" rel="noopener" className="underline">Privacy</a>
      </footer>
    </>
  );
}
