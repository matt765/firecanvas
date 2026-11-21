const MINUTE_MS = 60_000;

/**
 * Far above any healthy answer on purpose: the limit only exists to free a
 * screen locked by a request that will never end. Running out of it does not
 * stop the work on the server, so a short one would report a failure for an
 * operation that went on to succeed.
 */
export const API_TIMEOUT_MS = 10 * MINUTE_MS;
export const LONG_API_TIMEOUT_MS = 60 * MINUTE_MS;

export const API_TIMEOUT_MESSAGE =
  "The server did not answer in time. The action may still finish, so check the result before trying again.";
export const API_BUSY_MESSAGE =
  "The previous action is still running. Try again when it finishes.";

class ApiBusyError extends Error {}

/** Only the streams of `/api/watch` stay outside it, being open by design. */
export const apiFetch = (
  url: string,
  init: RequestInit = {},
  timeoutMs = API_TIMEOUT_MS,
): Promise<Response> => {
  const limit = AbortSignal.timeout(timeoutMs);
  const own = init.signal;
  /** The caller's signal stays the one that matters where they cannot be combined. */
  const fallback = own ?? limit;
  const signal =
    own && typeof AbortSignal.any === "function"
      ? AbortSignal.any([own, limit])
      : fallback;
  return fetch(url, { ...init, signal });
};

/** For an action that must not run twice: a repeat is refused, not sent. */
const running = new Set<string>();

export const apiFetchOnce = async (
  url: string,
  init: RequestInit = {},
  timeoutMs = API_TIMEOUT_MS,
): Promise<Response> => {
  const key = (init.method ?? "GET") + " " + url;
  if (running.has(key)) throw new ApiBusyError();
  running.add(key);
  try {
    return await apiFetch(url, init, timeoutMs);
  } finally {
    running.delete(key);
  }
};

export const apiErrorMessage = (error: unknown): string => {
  if (error instanceof ApiBusyError) return API_BUSY_MESSAGE;
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return API_TIMEOUT_MESSAGE;
  }
  return "Could not reach the server";
};
