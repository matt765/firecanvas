import type { IndexEntry } from "@/utils/project-index";

export type ProjectItem = HTMLLIElement & {
  dataset: DOMStringMap & {
    slug: string;
    name: string;
    count: string;
    storedCount: string;
    updated: string;
    created: string;
    path?: string;
    layout?: string;
    pages?: string;
    device?: string;
  };
};

/** The choices of the cards-per-row select; the default is the widest grid of old. */
export const CARDS_PER_ROW = [2, 3, 4, 5];
export const DEFAULT_CARDS_PER_ROW = 4;

/** A full page ends on a full row. */
export const pageSizeFor = (perRow: number) => {
  return perRow % 2 === 0 ? 32 : 30;
};

/** What the parts of the project list share and reassign. */
export interface HomeState {
  page: number;
  pageSize: number;
  paginated: boolean;
  perRow: number;
  customOrder: string[];
  sending: boolean;
}

export type ProjectSummary = Pick<
  IndexEntry,
  | "slug"
  | "name"
  | "layout"
  | "firstVariant"
  | "firstVariantMtime"
  | "firstVariantWidth"
  | "variantCount"
  | "storedVariantCount"
  | "updatedAt"
  | "pageCount"
>;
