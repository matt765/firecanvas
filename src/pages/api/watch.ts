import type { APIRoute } from "astro";

import { methodNotAllowed, SERVER_ERROR_MESSAGE } from "@/utils/http";
import { listNotes } from "@/utils/notes";
import {
  getProjectMeta,
  getProjectsWithCounts,
  isValidSlug,
  listVariantsWithMtime,
  readPages,
  resolvePage,
} from "@/utils/projects";
import { subscribe, subscribeNotes } from "@/utils/watcher";

const HEARTBEAT_MS = 30000;

/**
 * A page that is no longer shown - removed, or pages turned off - has no
 * variants here; `pages` is what tells the canvas where to go instead. The
 * meta is read the way the project's page reads it, so the `layout` an open
 * tab compares with its own always agrees until the project really changes.
 */
const snapshot = async (
  slug: string | null,
  page: string,
): Promise<unknown> => {
  if (!slug) return { projects: await getProjectsWithCounts() };
  const meta = await getProjectMeta(slug);
  const pages = readPages(meta);
  const shown = await resolvePage(slug, page);
  const variants =
    shown === null ? [] : await listVariantsWithMtime(slug, shown);
  return { slug, page, pages, layout: meta?.layout, variants };
};

/** The root page's notes carry no `page`, so they read as they always have. */
const notesSnapshot = async (slug: string, page: string): Promise<unknown> => {
  const scope = page ? { slug, page } : { slug };
  try {
    return { ...scope, notes: (await listNotes(slug, undefined, page)) ?? [] };
  } catch (error) {
    console.error(`Could not read the notes of ${slug}:`, error);
    return { ...scope, error: SERVER_ERROR_MESSAGE };
  }
};

export const GET: APIRoute = async ({ request, url }) => {
  const slug = url.searchParams.get("slug");
  if (slug !== null && !isValidSlug(slug)) {
    return new Response("Invalid slug", { status: 400 });
  }
  /** Only means something next to a slug: the page of it this canvas shows. */
  const page = (slug !== null && url.searchParams.get("page")) || "";
  if (page && !isValidSlug(page)) {
    return new Response("Invalid page", { status: 400 });
  }
  if (slug !== null && !(await getProjectMeta(slug))) {
    return new Response("Project not found", { status: 404 });
  }

  const encoder = new TextEncoder();
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  let unsubscribe: (() => void) | null = null;
  let unsubscribeNotes: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const cleanup = () => {
    if (!controller) return;
    const active = controller;
    controller = null;
    unsubscribe?.();
    unsubscribe = null;
    unsubscribeNotes?.();
    unsubscribeNotes = null;
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
    try {
      active.close();
    } catch {
      return;
    }
  };

  const write = (chunk: string) => {
    if (!controller) return;
    try {
      controller.enqueue(encoder.encode(chunk));
    } catch {
      cleanup();
    }
  };

  const send = (event: string, data: unknown) =>
    write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

  const stream = new ReadableStream<Uint8Array>({
    async start(source) {
      controller = source;
      send("state", await snapshot(slug, page));
      /** The client may have left during the snapshot; `cleanup` has run by then. */
      if (!controller) return;
      unsubscribe = subscribe(async (changed) => {
        if (slug !== null && changed !== null && changed !== slug) return;
        send("state", await snapshot(slug, page));
      });
      if (slug !== null) {
        unsubscribeNotes = subscribeNotes(async (changed, changedPage) => {
          if (changed !== slug || changedPage !== page) return;
          send("notes", await notesSnapshot(slug, page));
        });
      }
      heartbeat = setInterval(() => write(": ping\n\n"), HEARTBEAT_MS);
    },
    cancel() {
      cleanup();
    },
  });

  request.signal.addEventListener("abort", cleanup);
  if (request.signal.aborted) cleanup();

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Encoding": "none",
    },
  });
};

export const ALL = methodNotAllowed(["GET"], GET);
