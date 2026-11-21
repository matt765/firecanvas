import { rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

let tempCounter = 0;

/** What Windows answers when something holds a handle inside the folder. */
export const FOLDER_IN_USE = new Set(["EPERM", "EBUSY", "EACCES"]);

export const isInUse = (error: unknown): boolean => {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code !== undefined && FOLDER_IN_USE.has(code);
};

const IN_USE_RETRY_LIMIT_MS = 2000;
const IN_USE_RETRY_DELAY_MS = 50;

/**
 * On Windows an antivirus scan or the search indexer can hold a file for a
 * moment, so only a refusal that outlasts this wait means something holds it.
 */
export const retryInUse = async <T>(action: () => Promise<T>): Promise<T> => {
  const started = Date.now();
  for (;;) {
    try {
      return await action();
    } catch (error) {
      if (!isInUse(error) || Date.now() - started >= IN_USE_RETRY_LIMIT_MS) {
        throw error;
      }
      await sleep(IN_USE_RETRY_DELAY_MS);
    }
  }
};

/**
 * One page load lists the same project from the page, the event stream and the
 * snapshot endpoint at once, so writes are queued per folder. Overlapping ones
 * would otherwise race over the same file - on Windows that surfaces as EPERM
 * from the rename, and the last writer to win is whichever the disk finished
 * first rather than the one holding the newer order.
 */
const writeQueue = new Map<string, Promise<void>>();

/**
 * Written through a temporary file: a half-written index would reorder the
 * canvas at random, and the read side has no way to tell it from a real one.
 */
export const writeJson = async (
  dir: string,
  name: string,
  value: unknown,
): Promise<void> => {
  const queued = (writeQueue.get(dir) ?? Promise.resolve()).then(async () => {
    const target = path.join(dir, name);
    const temp = `${target}.${process.pid}.${tempCounter++}.tmp`;
    await writeFile(temp, JSON.stringify(value, null, 2) + "\n", "utf8");
    try {
      await retryInUse(() => rename(temp, target));
    } catch (error) {
      await rm(temp, { force: true }).catch((error: unknown) => {
        console.error(error);
      });
      throw error;
    }
  });

  /** The queue only orders the writes; it must not spread one write's failure. */
  const guarded = queued.catch(() => {});
  writeQueue.set(dir, guarded);
  try {
    await queued;
  } finally {
    if (writeQueue.get(dir) === guarded) writeQueue.delete(dir);
  }
};

/**
 * A file system that ignores case may keep the old spelling when a file is
 * renamed to itself, so a case-only change goes through a temporary name.
 */
export const renameCase = async (from: string, to: string): Promise<void> => {
  const temp = `${to}.${process.pid}.${tempCounter++}.tmp`;
  await rename(from, temp);
  try {
    await rename(temp, to);
  } catch (error) {
    await rename(temp, from).catch((restoreError: unknown) => {
      console.error(`Could not move ${temp} back to ${from}:`, restoreError);
    });
    throw error;
  }
};
