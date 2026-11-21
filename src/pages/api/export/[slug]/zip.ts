import { readFile } from "node:fs/promises";

import type { APIRoute } from "astro";

import { fromThisApp, methodNotAllowed, serverError } from "@/utils/http";
import { variantPath } from "@/utils/project-meta";
import {
  getProjectMeta,
  isValidSlug,
  listVariants,
  projectRelativePath,
  shownPages,
} from "@/utils/projects";
import { buildZip, type ZipEntry } from "@/utils/zip";

/**
 * The variants, one HTML file each, byte for byte, in one archive and nothing
 * else beside them. The archive mirrors the project folder: the root page's
 * variants sit at its top, and every other visible page's in a folder named
 * like the page's own.
 */
export const GET: APIRoute = async ({ params, request }) => {
  if (!fromThisApp(request)) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const slug = params.slug;
    if (!slug || !isValidSlug(slug)) {
      return new Response("Invalid slug", { status: 400 });
    }

    const meta = await getProjectMeta(slug);
    if (!meta) return new Response("Project not found", { status: 404 });

    const pages: [string, string[]][] = [];
    for (const page of shownPages(meta)) {
      pages.push([page, await listVariants(slug, page)]);
    }
    if (pages.every(([, files]) => files.length === 0)) {
      return new Response("Project has no variants", { status: 409 });
    }

    const entries: ZipEntry[] = [];
    for (const [page, files] of pages) {
      for (const file of files) {
        const full = variantPath(slug, file, page);
        if (!full) continue;
        try {
          entries.push({
            path: projectRelativePath(page, file),
            data: await readFile(full),
          });
        } catch (error) {
          console.error(error);
        }
      }
    }

    if (entries.length === 0) {
      return new Response("Nothing to export", { status: 409 });
    }

    return new Response(new Uint8Array(buildZip(entries)), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${slug}.zip"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return serverError("Could not build the archive:", error);
  }
};

export const ALL = methodNotAllowed(["GET"], GET);
