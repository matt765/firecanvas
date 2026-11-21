import {
  hideConnectionLost,
  showConnectionLost,
} from "@/scripts/common/connection-status";

/**
 * The empty page has no list to patch, so it follows the projects folder on
 * its own and draws the page again once a project is there.
 */
export const initEmptyListLive = () => {
  if (typeof EventSource === "undefined") return;
  let source: EventSource | null = null;

  const disconnect = () => {
    if (!source) return;
    source.close();
    source = null;
  };

  const connect = () => {
    if (source) return;
    source = new EventSource("/api/watch");
    source.addEventListener("open", hideConnectionLost);
    source.addEventListener("error", () => {
      if (source && source.readyState === EventSource.CLOSED) {
        disconnect();
        showConnectionLost("Live updates stopped. Reload the page.");
        return;
      }
      showConnectionLost("Lost the connection to live updates");
    });
    source.addEventListener("state", (event) => {
      let payload: { projects?: unknown[] } | null;
      try {
        payload = JSON.parse(event.data);
      } catch (error) {
        console.error("Could not read the state event", error);
        return;
      }
      if (!payload || !payload.projects || payload.projects.length === 0) {
        return;
      }
      disconnect();
      location.reload();
    });
  };

  if (!document.hidden) connect();
  window.addEventListener("pagehide", disconnect);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) connect();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) disconnect();
    else connect();
  });
};
