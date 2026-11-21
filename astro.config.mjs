import { fileURLToPath, URL } from "node:url";

import node from "@astrojs/node";
import react from "@astrojs/react";
import { defineConfig, fontProviders } from "astro/config";

const projectsDir = fileURLToPath(
  new URL("./projects/", import.meta.url),
).replaceAll("\\", "/");

export default defineConfig({
  output: "server",
  devToolbar: { enabled: false },
  integrations: [react()],
  fonts: [
    {
      provider: fontProviders.google(),
      name: "Outfit",
      cssVariable: "--font-outfit",
      weights: ["100 900"],
      styles: ["normal"],
      fallbacks: ["system-ui", "sans-serif"],
      display: "block",
    },
    {
      provider: fontProviders.google(),
      name: "DM Sans",
      cssVariable: "--font-dm-sans",
      weights: ["100 900"],
      styles: ["normal"],
      fallbacks: ["system-ui", "sans-serif"],
      display: "block",
    },
  ],
  adapter: node({ mode: "standalone", bodySizeLimit: 50 * 1024 * 1024 }),
  server: { port: 4321, host: false },
  vite: {
    server: {
      watch: {
        ignored: ["**/.git/**", `${projectsDir}**`],
      },
    },
  },
});
