import { PassThrough } from "node:stream";

import { describe, expect, it } from "vitest";

import {
  capturePage,
  captureWithBrowser,
  createCdpClient,
} from "@/utils/cdp-client";

type Sent = {
  id: number;
  method: string;
  params: Record<string, unknown>;
  sessionId?: string;
};

/** A browser on the far end of the pipe: `answer` decides each reply. */
const fakeBrowser = (
  answer: (message: Sent, emit: (data: object) => void) => object | null,
) => {
  const toBrowser = new PassThrough();
  const fromBrowser = new PassThrough();
  const sent: Sent[] = [];
  const emit = (data: object) => {
    fromBrowser.write(`${JSON.stringify(data)}\0`);
  };
  let pending = "";

  toBrowser.on("data", (chunk: Buffer) => {
    pending += chunk.toString("utf8");
    const parts = pending.split("\0");
    pending = parts.pop() ?? "";
    for (const part of parts) {
      const message = JSON.parse(part) as Sent;
      sent.push(message);
      const result = answer(message, emit);
      if (result) emit({ id: message.id, result });
    }
  });

  return {
    sent,
    fromBrowser,
    client: createCdpClient(toBrowser, fromBrowser),
  };
};

const SIZE = { width: 393, screen: 852, height: 2400, scale: 1 };

/** Answers like a page that loads straight away. */
const page = (message: Sent, emit: (data: object) => void): object => {
  if (message.method === "Target.createTarget") return { targetId: "T" };
  if (message.method === "Target.attachToTarget") return { sessionId: "S" };
  if (message.method === "Page.captureScreenshot") {
    return { data: Buffer.from([7, 8, 9]).toString("base64") };
  }
  if (message.method === "Page.navigate") {
    setTimeout(() => {
      emit({ method: "Page.loadEventFired", params: {}, sessionId: "S" });
    }, 0);
    return { frameId: "F" };
  }
  return {};
};

describe("the pipe to the browser", () => {
  it("puts together a reply that arrives in pieces, next to another one", async () => {
    const { client, fromBrowser } = fakeBrowser(() => null);
    const first = client.send("One.first");
    const second = client.send("Two.second");

    const both = Buffer.from(
      `{"id":1,"result":{"a":"żółw"}}\0{"id":2,"result":{"b":2}}\0`,
    );
    fromBrowser.write(both.subarray(0, 21));
    fromBrowser.write(both.subarray(21));

    await expect(first).resolves.toEqual({ a: "żółw" });
    await expect(second).resolves.toEqual({ b: 2 });
  });

  it("rejects a call the browser refuses", async () => {
    const { client } = fakeBrowser((message, emit) => {
      emit({ id: message.id, error: { code: -32000, message: "nope" } });
      return null;
    });

    await expect(client.send("Bad.call")).rejects.toThrow("nope");
  });

  it("rejects what is still waiting when the browser goes away", async () => {
    const { client, fromBrowser } = fakeBrowser(() => null);
    const waiting = client.send("Never.answered");

    fromBrowser.end();

    await expect(waiting).rejects.toThrow("The browser closed");
    await expect(client.closed).rejects.toThrow("The browser closed");
  });
});

describe("capturing a page", () => {
  it("opens the tall window only between two layouts at the screen height", async () => {
    const { client, sent } = fakeBrowser(page);

    const bytes = await capturePage(client, "http://localhost/a", SIZE);

    expect([...bytes]).toEqual([7, 8, 9]);
    const heights = sent
      .filter(({ method }) => method === "Emulation.setDeviceMetricsOverride")
      .map(({ params }) => params.height);
    expect(heights).toEqual([852, 2400, 852]);
    expect(
      sent.find(({ method }) => method === "Emulation.setDeviceMetricsOverride")
        ?.params,
    ).toEqual({ width: 393, height: 852, deviceScaleFactor: 1, mobile: false });
  });

  it("asks for the whole page, past the bottom of the window", async () => {
    const { client, sent } = fakeBrowser(page);

    await capturePage(client, "http://localhost/a", SIZE);

    const shot = sent.find(({ method }) => method === "Page.captureScreenshot");
    expect(shot?.sessionId).toBe("S");
    expect(shot?.params).toEqual({
      format: "png",
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: 393, height: 2400, scale: 1 },
    });
  });

  it("dismisses a dialog, which would otherwise hold the page forever", async () => {
    const { client, sent } = fakeBrowser((message, emit) => {
      if (message.method === "Page.enable") {
        emit({
          method: "Page.javascriptDialogOpening",
          params: {},
          sessionId: "S",
        });
      }
      return page(message, emit);
    });

    await capturePage(client, "http://localhost/a", SIZE);

    expect(
      sent.find(({ method }) => method === "Page.handleJavaScriptDialog")
        ?.params,
    ).toEqual({ accept: true });
  });

  it("fails when the page cannot be reached", async () => {
    const { client } = fakeBrowser((message, emit) =>
      message.method === "Page.navigate"
        ? { errorText: "net::ERR_CONNECTION_REFUSED" }
        : page(message, emit),
    );

    await expect(
      capturePage(client, "http://localhost/a", SIZE),
    ).rejects.toThrow("net::ERR_CONNECTION_REFUSED");
  });
});

describe("starting the browser", () => {
  it("fails without taking the server down when the browser is missing", async () => {
    await expect(
      captureWithBrowser(
        "firecanvas-no-such-browser",
        [],
        "http://localhost/a",
        SIZE,
        { timeoutMs: 2000 },
      ),
    ).rejects.toThrow();
  });
});
