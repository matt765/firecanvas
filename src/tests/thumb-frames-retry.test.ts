import { describe, expect, it } from "vitest";

import { createThumbFrames } from "@/scripts/home/thumb-frames";

const frameIn = (variant?: string) => {
  return {
    src: "",
    closest: () => {
      return { dataset: { variant } };
    },
  };
};

describe("retryFrames", () => {
  it("points only the frames that never loaded back at their variant", () => {
    const stuck = frameIn("/variant/shop/a.html?v=1");
    const loaded = frameIn("/variant/shop/b.html?v=1");
    const list = {
      dataset: {},
      querySelectorAll: (selector: string) => {
        return selector === ".thumb iframe:not([data-loaded])" ? [stuck] : [];
      },
    } as unknown as HTMLElement;

    createThumbFrames(list).retryFrames();

    expect(stuck.src).toBe("/variant/shop/a.html?v=1");
    expect(loaded.src).toBe("");
  });

  it("leaves a frame alone when its card has no variant", () => {
    const stuck = frameIn();
    const list = {
      dataset: {},
      querySelectorAll: (selector: string) => {
        return selector.includes(":not") ? [stuck] : [];
      },
    } as unknown as HTMLElement;

    createThumbFrames(list).retryFrames();

    expect(stuck.src).toBe("");
  });
});
