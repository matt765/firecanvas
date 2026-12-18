import { fileURLToPath, URL } from "node:url";

import node from "@astrojs/node";
import react from "@astrojs/react";
import { defineConfig, fontProviders } from "astro/config";

const projectsDir = fileURLToPath(
  new URL("./projects/", import.meta.url),
).replaceAll("\\", "/");

/**
 * Astro serves font files with no-store in dev, so every full page load
 * fetches them again and text under font-display: block can blink. The file
 * names carry a content hash, so they get the same long cache as the build.
 */
const cacheFontFilesInDev = {
  name: "firecanvas:cache-font-files-in-dev",
  enforce: "pre",
  configureServer: (server) => {
    server.middlewares.use("/_astro/fonts/", (_req, res, next) => {
      const setHeader = res.setHeader.bind(res);
      res.setHeader = (name, value) => {
        const header = name.toLowerCase();
        if (header === "pragma" || header === "expires") return res;
        if (header === "cache-control") {
          return setHeader(name, "public, max-age=31536000, immutable");
        }
        return setHeader(name, value);
      };
      next();
    });
  },
};

export default defineConfig({
  output: "server",
  devToolbar: { enabled: false },
  integrations: [react()],
  fonts: [
    {
      provider: fontProviders.local(),
      name: "Outfit",
      cssVariable: "--font-outfit",
      fallbacks: ["system-ui", "sans-serif"],
      display: "block",
      options: {
        variants: [
          {
            src: ["./src/assets/fonts/outfit-variable-latin.woff2"],
            weight: "100 900",
            style: "normal",
          },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: "Rubik",
      cssVariable: "--font-rubik",
      fallbacks: ["system-ui", "sans-serif"],
      display: "block",
      options: {
        variants: [
          {
            src: ["./src/assets/fonts/rubik-variable-latin.woff2"],
            weight: "300 900",
            style: "normal",
          },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: "Kode Mono",
      cssVariable: "--font-kode-mono",
      fallbacks: ["ui-monospace", "monospace"],
      display: "block",
      options: {
        variants: [
          {
            src: ["./src/assets/fonts/kode-mono-variable-latin.woff2"],
            weight: "400 700",
            style: "normal",
          },
        ],
      },
    },
  ],
  adapter: node({ mode: "standalone", bodySizeLimit: 50 * 1024 * 1024 }),
  server: { port: 4321, host: false },
  vite: {
    plugins: [cacheFontFilesInDev],
    server: {
      watch: {
        ignored: ["**/.git/**", `${projectsDir}**`],
      },
    },
  },
});
