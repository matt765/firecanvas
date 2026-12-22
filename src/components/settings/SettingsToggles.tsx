import { useEffect, useRef, useState } from "react";

import { SettingsSwitch } from "@/components/settings/SettingsControls";
import {
  settingsDefaults,
  storedAlternativeFont,
  storedSwitch,
} from "@/utils/settings-defaults";

export const FONT_KEY = "firecanvas.font";
export const HOME_PAGINATION_KEY = "firecanvas.homePagination";
const DEFAULT_FONT_VARIABLE = "--font-outfit";
const ALTERNATIVE_FONT_VARIABLE = "--font-rubik";
const FONT_WEIGHTS = [400, 500, 600, 700];

const readAlternativeFont = (): boolean =>
  document.documentElement.dataset.font === "alternative";

/**
 * A preloaded file is only downloaded, not loaded as a face, and under
 * `font-display: block` an unloaded face hides the text until it is ready.
 * Loading the face up front lets the switch swap fonts without a blank frame.
 * A static font keeps each weight in its own face, so every weight is loaded.
 */
const loadFont = async (alternative: boolean) => {
  const family = getComputedStyle(document.documentElement)
    .getPropertyValue(
      alternative ? ALTERNATIVE_FONT_VARIABLE : DEFAULT_FONT_VARIABLE,
    )
    .trim();
  if (!family) return;

  try {
    await Promise.all(
      FONT_WEIGHTS.map((weight) =>
        document.fonts.load(`${weight} 1em ${family}`),
      ),
    );
  } catch (error) {
    console.error(error);
  }
};

/**
 * Transitions are muted for the two frames the new font takes to paint, like
 * a theme change, so nothing animates while the text reflows.
 */
const applyAlternativeFont = (alternative: boolean, persist = true) => {
  const root = document.documentElement;
  root.classList.add("theme-switching");

  if (alternative) root.dataset.font = "alternative";
  else delete root.dataset.font;

  if (persist) {
    try {
      localStorage.setItem(FONT_KEY, alternative ? "alternative" : "default");
    } catch (error) {
      console.error(error);
    }
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      root.classList.remove("theme-switching");
    });
  });
};

export const followAlternativeFont = async (alternative: boolean) => {
  await loadFont(alternative);
  applyAlternativeFont(alternative, false);
};

export const AlternativeFontSwitch = () => {
  const [alternative, setAlternative] = useState(false);
  const requested = useRef(false);

  /** Picks up the stamped font and loads both faces ahead of the first switch. */
  useEffect(() => {
    const stamped = readAlternativeFont();
    requested.current = stamped;
    setAlternative(stamped);
    void loadFont(true);
    void loadFont(false);
  }, []);

  /** Follows the font switched in another tab. */
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== FONT_KEY) return;
      const next = storedAlternativeFont(event.newValue);
      requested.current = next;
      setAlternative(next);
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const handleChange = async (checked: boolean) => {
    setAlternative(checked);
    requested.current = checked;
    await loadFont(checked);
    if (requested.current === checked) applyAlternativeFont(checked);
  };

  return (
    <SettingsSwitch
      label="Alternative font"
      checked={alternative}
      onChange={handleChange}
    />
  );
};

const readHomePagination = (): boolean => {
  try {
    return storedSwitch(
      localStorage.getItem(HOME_PAGINATION_KEY),
      settingsDefaults().homepagePagination,
    );
  } catch (error) {
    console.error(error);
    return settingsDefaults().homepagePagination;
  }
};

const applyHomePagination = (enabled: boolean, persist = true) => {
  if (persist) {
    try {
      localStorage.setItem(HOME_PAGINATION_KEY, enabled ? "on" : "off");
    } catch (error) {
      console.error(error);
    }
  }
  document.dispatchEvent(
    new CustomEvent("firecanvas:home-pagination", { detail: { enabled } }),
  );
};

export const followHomePagination = (enabled: boolean) =>
  applyHomePagination(enabled, false);

export const HomePaginationSwitch = () => {
  const [enabled, setEnabled] = useState(true);

  /** Picks up the stored choice. */
  useEffect(() => {
    setEnabled(readHomePagination());
  }, []);

  /** Follows the choice changed in another tab. */
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === HOME_PAGINATION_KEY)
        setEnabled(
          storedSwitch(event.newValue, settingsDefaults().homepagePagination),
        );
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const handleChange = (checked: boolean) => {
    setEnabled(checked);
    applyHomePagination(checked);
  };

  return (
    <SettingsSwitch
      label="Homepage pagination"
      checked={enabled}
      onChange={handleChange}
    />
  );
};
