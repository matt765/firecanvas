import { spawn } from "node:child_process";
import type { Readable, Writable } from "node:stream";

type Message = Record<string, unknown>;
type Listener = (params: Message, sessionId?: string) => void;

export type CdpClient = {
  send: <T = Message>(
    method: string,
    params?: Message,
    sessionId?: string,
  ) => Promise<T>;
  on: (method: string, listener: Listener) => void;
  /** Rejects when the browser goes away, so a wait on an event cannot hang. */
  closed: Promise<never>;
};

export type PageSize = {
  width: number;
  /** The window the page is laid out in, which is what `vh` and `100%` see. */
  screen: number;
  /** The height of the finished picture. */
  height: number;
  scale: number;
};

/** How long a closing browser gets before it is killed. */
const CLOSE_TIMEOUT_MS = 3000;

/** Long enough for an image to start loading once it comes into view. */
const SETTLE_MS = 300;

/** A slow image must not cost the picture the rest of the page. */
const IMAGE_TIMEOUT_MS = 5000;

/** Time for transitions set off by coming into view to finish. */
const REVEAL_MS = 1000;

const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms).unref();
  });

/**
 * Runs in the page. Resolves when its fonts are in and the images it started
 * are done, each of them allowed to fail.
 */
const pageSettled = (extraMs: number): string => `(async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  await wait(${SETTLE_MS});
  const images = [...document.images]
    .filter((image) => !image.complete)
    .map((image) => new Promise((done) => {
      image.addEventListener("load", done, { once: true });
      image.addEventListener("error", done, { once: true });
    }));
  await Promise.race([
    Promise.all([document.fonts.ready, ...images]),
    wait(${IMAGE_TIMEOUT_MS}),
  ]);
  await wait(${extraMs});
})()`;

/**
 * Speaks the DevTools protocol over the browser's debugging pipe: one JSON
 * message per NUL-terminated frame. A pipe rather than a port, because a port
 * could be reached by anything else on the machine, the rendered page included.
 */
export const createCdpClient = (
  toBrowser: Writable,
  fromBrowser: Readable,
): CdpClient => {
  const pending = new Map<
    number,
    { resolve: (result: never) => void; reject: (error: Error) => void }
  >();
  const listeners = new Map<string, Listener[]>();
  const chunks: Buffer[] = [];
  let lastId = 0;
  let gone: Error | null = null;
  let markClosed: (error: Error) => void = () => {};

  const closed = new Promise<never>((_, reject) => {
    markClosed = reject;
  });
  closed.catch(() => {});

  const close = (error: Error) => {
    if (gone) return;
    gone = error;
    for (const call of pending.values()) call.reject(error);
    pending.clear();
    markClosed(error);
  };

  const receive = (frame: string) => {
    const message = JSON.parse(frame) as {
      id?: number;
      result?: never;
      error?: { message: string };
      method?: string;
      params?: Message;
      sessionId?: string;
    };
    if (message.id === undefined) {
      for (const listener of listeners.get(message.method ?? "") ?? []) {
        listener(message.params ?? {}, message.sessionId);
      }
      return;
    }
    const call = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) call?.reject(new Error(message.error.message));
    else call?.resolve(message.result as never);
  };

  fromBrowser.on("data", (chunk: Buffer) => {
    let start = 0;
    let end = chunk.indexOf(0);
    while (end !== -1) {
      chunks.push(chunk.subarray(start, end));
      try {
        receive(Buffer.concat(chunks).toString("utf8"));
      } catch (error) {
        console.error("Could not read a message from the browser:", error);
      }
      chunks.length = 0;
      start = end + 1;
      end = chunk.indexOf(0, start);
    }
    if (start < chunk.length) chunks.push(chunk.subarray(start));
  });

  const onGone = () => {
    close(new Error("The browser closed"));
  };
  fromBrowser.on("end", onGone);
  fromBrowser.on("close", onGone);
  fromBrowser.on("error", close);
  toBrowser.on("error", close);

  return {
    closed,
    on: (method, listener) => {
      listeners.set(method, [...(listeners.get(method) ?? []), listener]);
    },
    send: <T = Message>(
      method: string,
      params: Message = {},
      sessionId?: string,
    ): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        if (gone) {
          reject(gone);
          return;
        }
        const id = ++lastId;
        pending.set(id, {
          resolve: resolve as (result: never) => void,
          reject,
        });
        toBrowser.write(
          `${JSON.stringify({ id, method, params, sessionId })}\0`,
        );
      }),
  };
};

/**
 * Lays the page out at the width and screen height it was designed for, then
 * photographs all of it past the bottom of that window.
 *
 * In between the window is tall for a moment, and only then: a window of one
 * screen would never load a `loading="lazy"` image or run a scroll observer
 * further down, and they are in the picture. It goes back before the shot, so
 * what depends on the height of the window is measured against the screen.
 */
export const capturePage = async (
  client: CdpClient,
  pageUrl: string,
  { width, screen, height, scale }: PageSize,
): Promise<Uint8Array<ArrayBuffer>> => {
  const { targetId } = await client.send<{ targetId: string }>(
    "Target.createTarget",
    { url: "about:blank" },
  );
  const { sessionId } = await client.send<{ sessionId: string }>(
    "Target.attachToTarget",
    { targetId, flatten: true },
  );
  const call = <T = Message>(method: string, params?: Message) =>
    client.send<T>(method, params, sessionId);
  const resize = (windowHeight: number) =>
    call("Emulation.setDeviceMetricsOverride", {
      width,
      height: windowHeight,
      deviceScaleFactor: scale,
      mobile: false,
    });
  const settled = (extraMs: number) =>
    call("Runtime.evaluate", {
      expression: pageSettled(extraMs),
      awaitPromise: true,
    });

  client.on("Page.javascriptDialogOpening", () => {
    call("Page.handleJavaScriptDialog", { accept: true }).catch(
      (error: unknown) => {
        console.error("Could not dismiss a dialog of the page:", error);
      },
    );
  });
  const loaded = new Promise<void>((resolve) => {
    client.on("Page.loadEventFired", () => {
      resolve();
    });
  });

  await resize(screen);
  await call("Page.enable");
  const { errorText } = await call<{ errorText?: string }>("Page.navigate", {
    url: pageUrl,
  });
  if (errorText) throw new Error(errorText);
  await Promise.race([loaded, client.closed]);

  await resize(height);
  await settled(REVEAL_MS);
  await resize(screen);
  await settled(0);

  const { data } = await call<{ data: string }>("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width, height, scale: 1 },
  });
  return new Uint8Array(Buffer.from(data, "base64"));
};

/**
 * Starts a browser for one picture and always ends it. It is asked to close
 * first: a killed browser leaves its helpers running for a moment, and they
 * hold the files of the profile the caller is about to remove.
 */
export const captureWithBrowser = async (
  browser: string,
  flags: string[],
  pageUrl: string,
  size: PageSize,
  { timeoutMs, signal }: { timeoutMs: number; signal?: AbortSignal },
): Promise<Uint8Array<ArrayBuffer>> => {
  const timeout = AbortSignal.timeout(timeoutMs);
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;

  const child = spawn(
    browser,
    [...flags, "--remote-debugging-pipe", "about:blank"],
    {
      stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
      windowsHide: true,
    },
  );
  const exited = new Promise<void>((resolve) => {
    child.once("close", () => resolve());
  });
  const failed = new Promise<never>((_, reject) => {
    child.once("error", reject);
    stop.addEventListener(
      "abort",
      () => {
        reject(stop.reason as Error);
      },
      { once: true },
    );
  });

  const client = createCdpClient(
    child.stdio[3] as Writable,
    child.stdio[4] as Readable,
  );

  try {
    return await Promise.race([
      capturePage(client, pageUrl, size),
      client.closed,
      failed,
    ]);
  } finally {
    await Promise.race([
      client.send("Browser.close").catch((error: unknown) => {
        console.error("Could not close the browser:", error);
      }),
      delay(CLOSE_TIMEOUT_MS),
    ]);
    await Promise.race([exited, delay(CLOSE_TIMEOUT_MS)]);
    if (child.exitCode === null) child.kill();
    await Promise.race([exited, delay(CLOSE_TIMEOUT_MS)]);
  }
};
