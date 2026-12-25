import { Layout } from "./components/Layout";
import { Empty } from "./components/ui";
import { usePageMotion } from "./lib/motion";
import { Link, useLocation } from "./lib/router";
import { companySite, sendPath } from "./lib/start";
import { AboutPage } from "./pages/About";
import { AdminPage } from "./pages/Admin";
import { BookPage } from "./pages/Book";
import { CompanyPage } from "./pages/Company";
import { DeliveriesPage, DeliveryPage } from "./pages/Deliveries";
import { HomePage } from "./pages/Home";
import { JoinRiderPage, JoinTeamPage } from "./pages/Join";
import { LegalPage } from "./pages/Legal";
import { ProfilePage } from "./pages/Profile";
import { RidePage } from "./pages/Ride";
import { TrackPage } from "./pages/Track";

function Route() {
  const { pathname } = useLocation();
  const [page, id, extra] = pathname.split("/").filter(Boolean).map(decodeURIComponent);
  if (!page) return companySite ? <CompanyPage key="home" /> : <HomePage />;
  if (page === "send") return <HomePage />;
  if (page === "deliveries") return id ? <DeliveryPage key={id} id={id} /> : <DeliveriesPage />;
  if (page === "book" && id) return <BookPage key={id} id={id} rideId={extra} />;
  if (page === "track" && id) return <TrackPage key={id} token={id} />;
  if (page === "ride") return <RidePage />;
  if (page === "company") return <CompanyPage key={id ?? "all"} id={id} tab={extra} />;
  if (page === "join" && id) return <JoinRiderPage token={id} />;
  if (page === "team") return <JoinTeamPage />;
  if (page === "admin") return <AdminPage />;
  if (page === "profile") return <ProfilePage />;
  if (page === "about") return <AboutPage />;
  if (page === "terms" || page === "privacy") return <LegalPage privacy={page === "privacy"} />;
  return (
    <Empty title="Page not found">
      <Link href={sendPath} className="font-semibold text-flash-dark underline">
        Send a parcel
      </Link>
    </Empty>
  );
}

export function App() {
  const page = usePageMotion();
  return (
    <Layout>
      <div ref={page}>
        <Route />
      </div>
    </Layout>
  );
}
