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
      name: "Rubik",
      cssVariable: "--font-rubik",
      weights: ["300 900"],
      styles: ["normal"],
      fallbacks: ["system-ui", "sans-serif"],
      display: "block",
    },
    {
      provider: fontProviders.google(),
      name: "Kode Mono",
      cssVariable: "--font-kode-mono",
      weights: ["400 700"],
      styles: ["normal"],
      fallbacks: ["ui-monospace", "monospace"],
      display: "swap",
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
