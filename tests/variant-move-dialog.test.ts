import { readFileSync } from "node:fs";

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { FcDialogOptions } from "@/scripts/common/global-api";

const pages = vi.hoisted(() => ({
  list: [] as { dir: string; name: string }[],
}));
const apiFetchOnce = vi.hoisted(() => vi.fn());

vi.mock("@/scripts/canvas/canvas-dom", () => ({ stage: null }));
vi.mock("@/scripts/canvas/frames", () => ({ heights: {}, SIZE_KEY: "size" }));
vi.mock("@/scripts/canvas/menus", () => ({
  closeVariantMenu: vi.fn(),
  menuFile: null,
  otherPages: () => pages.list,
  syncMenuActions: vi.fn(),
  variantMenu: null,
}));
vi.mock("@/scripts/canvas/order", () => ({
  moveTo: vi.fn(),
  order: [],
  saveOrder: vi.fn(),
}));
vi.mock("@/scripts/canvas/project-data", () => ({
  canvasShared: { leaving: false },
  readProjectData: () => ({ slug: "demo", page: "about", pageDir: "" }),
}));
vi.mock("@/scripts/canvas/tile-layout", () => ({
  nodeFor: vi.fn(),
  saveView: vi.fn(),
  scheduleLayout: vi.fn(),
  spacing: () => ({ gap: 0 }),
  view: { places: {}, free: false },
}));
vi.mock("@/scripts/canvas/viewer", () => ({ openViewer: vi.fn() }));
vi.mock("@/scripts/canvas/widths", () => ({ variantWidth: vi.fn() }));
vi.mock("@/scripts/common/api", () => ({
  API_TIMEOUT_MS: 1,
  apiErrorMessage: () => "failed",
  apiFetchOnce: apiFetchOnce,
  LONG_API_TIMEOUT_MS: 1,
}));

const open = vi.fn<(config: FcDialogOptions) => Promise<boolean>>(() =>
  Promise.resolve(false),
);

vi.stubGlobal("window", { fcDialog: { open: open } });
vi.stubGlobal("localStorage", { setItem: vi.fn() });

const { moveVariantToPage } = await import("@/scripts/canvas/variant-actions");

const sentBody = () => {
  const init = apiFetchOnce.mock.calls[0][1] as RequestInit;
  return JSON.parse(init.body as string) as { to: string };
};

describe("Move to page with several pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pages.list = [
      { dir: "", name: "Home" },
      { dir: "pricing", name: "Pricing" },
    ];
    apiFetchOnce.mockResolvedValue(new Response("{}", { status: 200 }));
  });

  it("offers the other pages as choices instead of a typed name", () => {
    moveVariantToPage("a.html", () => false);

    const config = open.mock.calls[0][0];
    expect(config.choices).toEqual([
      { value: "", label: "Home" },
      { value: "pricing", label: "Pricing" },
    ]);
    expect(config.label).toBe("Page");
    expect(config.value).toBe("");
  });

  it("moves to the root page, whose folder is empty", async () => {
    moveVariantToPage("a.html", () => false);
    const config = open.mock.calls[0][0];

    const confirm = config.onConfirm as NonNullable<
      FcDialogOptions["onConfirm"]
    >;
    expect(await confirm("")).toBeUndefined();
    expect(sentBody()).toEqual({ to: "" });
  });

  it("moves to the chosen subpage", async () => {
    moveVariantToPage("a.html", () => false);
    const config = open.mock.calls[0][0];

    const confirm = config.onConfirm as NonNullable<
      FcDialogOptions["onConfirm"]
    >;
    expect(await confirm("pricing")).toBeUndefined();
    expect(sentBody()).toEqual({ to: "pricing" });
  });

  it("keeps the single question when only one page is left", () => {
    pages.list = [{ dir: "", name: "Home" }];
    moveVariantToPage("a.html", () => false);

    const config = open.mock.calls[0][0];
    expect(config.choices).toBeUndefined();
    expect(config.label).toBeUndefined();
  });
});

describe("the dialog markup", () => {
  it("has a select beside the text field", () => {
    const source = readFileSync(
      "src/components/dialogs/PromptDialog.astro",
      "utf8",
    );
    expect(source).toContain('id="fc-dialog-select"');
  });
});
