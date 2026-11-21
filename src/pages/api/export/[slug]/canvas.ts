import type { APIRoute } from "astro";

import {
  buildCanvasExport,
  type ExportTile,
  readAppearance,
} from "@/utils/export-canvas";
import { placeTiles, readView, rowLength } from "@/utils/export-layout";
import { methodNotAllowed, serverError } from "@/utils/http";
import {
  getProjectMeta,
  isValidSlug,
  listVariantsWithMtime,
  readVariantHtml,
  resolvePage,
  resolveViewportUnits,
} from "@/utils/projects";

/** An empty body means the defaults; anything else has to be valid JSON. */
const readBody = async (request: Request): Promise<unknown> => {
  const text = await request.text();
  return text.trim() ? JSON.parse(text) : null;
};

/**
 * Builds one self-contained file holding every variant of one page - the
 * project folder's, or the one `?page=` names. The tiles are placed here
 * rather than in the exported page, so what it opens on is the arrangement the
 * canvas was showing.
 */
export const POST: APIRoute = async ({ params, request, url }) => {
  try {
    const slug = params.slug;
    if (!slug || !isValidSlug(slug)) {
      return new Response("Invalid slug", { status: 400 });
    }

    const meta = await getProjectMeta(slug);
    if (!meta) return new Response("Project not found", { status: 404 });

    const page = await resolvePage(slug, url.searchParams.get("page"));
    if (page === null) return new Response("Page not found", { status: 404 });

    const variants = await listVariantsWithMtime(slug, page);
    if (variants.length === 0) {
      return new Response("Project has no variants", { status: 409 });
    }

    let body: unknown;
    try {
      body = await readBody(request);
    } catch (error) {
      console.error("Could not read the export settings:", error);
      return new Response("Invalid JSON", { status: 400 });
    }
    const view = readView(body);
    const placed = placeTiles(variants, view);

    const tiles: ExportTile[] = [];
    for (const tile of placed) {
      const html = await readVariantHtml(slug, tile.file, page);
      if (html === null) continue;
      tiles.push({
        name: tile.file.replace(/\.html$/i, ""),
        index: tile.index,
        x: tile.x,
        y: tile.y,
        width: tile.width,
        height: tile.height,
        crop: tile.crop,
        screen: tile.viewportHeight,
        /**
         * Baked now, against one screen of the variant - not against the whole
         * page - because there is no canvas to resolve them against later.
         */
        html: resolveViewportUnits(html, tile.width, tile.viewportHeight),
      });
    }

    if (tiles.length === 0) {
      return new Response("Nothing to export", { status: 409 });
    }

    const fileStem = page ? `${slug}-${page}` : slug;
    const file = buildCanvasExport({
      name: meta.name,
      tiles,
      free: view.free === true,
      perRow: rowLength(view, tiles.length),
      cropScroll: view.cropScroll === true,
      appearance: readAppearance(body),
    });
    return new Response(file, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileStem}-canvas.html"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return serverError("Could not export the canvas:", error);
  }
};

export const ALL = methodNotAllowed(["POST"]);
