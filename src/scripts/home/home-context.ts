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

/**
 * The page sizes offered, counted in rows so a full page always ends on a full
 * row. Every default row count below is among them.
 */
export const ROWS_PER_PAGE = [4, 6, 8, 10, 12, 16];

/** A full page ends on a full row; without a choice, about thirty cards. */
export const defaultRowsFor = (perRow: number) => {
  return (perRow % 2 === 0 ? 32 : 30) / perRow;
};

export const pageSizeFor = (perRow: number, rows: number | null = null) => {
  return perRow * (rows ?? defaultRowsFor(perRow));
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
