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
  "The thumbnail engine setting is needed because Firefox and Safari cannot generate thumbnails by themselves: Firefox mixes up the pictures between project cards, and Safari blocks it for security reasons.\n\n" +
  '• "Current browser" - If you are not using a Chromium-based browser (Chrome, Edge or Brave), the project thumbnails on the homepage will load with a spinner every time you open the homepage.\n' +
  '• "Look for Chromium" - FireCanvas will look for Chrome, Edge, Brave or Chromium in the standard install folders on your computer (Program Files and AppData\\Local on Windows) and use it to generate the thumbnails as images. Once they are generated, they show up instantly without spinners in the project cards every time you open the homepage.\n\n' +
  "Good to know:\n" +
  "1. If you already use Chrome or Edge, this option will not change anything for you, so you can skip it.\n" +
  "2. Thumbnails are shared by all browsers. If you open FireCanvas in Chrome or Edge first and give it a moment to generate the thumbnails, they will show up later in Firefox too.\n\n" +
  "I added this option instead of just making FireCanvas always look for Chromium, because I thought that not everyone would want an app to check their computer for installed browsers by default, without being asked first.";

const ENGINE_HINT = "Click for more information";
const INFO_TITLE_ID = "settings-thumbnail-engine-info-title";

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
  const infoRef = useRef<HTMLDialogElement>(null);

  const closeInfo = () => infoRef.current?.close();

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
          text={ENGINE_HINT}
          placement="top"
          bubbleId="settings-thumbnail-engine-tip"
        >
          <button
            type="button"
            className="settings-info"
            aria-label="About thumbnail engines"
            aria-describedby="settings-thumbnail-engine-tip"
            aria-haspopup="dialog"
            onClick={() => infoRef.current?.showModal()}
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22ZM12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4C7.58172 4 4 7.58172 4 12C4 16.4183 7.58172 20 12 20ZM11 15H13V17H11V15ZM13 13.3551V14H11V12.5C11 11.9477 11.4477 11.5 12 11.5C12.8284 11.5 13.5 10.8284 13.5 10C13.5 9.17157 12.8284 8.5 12 8.5C11.2723 8.5 10.6656 9.01823 10.5288 9.70577L8.56731 9.31346C8.88637 7.70919 10.302 6.5 12 6.5C13.933 6.5 15.5 8.067 15.5 10C15.5 11.5855 14.4457 12.9248 13 13.3551Z" />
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
      <dialog
        ref={infoRef}
        className="fc-modal settings-info-dialog"
        aria-labelledby={INFO_TITLE_ID}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeInfo();
        }}
        data-vaul-no-drag
      >
        <div className="fc-modal-panel settings-info-panel">
          <button
            type="button"
            className="fc-modal-close"
            aria-label="Close"
            onClick={closeInfo}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <h2 className="settings-info-title" id={INFO_TITLE_ID}>
            Thumbnail engine
          </h2>
          <p className="settings-info-text">{ENGINE_TIP}</p>
        </div>
      </dialog>
    </div>
  );
};
