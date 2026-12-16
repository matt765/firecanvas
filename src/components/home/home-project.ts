import type { getProjectsWithCounts } from "@/utils/projects";

export type HomeProject = Awaited<
  ReturnType<typeof getProjectsWithCounts>
>[number] & {
  hasThumb: boolean;
  styledByScript: boolean;
};
