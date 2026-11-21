import "@/styles/settings/settings-tooltip.css";

import { useEffect, useRef, useState } from "react";

import { HoverTooltip } from "@/components/common/HoverTooltip";
import { SettingsSelect } from "@/components/settings/SettingsControls";
import { apiFetch } from "@/scripts/common/api";

type ThumbnailEngine = "own-browser" | "installed-chromium";

type ToastWindow = Window & {
  fcToast?: (message: string, tone?: "error") => void;
};

const ENGINE_COOKIE = "firecanvas.thumbnailEngine";

const ENGINE_TIP =
  "Current browser: this tab draws the previews live. Close to the real page, and only Chrome, Edge and similar can do it. A preview drawn earlier is still used when there is one.\n" +
  "Look for Chromium: a browser on your computer takes exact shots in the background, for every browser.\n" +
  "When one is found it starts on the missing previews right away. Going back to Current browser applies after you reload the project list.";

const MISSING_ID = "settings-thumbnail-engine-missing";
const MISSING_MESSAGE = "No Chromium-based browser found on this computer";

const readEngine = (): ThumbnailEngine =>
  document.documentElement.dataset.thumbnailEngine === "installed-chromium"
    ? "installed-chromium"
    : "own-browser";

/** A cookie rather than storage: the server decides who draws a thumbnail. */
const applyEngine = (engine: ThumbnailEngine) => {
  document.documentElement.dataset.thumbnailEngine = engine;
  document.cookie =
    ENGINE_COOKIE + "=" + engine + ";path=/;max-age=31536000;samesite=lax";
};

/** The list was rendered before this pick, so it is told who draws from now on. */
const startServerThumbs = () => {
  document.getElementById("projects")?.setAttribute("data-server-thumbs", "");
  document.dispatchEvent(new CustomEvent("firecanvas:thumbs-wanted"));
};

export const ThumbnailEngineSection = () => {
  const [engine, setEngine] = useState<ThumbnailEngine>("own-browser");
  const [searching, setSearching] = useState(false);
  const [missing, setMissing] = useState(false);
  const searchRef = useRef(0);

  /** Picks up the engine and the last browser lookup the server stamped on the root. */
  useEffect(() => {
    const current = readEngine();
    setEngine(current);
    setMissing(
      current === "installed-chromium" &&
        document.documentElement.dataset.chromiumFound === "false",
    );
  }, []);

  /** A later pick wins: an answer to a search the user has moved on from is dropped. */
  const lookForChromium = async () => {
    const search = ++searchRef.current;
    setSearching(true);
    setMissing(false);
    try {
      const response = await apiFetch("/api/browser", { method: "POST" });
      if (!response.ok) throw new Error(await response.text());
      const { found } = (await response.json()) as { found: boolean };
      document.documentElement.dataset.chromiumFound = String(found);
      if (search === searchRef.current) {
        setMissing(!found);
        if (found) startServerThumbs();
        else (window as ToastWindow).fcToast?.(MISSING_MESSAGE, "error");
      }
    } catch (error) {
      console.error(error);
      if (search === searchRef.current) {
        (window as ToastWindow).fcToast?.(
          "Could not look for a browser",
          "error",
        );
      }
    } finally {
      if (search === searchRef.current) setSearching(false);
    }
  };

  const handleChange = (value: string) => {
    const next =
      value === "installed-chromium" ? "installed-chromium" : "own-browser";
    setEngine(next);
    applyEngine(next);
    if (next === "installed-chromium") {
      void lookForChromium();
      return;
    }
    searchRef.current++;
    setSearching(false);
    setMissing(false);
  };

  return (
    <div className="settings-section">
      <div className="settings-section-heading">
        <label
          className="settings-section-title"
          htmlFor="settings-thumbnail-engine"
        >
          Thumbnail engine
        </label>
        <HoverTooltip
          text={ENGINE_TIP}
          placement="top"
          bubbleId="settings-thumbnail-engine-tip"
        >
          <button
            type="button"
            className="settings-info"
            aria-label="About thumbnail engines"
            aria-describedby="settings-thumbnail-engine-tip"
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M5.76282 17H20V5H4V18.3851L5.76282 17ZM6.45455 19L2 22.5V4C2 3.44772 2.44772 3 3 3H21C21.5523 3 22 3.44772 22 4V18C22 18.5523 21.5523 19 21 19H6.45455Z" />
            </svg>
          </button>
        </HoverTooltip>
        {searching && <span className="settings-spinner" aria-hidden="true" />}
      </div>
      <SettingsSelect
        id="settings-thumbnail-engine"
        value={engine}
        options={[
          { value: "own-browser", label: "Current browser" },
          { value: "installed-chromium", label: "Look for Chromium" },
        ]}
        describedBy={missing ? MISSING_ID : undefined}
        onChange={handleChange}
      />
      {missing && (
        <p className="settings-error" id={MISSING_ID} role="alert">
          {MISSING_MESSAGE}
        </p>
      )}
    </div>
  );
};
