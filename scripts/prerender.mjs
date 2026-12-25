// Runs after `vite build`. The app draws itself with JavaScript, which many AI
// crawlers and link previews never run, so the public pages are written out as
// real HTML here. The app takes over as soon as it loads.
import { readFile, rm, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { build } from "vite";

const flag = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const mode = flag("--mode", "production"), out = path.resolve(flag("--outDir", "dist"));
// Inside node_modules, so the bundle finds React.
const tmp = path.resolve("node_modules/.prerender");
await build({ mode, logLevel: "warn", build: { ssr: "src/prerender.tsx", outDir: tmp, emptyOutDir: true, copyPublicDir: false } });

// Just enough of a browser for the first drawing: nobody signed in, nothing saved.
const store = { getItem: () => null, setItem() {}, removeItem() {} };
const query = { matches: false, addEventListener() {}, removeEventListener() {} };
const define = (key, value) => Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
define("window", globalThis);
define("localStorage", store);
define("sessionStorage", store);
define("history", { state: { aura: 0 }, replaceState() {}, pushState() {} });
define("navigator", { userAgent: "", platform: "", maxTouchPoints: 0, onLine: true });
define("matchMedia", () => query);
define("addEventListener", () => {});
define("removeEventListener", () => {});
define("scrollY", 0);
const { readdir } = await import("node:fs/promises");
define("document", { visibilityState: "visible", addEventListener() {}, removeEventListener() {} });

const entry = path.join(tmp, (await readdir(tmp)).find((f) => /^prerender\.m?js$/.test(f)));
let n = 0;
/** Each page gets a fresh copy of the app, because the address decides which side of it opens. */
async function draw(url) {
  const at = new URL(url);
  define("location", { href: at.href, origin: at.origin, host: at.host, hostname: at.hostname, pathname: at.pathname, search: "", hash: "", protocol: "https:" });
  const app = await import(`${pathToFileURL(entry)}?page=${n++}`);
  return { ...app, html: app.render() };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const swap = (html, find, to) => {
  if (!find.test(html)) throw new Error(`index.html no longer has ${find}`);
  return html.replace(find, () => to);
};
const template = await readFile(path.join(out, "index.html"), "utf8");
const root = /<div id="root"><\/div>/;

function head(html, { title, description, url, noindex, ld }) {
  const meta = (attr, key, value) => (html = swap(html, new RegExp(`<meta ${attr}="${key}" content="[^"]*" ?/?>`), `<meta ${attr}="${key}" content="${esc(value)}" />`));
  html = swap(html, /<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  html = swap(html, /<link rel="canonical"[^>]*>/, noindex ? "" : `<link rel="canonical" href="${esc(url)}" />`);
  meta("name", "description", description);
  if (noindex) meta("name", "robots", "noindex, follow");
  meta("property", "og:title", title);
  meta("property", "og:description", description);
  meta("property", "og:url", url);
  meta("name", "twitter:title", title);
  meta("name", "twitter:description", description);
  return swap(html, /<script type="application\/ld\+json" id="site-ld">[\s\S]*?<\/script>/, ld ? `<script type="application/ld+json" id="site-ld">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>` : "");
}

const home = await draw("https://send.auralr.com/");
const { SITE_URL, COMPANY_URL, SITE_NAME, SUPPORT_EMAIL, DEFAULT_TITLE, DEFAULT_DESCRIPTION, DEFAULT_IMAGE, ABOUT_SEO, COMPANY_SEO, customerGuide, companyGuide, legal } = home;
const about = await draw(`${SITE_URL}/about`);
const companies = await draw(`${COMPANY_URL}/`);

const org = { "@type": "Organization", "@id": "https://auralr.com/#organization", name: "Aura", url: "https://auralr.com/", logo: `${SITE_URL}/aura-icon-512.png`, email: SUPPORT_EMAIL, areaServed: { "@type": "Country", name: "Liberia" } };
const faq = (url, guide) => ({ "@type": "FAQPage", "@id": `${url}#questions`, mainEntity: guide.questions.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
const graph = (...nodes) => ({ "@context": "https://schema.org", "@graph": [org, ...nodes] });
const site = { "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: SITE_NAME, url: `${SITE_URL}/`, inLanguage: "en", publisher: { "@id": org["@id"] } };
const service = { "@type": "Service", "@id": `${SITE_URL}/#service`, name: SITE_NAME, serviceType: "Parcel delivery", url: `${SITE_URL}/`, description: DEFAULT_DESCRIPTION, image: DEFAULT_IMAGE, provider: { "@id": org["@id"] }, areaServed: { "@type": "Country", name: "Liberia" }, availableChannel: { "@type": "ServiceChannel", serviceUrl: `${SITE_URL}/` } };
const software = { "@type": "WebApplication", "@id": `${COMPANY_URL}/#app`, name: `${SITE_NAME} for delivery companies`, url: `${COMPANY_URL}/`, description: COMPANY_SEO.description, applicationCategory: "BusinessApplication", operatingSystem: "Any web browser", provider: { "@id": org["@id"] } };

// The page is only shown to the visitor it was drawn for: someone signed in, or
// opening another screen without a connection, starts blank as before.
const page = (drawn, paths) => (html) =>
  swap(html, root, `<div id="root">${drawn.html}</div><script>try{if(localStorage.aura_send_signed_in==="1"||localStorage.aura_send_start||${JSON.stringify(paths)}.indexOf(location.pathname)<0)document.getElementById("root").textContent=""}catch(e){}</script>`);
const legalPage = async (key) => {
  const url = `${SITE_URL}/${key}`;
  return page(await draw(url), [`/${key}`])(head(template, { title: `${legal[key].title} · ${SITE_NAME}`, description: legal[key].intro.length > 160 ? legal[key].intro.slice(0, 159).trimEnd() + "…" : legal[key].intro, url, ld: graph(site) }));
};
const shell = head(template, { title: SITE_NAME, description: DEFAULT_DESCRIPTION, url: `${SITE_URL}/`, noindex: true });

const list = (guide) => [...guide.steps.map((s, i) => `${i + 1}. ${s.title}: ${s.text}`), "", ...guide.questions.flatMap(({ q, a }) => [`### ${q}`, "", a, ""])].join("\n");
const files = {
  "home.html": page(home, ["/", "/send"])(head(template, { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, url: `${SITE_URL}/`, ld: graph(site, service) })),
  "about.html": page(about, ["/about"])(head(template, { title: `${ABOUT_SEO.title} · ${SITE_NAME}`, description: ABOUT_SEO.description, url: `${SITE_URL}/about`, ld: graph(site, service, faq(`${SITE_URL}/about`, customerGuide)) })),
  "companies.html": page(companies, ["/", "/company"])(head(template, { title: `${COMPANY_SEO.title} · ${SITE_NAME}`, description: COMPANY_SEO.description, url: `${COMPANY_URL}/`, ld: graph(software, faq(`${COMPANY_URL}/`, companyGuide)) })),
  "terms.html": await legalPage("terms"),
  "privacy.html": await legalPage("privacy"),
  "app.html": shell,
  "404.html": shell,
  "sitemap.xml": `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[`${SITE_URL}/`, `${SITE_URL}/about`, `${COMPANY_URL}/`, `${SITE_URL}/terms`, `${SITE_URL}/privacy`].map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`,
  "llms.txt": `# ${SITE_NAME}

> ${DEFAULT_DESCRIPTION}

${SITE_NAME} is run by Aura (https://auralr.com) and works in Liberia. Prices are in US dollars.

- [Send a parcel](${SITE_URL}/): for customers
- [About AuraSend](${SITE_URL}/about): how it works and common questions
- [For delivery companies](${COMPANY_URL}/): register a company, its vehicles and its riders
- [Terms](${SITE_URL}/terms)
- [Privacy](${SITE_URL}/privacy)
- Support: ${SUPPORT_EMAIL}

## Sending a parcel

${list(customerGuide)}
## For delivery companies

${list(companyGuide)}`,
};
await Promise.all(Object.entries(files).map(([name, text]) => writeFile(path.join(out, name), text)));
// vercel.json chooses the page for "/" by address, which only works when no index.html is in the way.
await rm(path.join(out, "index.html"));
await rm(tmp, { recursive: true, force: true });
console.log(`Prerendered ${Object.keys(files).join(", ")}`);
