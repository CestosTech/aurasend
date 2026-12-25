import { renderToString } from "react-dom/server";
import { App } from "./App";

// Build time only: scripts/prerender.mjs draws the public pages with this.
export { customerGuide, companyGuide } from "./lib/guide";
export { ABOUT_SEO, COMPANY_SEO, COMPANY_URL, DEFAULT_DESCRIPTION, DEFAULT_IMAGE, DEFAULT_TITLE, SITE_NAME, SITE_URL } from "./lib/seo";
export { SUPPORT_EMAIL } from "./lib/support";
export { default as legal } from "./lib/legal-content.json";
export const render = () => renderToString(<App />);
