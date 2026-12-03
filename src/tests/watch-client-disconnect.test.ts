import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { makeProject, projectMeta, useTempProjects, waitFor } from "./helpers";

const live = vi.hoisted(() => ({ subscribed: 0, active: 0 }));

vi.mock("@/utils/watcher", () => {
  const subscribe = () => {
    live.subscribed++;
    live.active++;
    return () => {
      live.active--;
    };
  };
  return { subscribe, subscribeNotes: subscribe };
});

type WatchRoute = (context: {
  request: Request;
  url: URL;
}) => Promise<Response>;

let cleanup!: () => Promise<void>;
let watchRoute!: WatchRoute;

const url = new URL("http://localhost/api/watch?slug=live");

beforeAll(async () => {
  const temp = await useTempProjects();
  cleanup = temp.cleanup;
  makeProject(temp.dir, "live", projectMeta("live"));
  watchRoute = (await import("@/pages/api/watch")).GET as unknown as WatchRoute;
});

afterAll(() => cleanup());

beforeEach(() => {
  live.subscribed = 0;
  live.active = 0;
});

describe("a client of the watch stream", () => {
  it("keeps the subscription of a client that stays, until it leaves", async () => {
    const abort = new AbortController();

    await watchRoute({
      request: new Request(url, { signal: abort.signal }),
      url,
    });
    expect(await waitFor(() => live.active === 2)).toBe(true);

    abort.abort();
    expect(live.active).toBe(0);
  });
});
