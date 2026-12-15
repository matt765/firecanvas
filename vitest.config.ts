import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["src/tests/**/*.test.ts"],
    environment: "node",
    /**
     * The projects directory is resolved once, at module load, from an env
     * variable. `threads` would share `process.env` across parallel files, so
     * each file needs its own process to point the module somewhere private.
     */
    pool: "forks",
    /**
     * Upper bounds for a machine under heavy load, not expected durations.
     * Importing the routes in a `beforeAll` is what takes the longest.
     */
    testTimeout: 30000,
    hookTimeout: 60000,
    /**
     * A directory with no config file in it, so every run starts from the
     * built-in defaults. Reading the real one would let a machine's own
     * settings decide what the tests do - with an external browser configured,
     * the picture route would go off and launch one.
     */
    env: { FIRECANVAS_ROOT_FOLDER: "src/tests" },
    coverage: {
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.d.ts", "src/tests/**"],
    },
  },
});
