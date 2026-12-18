import type { ProjectLayout, ProjectPages } from "@/utils/project-meta";

export interface ProjectData {
  slug: string;
  projectName: string;
  layout: ProjectLayout;
  page: string;
  pages: ProjectPages;
  pageDir: string;
  pageVariants: number;
  /** Page heights the project keeps, by file name, measured at the width shown now. */
  heights: Record<string, number>;
  isMobile: boolean;
  refHeight: number;
  projectDir: string;
  trashDir: string;
  initialView: { scale: number; x: number; y: number };
  vh: number;
  vw: number;
  allVariantsAlwaysLoaded: boolean;
}

/**
 * Every caller gets its own copy, as each inline script once did: the page
 * script edits its list of pages while the canvas keeps the one it loaded.
 */
export const readProjectData = (): ProjectData => {
  const holder = document.querySelector<HTMLElement>("[data-project]");
  return JSON.parse((holder && holder.dataset.project) || "{}") as ProjectData;
};

/** Shared between the page script and the canvas: a navigation under way and a reordered list of pages. */
export const canvasShared: {
  leaving: boolean;
  pages: ProjectPages | undefined;
} = {
  leaving: false,
  pages: undefined,
};
