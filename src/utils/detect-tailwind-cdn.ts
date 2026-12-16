import { readVariantHtml } from "@/utils/projects";

/**
 * Tailwind's Play CDN, version 3 or 4. A page that loads it has no styles until
 * the script runs, so a frame that runs no script shows it as bare HTML.
 */
const TAILWIND_CDN =
  /<script\b[^>]*\bsrc\s*=\s*["'][^"']*(?:cdn\.tailwindcss\.com|@tailwindcss\/browser)[^"']*["']/i;

/** True when the variant only gets its look once a script has run. */
export const isStyledByScript = async (
  slug: string,
  variant: string | null,
): Promise<boolean> => {
  if (!variant) return false;
  const slash = variant.lastIndexOf("/");
  const page = slash === -1 ? "" : variant.slice(0, slash);
  const file = slash === -1 ? variant : variant.slice(slash + 1);
  const html = await readVariantHtml(slug, file, page);
  return html !== null && TAILWIND_CDN.test(html);
};
