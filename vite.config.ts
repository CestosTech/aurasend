import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// A release build with a missing setting, or one that points at this computer,
// would publish a site that looks fine and does nothing. Vercel sets VERCEL.
function checkSettings(mode: string) {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const missing = ["VITE_COMMAND_API_BASE_URL", "VITE_FIREBASE_API_KEY", "VITE_FIREBASE_AUTH_DOMAIN", "VITE_FIREBASE_PROJECT_ID", "VITE_FIREBASE_APP_ID"].filter((k) => !env[k]);
  if (missing.length) throw new Error(`Set these before publishing AuraSend: ${missing.join(", ")}`);
  if (!env.VITE_COMMAND_API_BASE_URL.startsWith("https://")) throw new Error("VITE_COMMAND_API_BASE_URL must be the live API's https address.");
}

export default defineConfig(({ command, mode }) => {
  if (command === "build" && process.env.VERCEL) checkSettings(mode);
  return { plugins: [react(), tailwindcss()], server: { port: 5185, strictPort: true } };
});
