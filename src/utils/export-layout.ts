import { config } from "@/utils/load-config";
import type { VariantInfo } from "@/utils/projects";

/** Matches the canvas: the spacing between tiles and the pad around them. */
export const EXPORT_GAP = 100;
/** The label above a frame, so a tile's box is taller than its variant. */
export const EXPORT_LABEL = 56;
export const DEFAULT_TILE_HEIGHT = 2200;
/** One screen of a variant that declares no height of its own. */
const REFERENCE_HEIGHT = config.canvas.referenceHeight;
const DEFAULT_PER_ROW = config.settingsDrawerDefaultValues.variantsPerRow;

export interface ExportView {
  heights?: Record<string, number>;
  perRow?: number;
  oneRow?: boolean;
  free?: boolean;
  places?: Record<string, { x: number; y: number }>;
  /** The canvas's fixed height, or 0 when it shows every page whole. */
  fixedHeight?: number;
  /** Whether a cropped variant gets its own scrollbar. */
  cropScroll?: boolean;
}

export interface PlacedTile {
  file: string;
  index: number;
  x: number;
  y: number;
  width: number;
  /** The whole page, which is how tall the frame holding it has to be. */
  height: number;
  /**
   * What one screen of that variant is, which is what a viewport unit resolves
   * against. Feeding it the whole page instead would blow a `100vh` hero up to
   * the height of everything below it.
   */
  viewportHeight: number;
  /** The window a fixed height shows of the page, or 0 for the whole page. */
  crop: number;
}

/**
 * The width is the one the canvas shows: picked there and kept beside the
 * project, else declared. The height is only a first guess at the page - the
 * one the canvas measured and the project keeps; the exported file measures
 * every page once it has loaded.
 */
const size = (
  variant: VariantInfo,
  view: ExportView,
): { width: number; height: number; viewportHeight: number; crop: number } => {
  const height = view.heights?.[variant.file] ?? variant.measuredHeight;
  const fixed = view.fixedHeight ?? 0;
  return {
    width:
      variant.widthOverride && variant.widthOverride > 0
        ? variant.widthOverride
        : variant.width,
    height:
      height && height > 0 ? height : (variant.height ?? DEFAULT_TILE_HEIGHT),
    viewportHeight: variant.height ?? REFERENCE_HEIGHT,
    crop: fixed > 0 ? (variant.height ?? fixed) : 0,
  };
};

/** How tall a tile stands on the canvas: its label and what its card shows. */
const tileHeight = (box: { height: number; crop: number }): number =>
  (box.crop > 0 ? box.crop : box.height) + EXPORT_LABEL;

/** Tiles in one row, the same way the canvas counts them. */
export const rowLength = (view: ExportView, count: number): number =>
  view.oneRow
    ? Math.max(1, count)
    : Math.max(1, Math.trunc(view.perRow ?? DEFAULT_PER_ROW));

/**
 * Rebuilds the arrangement the canvas was showing. Free placement carries its
 * own coordinates; otherwise the tiles are packed into rows the same way, so
 * an export looks like the canvas it came from.
 */
export const placeTiles = (
  variants: VariantInfo[],
  view: ExportView,
): PlacedTile[] => {
  const boxes = variants.map((variant) => size(variant, view));
  const tile = (i: number, x: number, y: number): PlacedTile => ({
    file: variants[i].file,
    index: i,
    x,
    y,
    ...boxes[i],
  });

  if (view.free) {
    /**
     * As the canvas does it: arranged tiles keep their places, and a variant
     * with none goes in a row below all of them rather than on top of one.
     */
    const places = view.places ?? {};
    const isPlace = (at: unknown): at is { x: number; y: number } =>
      !!at &&
      Number.isFinite((at as { x: unknown }).x) &&
      Number.isFinite((at as { y: unknown }).y);
    let bottom = 0;
    const waiting: number[] = [];
    variants.forEach((variant, i) => {
      const at = places[variant.file];
      if (isPlace(at)) bottom = Math.max(bottom, at.y + tileHeight(boxes[i]));
      else waiting.push(i);
    });
    const y = waiting.length ? bottom + EXPORT_GAP : bottom;
    const free = new Map<number, PlacedTile>();
    let x = 0;
    waiting.forEach((i) => {
      free.set(i, tile(i, x, y));
      x += boxes[i].width + EXPORT_GAP;
    });
    return variants.map((variant, i) => {
      const at = places[variant.file];
      return isPlace(at) ? tile(i, at.x, at.y) : (free.get(i) as PlacedTile);
    });
  }

  const perRow = rowLength(view, variants.length);

  const tiles: PlacedTile[] = [];
  let x = 0;
  let y = 0;
  let rowHeight = 0;

  variants.forEach((_variant, i) => {
    if (i > 0 && i % perRow === 0) {
      y += rowHeight + EXPORT_GAP;
      x = 0;
      rowHeight = 0;
    }
    tiles.push(tile(i, x, y));
    x += boxes[i].width + EXPORT_GAP;
    rowHeight = Math.max(rowHeight, tileHeight(boxes[i]));
  });

  return tiles;
};

export const readView = (body: unknown): ExportView => {
  if (!body || typeof body !== "object") return {};
  const raw = body as Record<string, unknown>;
  const record = (value: unknown): Record<string, number> | undefined =>
    value && typeof value === "object"
      ? (value as Record<string, number>)
      : undefined;

  return {
    heights: record(raw.heights),
    perRow: typeof raw.perRow === "number" ? raw.perRow : undefined,
    oneRow: raw.oneRow === true,
    free: raw.free === true,
    places:
      raw.places && typeof raw.places === "object"
        ? (raw.places as Record<string, { x: number; y: number }>)
        : undefined,
    fixedHeight:
      typeof raw.fixedHeight === "number" &&
      Number.isFinite(raw.fixedHeight) &&
      raw.fixedHeight >= 200
        ? Math.trunc(raw.fixedHeight)
        : 0,
    cropScroll: raw.cropScroll === true,
  };
};
