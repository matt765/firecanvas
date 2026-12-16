import type { ProjectDevice } from "@/utils/project-device";
import type { getProjectsWithCounts } from "@/utils/projects";

export type HomeProject = Awaited<
  ReturnType<typeof getProjectsWithCounts>
>[number] & {
  hasThumb: boolean;
  styledByScript: boolean;
  device: ProjectDevice;
};
