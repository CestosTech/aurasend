import { Guide } from "../components/Guide";
import { customerGuide } from "../lib/guide";
import { Link } from "../lib/router";
import { ABOUT_SEO, useSeo } from "../lib/seo";
import { sendPath } from "../lib/start";
import { SUPPORT_EMAIL, supportLink } from "../lib/support";

/** For search engines, AI assistants and shared links. The app itself doesn't
 *  link here on purpose; the sitemap and llms.txt do. */
export function AboutPage() {
  useSeo(ABOUT_SEO);
  return (
    <div className="mx-auto max-w-4xl py-4">
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">About AuraSend</h1>
      <p className="mt-3 max-w-2xl text-muted">{ABOUT_SEO.description}</p>
      <Link href={sendPath} className="mt-5 inline-block rounded-full bg-flash px-6 py-3 font-bold text-white hover:bg-flash-dark">
        Send a parcel
      </Link>
      <Guide title="How AuraSend works" content={customerGuide} />
      <p className="mt-8 text-center text-sm text-muted">
        Another question? Email{" "}
        <a href={supportLink()} className="font-semibold text-flash-dark underline">
          {SUPPORT_EMAIL}
        </a>
      </p>
    </div>
  );
}
