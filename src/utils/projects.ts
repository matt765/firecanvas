export {
  changeMeta,
  createProject,
  type CreateProjectInput,
  deleteProject,
  deleteVariant,
  duplicateProject,
  duplicateVariant,
  renameProject,
  renameVariant,
  setProjectLayout,
} from "@/utils/project-actions";
export { PROJECT_FILE } from "@/utils/project-file";
export { getProjectsWithCounts, type IndexEntry } from "@/utils/project-index";
export {
  checkMetaReadable,
  ConflictError,
  DEFAULT_ROOT_NAME,
  isValidSlug,
  isValidVariantFile,
  pageFullPath,
  pagePath,
  projectFullPath,
  type ProjectKind,
  type ProjectLayout,
  type ProjectMeta,
  type ProjectPage,
  type ProjectPages,
  projectRelativePath,
  PROJECTS_DIR,
  readPages,
  readProjectMeta,
  registeredPages,
  resolvePage,
  shownPages,
  variantDir,
  withDefaultLayout,
} from "@/utils/project-meta";
export { listVariants, setVariantOrder } from "@/utils/project-order";
export {
  coverStamp,
  defaultViewport,
  getProjectMeta,
  listVariantsWithMtime,
  parseViewport,
  type ProjectCover,
  projectCover,
  readVariantHtml,
  setProjectWidth,
  type VariantInfo,
  type VariantViewport,
} from "@/utils/project-variants";
export {
  MAX_WIDTH,
  MIN_WIDTH,
  readVariantWidths,
  recordHeights,
  setVariantWidth,
} from "@/utils/project-widths";
export { writeJson } from "@/utils/project-writes";

/** Re-exported so server callers keep one import for everything variant-shaped. */
export { resolveViewportUnits } from "@/utils/viewport-units";
