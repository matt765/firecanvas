import { existsSync } from "node:fs";
import path from "node:path";

import type { APIRoute } from "astro";

import { findBrowser, shoot } from "@/utils/browser-shot";
import { fromThisApp, methodNotAllowed } from "@/utils/http";
import { config } from "@/utils/load-config";
import {
  isValidSlug,
  isValidVariantFile,
  projectRelativePath,
  resolvePage,
  variantDir,
} from "@/utils/projects";

/** Browsers will not hold a single picture longer than this on any side. */
const MAX_EXPORT_SIZE = 16384;
const MIN_SIZE = 100;
const EXPORT_TIMEOUT_MS = 30000;

const text = (body: string, status: number) =>
  new Response(body, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });

/** A whole number of pixels, or NaN for anything else. */
const pixels = (raw: string): number =>
  /^\d{1,6}$/.test(raw) ? Number(raw) : Number.NaN;

const inRange = (value: number) =>
  value >= MIN_SIZE && value <= MAX_EXPORT_SIZE;

/** An ASCII name for old clients and the real one for everything else. */
const disposition = (name: string): string => {
  const plain = name.replace(/[^\w.-]+/g, "_");
  return `attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(name)}`;
};

/**
 * Renders one variant at its full height into a single PNG. The height comes
 * from the canvas, which has already measured the page.
 *
 * `vh` is the screen the page was designed for. The page is laid out in a
 * window of that height and photographed past its bottom edge, and the variant
 * route turns viewport units into pixels against it, so a hero asked to fill
 * the screen keeps that height instead of stretching to the whole picture.
 *
 * Runs on an explicit click even when thumbnails are set not to look for a
 * browser: this is one picture the user asked for, not work in the background.
 */
export const GET: APIRoute = async ({ params, request, url }) => {
  if (!fromThisApp(request)) return text("Forbidden", 403);

  const slug = params.slug;
  if (!slug || !isValidSlug(slug)) return text("Invalid slug", 400);

  const file = url.searchParams.get("file") ?? "";
  if (!isValidVariantFile(file)) return text("Invalid file", 400);

  const width = pixels(url.searchParams.get("width") ?? "");
  if (!inRange(width)) return text("Invalid width", 400);

  const rawHeight = url.searchParams.get("height");
  if (!rawHeight) return text("The page has not been measured yet", 409);
  const height = pixels(rawHeight);
  if (!Number.isFinite(height) || height < MIN_SIZE) {
    return text("Invalid height", 400);
  }
  if (height > MAX_EXPORT_SIZE) {
    return text(`The page is taller than ${MAX_EXPORT_SIZE} px`, 413);
  }

  const rawScreen = url.searchParams.get("vh");
  const screen = rawScreen ? pixels(rawScreen) : config.canvas.referenceHeight;
  if (!inRange(screen)) return text("Invalid screen height", 400);

  const page = await resolvePage(slug, url.searchParams.get("page"));
  if (page === null) return text("Page not found", 404);

  const dir = variantDir(slug, page);
  if (!dir || !existsSync(path.join(dir, file))) {
    return text("Variant not found", 404);
  }

  if (!findBrowser(true)) {
    return text("Server-side rendering is not available", 501);
  }

  const inside = projectRelativePath(page, file)
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  const address = `${url.origin}/variant/${encodeURIComponent(slug)}/${inside}?vw=${width}&vh=${screen}`;
  const bytes = await shoot(address, width, height, {
    scale: 1,
    timeoutMs: EXPORT_TIMEOUT_MS,
    queue: "export",
    signal: request.signal,
  });
  if (!bytes || bytes.length === 0) {
    return text("Could not render the page", 500);
  }

  const stem = file.replace(/\.html$/i, "");
  return new Response(bytes, {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": disposition(
        page ? `${page}-${stem}.png` : `${stem}.png`,
      ),
      "Cache-Control": "no-store",
    },
  });
};

export const ALL = methodNotAllowed(["GET"], GET);
