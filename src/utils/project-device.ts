import { type ProjectMeta, shownPages } from "@/utils/project-meta";
import { listVariantsWithMtime } from "@/utils/project-variants";

export type ProjectDevice = "mobile" | "tablet" | "desktop" | "mixed" | "none";

/**
 * Phones stay under 600px, tablets up to the 13" iPad's 1024px and a little
 * past it, and from 1200px a variant is a laptop or desktop page.
 */
const deviceOf = (width: number): ProjectDevice =>
  width < 600 ? "mobile" : width < 1200 ? "tablet" : "desktop";

/** Ranks for sorting, from the smallest screen up; a mix goes last. */
export const DEVICE_RANK: Record<ProjectDevice, number> = {
  none: 0,
  mobile: 1,
  tablet: 2,
  desktop: 3,
  mixed: 4,
};

/**
 * The device most of the project's variants are made for, at the width the
 * canvas shows them. Only a share above half names one; anything less is a
 * mix.
 */
export const projectDevice = async (
  meta: ProjectMeta,
): Promise<ProjectDevice> => {
  const counts: Record<string, number> = {};
  let total = 0;
  for (const page of shownPages(meta)) {
    for (const info of await listVariantsWithMtime(meta.slug, page)) {
      const device = deviceOf(info.widthOverride ?? info.width);
      counts[device] = (counts[device] ?? 0) + 1;
      total++;
    }
  }
  if (total === 0) return "none";
  const top = (Object.keys(counts) as ProjectDevice[]).find(
    (device) => counts[device] * 2 > total,
  );
  return top ?? "mixed";
};
