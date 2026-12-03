import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const apiFetch = vi.fn();
const toast = vi.fn();
let menuClick: ((event: unknown) => void) | undefined;

vi.mock("@/scripts/common/api", () => ({ apiFetch }));
vi.mock("@/scripts/canvas/project-data", () => ({
  canvasShared: {},
  readProjectData: () => ({ slug: "demo", page: "" }),
}));
vi.mock("@/scripts/canvas/canvas-dom", () => ({
  stage: { querySelectorAll: () => [] },
  wrap: {},
}));
vi.mock("@/scripts/canvas/frames", () => ({
  loadVariant: vi.fn(),
  updateVariantSize: vi.fn(),
}));
vi.mock("@/scripts/canvas/menus", () => ({
  openMenu: vi.fn(),
  reopening: () => false,
  widthMenu: {
    addEventListener: (_name: string, listener: (event: unknown) => void) => {
      menuClick = listener;
    },
    hidePopover: vi.fn(),
    querySelectorAll: () => [],
  },
}));
vi.mock("@/scripts/canvas/tile-layout", () => ({
  nodeFor: () => null,
  saveView: vi.fn(),
  scheduleLayout: vi.fn(),
  startLayout: vi.fn(),
  view: { free: false, places: {} },
}));
vi.mock("@/scripts/canvas/transform", () => ({ scale: 1 }));

let saveProjectWidth!: (width: number) => Promise<boolean>;
let openWidthMenu!: (host: HTMLElement, button: HTMLElement) => void;
let initWidthChoices!: () => void;
let saveOrder!: () => void;

const failed = (status: number, body: string) =>
  new Response(body || null, { status });

const pickWidth = (width: string) => {
  const host = {
    dataset: { file: "a.html", width: "1440" },
    isConnected: true,
    style: { setProperty: vi.fn() },
  } as unknown as HTMLElement;
  openWidthMenu(host, {} as HTMLElement);
  menuClick?.({
    target: { closest: () => ({ dataset: { width } }) },
  });
};

beforeAll(async () => {
  vi.stubGlobal("window", { fcToast: toast });
  vi.stubGlobal("document", { getElementById: () => null });
  ({ saveProjectWidth, openWidthMenu, initWidthChoices } =
    await import("@/scripts/canvas/widths"));
  ({ saveOrder } = await import("@/scripts/canvas/order"));
  initWidthChoices();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

beforeEach(() => {
  apiFetch.mockReset();
  toast.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const IN_USE =
  "The project's _widths.json is in use by another program, so it could not be saved.";

describe("a refused save of a width or an order", () => {
  it("shows the reason the server gave for the width of every variant", async () => {
    apiFetch.mockResolvedValue(failed(409, IN_USE));
    expect(await saveProjectWidth(800)).toBe(false);
    expect(toast).toHaveBeenCalledWith(IN_USE, "error");
  });

  it("shows the generic message when the server gave no reason", async () => {
    apiFetch.mockResolvedValue(failed(500, ""));
    expect(await saveProjectWidth(800)).toBe(false);
    expect(toast).toHaveBeenCalledWith("The widths were not saved", "error");
  });

  it("shows the generic message when the server could not be reached", async () => {
    apiFetch.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await saveProjectWidth(800)).toBe(false);
    expect(toast).toHaveBeenCalledWith("The widths were not saved", "error");
  });

  it("shows the reason the server gave for the width of one variant", async () => {
    apiFetch.mockResolvedValue(failed(409, IN_USE));
    pickWidth("800");
    await vi.waitFor(() => {
      expect(toast).toHaveBeenCalledWith(IN_USE, "error");
    });
  });

  it("shows the generic message for one variant when the server gave no reason", async () => {
    apiFetch.mockResolvedValue(failed(500, ""));
    pickWidth("800");
    await vi.waitFor(() => {
      expect(toast).toHaveBeenCalledWith(
        "The new width was not saved",
        "error",
      );
    });
  });

  it("shows the generic message when the server failed unexpectedly", async () => {
    apiFetch.mockResolvedValue(failed(500, "Something went wrong"));
    expect(await saveProjectWidth(800)).toBe(false);
    expect(toast).toHaveBeenCalledWith("The widths were not saved", "error");
  });

  it("shows the generic message for one variant when the server failed unexpectedly", async () => {
    apiFetch.mockResolvedValue(failed(500, "Something went wrong"));
    pickWidth("800");
    await vi.waitFor(() => {
      expect(toast).toHaveBeenCalledWith(
        "The new width was not saved",
        "error",
      );
    });
  });

  it("shows the generic message for the order when the server failed unexpectedly", async () => {
    apiFetch.mockResolvedValue(failed(500, "Something went wrong"));
    saveOrder();
    await vi.waitFor(() => {
      expect(toast).toHaveBeenCalledWith(
        "The new order was not saved",
        "error",
      );
    });
  });

  it("shows the reason the server gave for the order", async () => {
    const reason = "The project's _order.json could not be read.";
    apiFetch.mockResolvedValue(failed(409, reason));
    saveOrder();
    await vi.waitFor(() => {
      expect(toast).toHaveBeenCalledWith(reason, "error");
    });
  });

  it("shows the generic message for the order when the server gave no reason", async () => {
    apiFetch.mockResolvedValue(failed(500, ""));
    saveOrder();
    await vi.waitFor(() => {
      expect(toast).toHaveBeenCalledWith(
        "The new order was not saved",
        "error",
      );
    });
  });
});
