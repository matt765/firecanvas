import { fileURLToPath, URL } from "node:url";

import { createServer } from "vite";

const USAGE =
  "Usage: npm run delete-variants -- <project-slug> [--page <dir>] <file.html> [more files...]";

const parseArgs = (args) => {
  const rest = [...args];
  const slug = rest.shift();
  let page = "";
  const files = [];
  while (rest.length > 0) {
    const arg = rest.shift();
    if (arg === "--page") page = rest.shift() ?? "";
    else files.push(arg);
  }
  return { slug, page, files };
};

const loadModules = async () => {
  const server = await createServer({
    root: fileURLToPath(new URL("../..", import.meta.url)),
    configFile: false,
    appType: "custom",
    logLevel: "error",
    resolve: { tsconfigPaths: true },
    optimizeDeps: { noDiscovery: true, entries: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  const projects = await server.ssrLoadModule("/src/utils/projects.ts");
  const notes = await server.ssrLoadModule("/src/utils/notes.ts");
  return { server, projects, notes };
};

const deleteOne = async ({ projects, notes }, slug, page, file) => {
  if (!projects.isValidVariantFile(file)) return "invalid file name";
  try {
    const ok = await projects.deleteVariant(slug, file, page, () =>
      notes.dropNotes(slug, file, page).catch((error) => {
        console.error(`Could not remove the notes of ${file}:`, error);
      }),
    );
    return ok ? "deleted" : "not found";
  } catch (error) {
    if (error instanceof projects.ConflictError)
      return `in use: ${error.message}`;
    console.error(`Could not delete ${file}:`, error);
    return "failed";
  }
};

const main = async () => {
  const { slug, page, files } = parseArgs(process.argv.slice(2));
  if (!slug || files.length === 0) {
    console.error(USAGE);
    return 1;
  }

  const modules = await loadModules();
  try {
    if (!modules.projects.isValidSlug(slug)) {
      console.error(`Invalid project slug: ${slug}`);
      return 1;
    }
    const resolved = await modules.projects.resolvePage(slug, page || null);
    if (resolved === null) {
      console.error(`Page not found: ${page}`);
      return 1;
    }
    let failures = 0;
    for (const file of files) {
      const result = await deleteOne(modules, slug, resolved, file);
      if (result !== "deleted") failures++;
      process.stdout.write(`${file}: ${result}\n`);
    }
    return failures === 0 ? 0 : 1;
  } finally {
    await modules.server.close();
  }
};

try {
  process.exitCode = await main();
} catch (error) {
  console.error("Could not delete the variants:", error);
  process.exitCode = 1;
}
