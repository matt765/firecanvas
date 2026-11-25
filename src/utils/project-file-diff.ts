import {
  orderedFields,
  pageEntries,
  type ProjectFile,
  toSection,
  type VariantData,
} from "@/utils/project-file";

/** The file's sections a change touched, for the watcher to report each on its own channel. */
export interface ProjectFileChange {
  /** Pages whose notes changed, `""` for the root page. */
  notes: string[];
  order: boolean;
  /** Anything else but the measured heights. */
  other: boolean;
}

const pageKeys = (data: ProjectFile | null): Map<string, VariantData> => {
  const map = new Map<string, VariantData>();
  if (!data) return map;
  map.set("", toSection(data.variants));
  for (const entry of pageEntries(data)) {
    if (typeof entry.dir === "string")
      map.set(entry.dir, toSection(entry.variants));
  }
  return map;
};

/**
 * The project's own fields and its list of pages, without any page's data. No
 * file reads as an empty one: a file the server makes only to keep the order
 * or a note changes nothing else the project shows.
 */
const outline = (file: ProjectFile | null): string => {
  const data = file ?? {};
  const rest: ProjectFile = { ...data };
  delete rest.variants;
  delete rest.arrangedAt;
  /** Stamped on the first write, which changes nothing the project shows. */
  delete rest.version;
  rest.pages = pageEntries(data).map((entry) => {
    const copy = { ...entry };
    delete copy.variants;
    return copy;
  });
  return JSON.stringify(orderedFields(rest));
};

export const compareProjectFiles = (
  before: ProjectFile | null,
  after: ProjectFile | null,
): ProjectFileChange => {
  const was = pageKeys(before);
  const now = pageKeys(after);
  const pages = new Set([...was.keys(), ...now.keys()]);
  const change: ProjectFileChange = {
    notes: [],
    order: false,
    other: outline(before) !== outline(after),
  };
  for (const page of pages) {
    const a = was.get(page) ?? toSection(null);
    const b = now.get(page) ?? toSection(null);
    if (JSON.stringify(a.notes) !== JSON.stringify(b.notes)) {
      change.notes.push(page);
    }
    if (JSON.stringify(a.order) !== JSON.stringify(b.order))
      change.order = true;
    if (JSON.stringify(a.widths) !== JSON.stringify(b.widths)) {
      change.other = true;
    }
  }
  return change;
};
