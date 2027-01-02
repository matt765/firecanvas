import { existsSync } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";

import type { APIRoute } from "astro";

import { methodNotAllowed } from "@/utils/http";
import { hasWindowsColon, isMissing } from "@/utils/project-meta";
import {
  isValidSlug,
  PROJECTS_DIR,
  resolveViewportUnits,
} from "@/utils/projects";

/**
 * `no-store` so a miss cannot outlive itself: a 404 the browser was allowed
 * to keep would keep hiding a variant that has since been added to the folder.
 */
const notFound = () =>
  new Response("Not found", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });

const hasFlag = (request: Request | undefined, name: string): boolean => {
  if (!request) return false;
  try {
    return new URL(request.url).searchParams.has(name);
  } catch (error) {
    console.error(error);
    return false;
  }
};

const hasVersion = (request: Request | undefined) => hasFlag(request, "v");

/**
 * A variant is a single HTML file, so nothing else of the project is served.
 * `_` marks metadata, a dot a hidden file.
 */
const isServable = (root: string, target: string): boolean =>
  path.extname(target).toLowerCase() === ".html" &&
  target.startsWith(root + path.sep) &&
  !path
    .relative(root, target)
    .split(path.sep)
    .some((part) => part.startsWith("_") || part.startsWith("."));

/** A sane pixel size asked for in the query, or nothing. */
const sizeHint = (
  request: Request | undefined,
  name: string,
): number | null => {
  if (!request) return null;
  try {
    const raw = new URL(request.url).searchParams.get(name);
    const value = Number(raw);
    return raw && Number.isFinite(value) && value > 0 && value <= 20000
      ? Math.round(value)
      : null;
  } catch (error) {
    console.error(error);
    return null;
  }
};

/**
 * Astro decodes the path with `decodeURI`, which leaves `%23` and the other
 * reserved characters encoded, so a file named `a#b.html` would never be
 * found. The name is decoded again from the address itself, one segment at a
 * time; a segment that decodes to a separator names no file.
 */
const requestedFile = (
  request: Request | undefined,
  slug: string,
  fallback: string | undefined,
): string | undefined => {
  if (!request) return fallback;
  const prefix = `/variant/${slug}/`;
  const pathname = new URL(request.url).pathname;
  if (!pathname.startsWith(prefix)) return fallback;
  try {
    const segments = pathname
      .slice(prefix.length)
      .split("/")
      .map((segment) => decodeURIComponent(segment));
    return segments.some((segment) => segment.includes("/"))
      ? undefined
      : segments.join("/");
  } catch (error) {
    console.error(`Could not decode the variant path ${pathname}:`, error);
    return undefined;
  }
};

/**
 * Variants are served from the projects directory rather than as static
 * assets, so the same files work in dev, in a production build, and when
 * `FIRECANVAS_PROJECTS_FOLDER` points that directory outside the app entirely.
 *
 * The body is read into memory rather than streamed: variants are single HTML
 * files, and letting the adapter own the response length avoids a truncated
 * body when the payload is re-encoded on the way out.
 */
export const GET: APIRoute = async ({ params, request }) => {
  const slug = params.slug;
  const file = slug ? requestedFile(request, slug, params.file) : params.file;
  if (
    !slug ||
    !file ||
    !isValidSlug(slug) ||
    file.includes("\0") ||
    hasWindowsColon(file)
  ) {
    return notFound();
  }

  const root = path.join(PROJECTS_DIR, slug);
  let full = path.resolve(root, file);

  /** Before the disk is touched: on Windows `\\host\share` names another machine. */
  if (!full.startsWith(root + path.sep)) return notFound();

  /**
   * Astro treats `/x.html` as an alias of `/x`, so a variant requested as
   * `hero.html` arrives here as `hero`. Restore the extension rather than
   * depend on that normalisation staying the way it is.
   */
  if (!path.extname(full) && existsSync(full + ".html")) {
    full += ".html";
  }

  /**
   * `_` marks metadata. The check runs after resolving so that a path like
   * `sub/../_project.json` cannot slip past it.
   */
  if (!isServable(root, full)) return notFound();

  try {
    /**
     * The same check on what the path really names: a link can lead out of the
     * project, and a Windows short name such as `ENVLOC~1` hides the real one.
     */
    const [real, realRoot] = await Promise.all([
      realpath(full),
      realpath(root),
    ]);
    if (!isServable(realRoot, real)) return notFound();

    const stats = await stat(full);
    if (!stats.isFile()) return notFound();

    /**
     * `no-cache` keeps the browser asking before it reuses a variant, but lets
     * it keep the copy - so a revisit costs a validation rather than a full
     * download of every preview on the page.
     *
     * A `v` holding the file's mtime is the exception: that URL stops being
     * valid the moment the file changes, so it can be kept without asking and
     * a page full of previews comes back without a request per frame.
     */
    const download = hasFlag(request, "download");
    const versioned = !download && hasVersion(request);

    /**
     * A caller that renders this outside a window of its own can say what size
     * to read `vh` and `vw` against, and gets them back as plain pixels.
     *
     * The card on the project list does exactly that: it photographs the frame
     * by lifting the document out of it, and once a document is out of its
     * frame there is no window left for those units to mean anything against -
     * they would quietly fall back to the size of the page doing the lifting,
     * and a hero asked to fill the window would come out the wrong height. The
     * file on disk is untouched; only this response carries the substitution.
     */
    const vw = download ? null : sizeHint(request, "vw");
    const vh = download ? null : sizeHint(request, "vh");
    const fixed = vw !== null && vh !== null;

    const etag = `W/"${stats.size.toString(16)}-${Math.trunc(stats.mtimeMs).toString(16)}${fixed ? `-${vw}x${vh}` : ""}"`;
    const headers: Record<string, string> = {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": versioned
        ? "public, max-age=31536000, immutable"
        : "no-cache",
      ETag: etag,
    };
    /** Handing the file over rather than rendering it in place. */
    if (download) {
      const name = path.basename(full);
      const plain = name.replace(/[^\w.-]+/g, "_");
      headers["Content-Disposition"] =
        `attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(name)}`;
    }

    if (request?.headers?.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers });
    }

    if (fixed) {
      const html = await readFile(full, "utf8");
      return new Response(resolveViewportUnits(html, vw, vh), { headers });
    }
    return new Response(await readFile(full), { headers });
  } catch (error) {
    if (!isMissing(error)) console.error(error);
    return notFound();
  }
};

export const ALL = methodNotAllowed(["GET"], GET);
