import "@/styles/settings/settings-drawer.css";

import { useEffect, useState } from "react";
import { Drawer } from "vaul";

import { HoverTooltip } from "@/components/common/HoverTooltip";
import {
  DEFAULT_PER_ROW_KEY,
  DefaultPerRowSection,
  followDefaultPerRow,
} from "@/components/settings/SettingsCanvas";
import {
  type BgPattern,
  BgPatternPicker,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from "@/components/settings/SettingsControls";
import { SettingsGithubLink } from "@/components/settings/SettingsGithubLink";
import {
  followHomeCardsPerRow,
  HOME_CARDS_PER_ROW_KEY,
  HomeCardsPerRowSection,
} from "@/components/settings/SettingsHomeCards";
import {
  AlternativeFontSwitch,
  followAlternativeFont,
  followHomePagination,
  FONT_KEY,
  HOME_PAGINATION_KEY,
  HomePaginationSwitch,
} from "@/components/settings/SettingsToggles";
import { revealFocused } from "@/scripts/common/keep-focus-in-view";
import {
  settingsDefaults,
  storedAlternativeFont,
  storedSwitch,
} from "@/utils/settings-defaults";

type Theme = "dark" | "light" | "system";

const THEME_KEY = "firecanvas.theme";
const BG_PATTERN_KEY = "firecanvas.bgPattern";
const HOME_PATTERN_KEY = "firecanvas.homePattern";

const prefersLight = (): boolean =>
  matchMedia("(prefers-color-scheme: light)").matches;

const readTheme = (): Theme => {
  try {
    const stored = localStorage.getItem(THEME_KEY) || settingsDefaults().theme;
    if (stored === "system") return "system";
  } catch (error) {
    console.error(error);
  }
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
};

/** A theme removed in another tab falls back to the default. */
const toTheme = (value: string | null): Theme => {
  const theme = value ?? settingsDefaults().theme;
  return theme === "light" ? "light" : theme === "system" ? "system" : "dark";
};

const toBgPattern = (value: string | undefined | null): BgPattern =>
  value === "grid" || value === "none" ? value : "default";

const readBgPattern = (): BgPattern =>
  toBgPattern(document.documentElement.dataset.bgPattern);

const readHomePattern = (): boolean =>
  document.documentElement.dataset.homePattern !== "off";

/**
 * Same switch as the header toggle: transitions are muted for the two frames
 * the new colours take to paint, so the change does not read as a flash.
 */
const applyTheme = (theme: Theme, persist = true) => {
  const root = document.documentElement;
  root.classList.add("theme-switching");

  if (theme === "light" || (theme === "system" && prefersLight()))
    root.dataset.theme = "light";
  else delete root.dataset.theme;

  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, theme);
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

const applyBgPattern = (pattern: BgPattern, persist = true) => {
  const root = document.documentElement;

  if (pattern === "default") delete root.dataset.bgPattern;
  else root.dataset.bgPattern = pattern;

  if (!persist) return;
  try {
    localStorage.setItem(BG_PATTERN_KEY, pattern);
  } catch (error) {
    console.error(error);
  }
};

const applyHomePattern = (show: boolean, persist = true) => {
  const root = document.documentElement;

  if (show) delete root.dataset.homePattern;
  else root.dataset.homePattern = "off";

  if (!persist) return;
  try {
    localStorage.setItem(HOME_PATTERN_KEY, show ? "on" : "off");
  } catch (error) {
    console.error(error);
  }
};

export const SettingsDrawer = () => {
  const [theme, setTheme] = useState<Theme>("dark");
  const [bgPattern, setBgPattern] = useState<BgPattern>("default");
  const [homePattern, setHomePattern] = useState(true);

  /** Picks up the stored choices and follows the header theme toggle. */
  useEffect(() => {
    setTheme(readTheme());
    setBgPattern(readBgPattern());
    setHomePattern(readHomePattern());

    const observer = new MutationObserver(() => setTheme(readTheme()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => observer.disconnect();
  }, []);

  /**
   * Another tab changed a setting: it is applied here as well, without being
   * written back, so the two tabs never take turns overwriting each other.
   */
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_KEY) {
        const next = toTheme(event.newValue);
        setTheme(next);
        applyTheme(next, false);
      } else if (event.key === BG_PATTERN_KEY) {
        const next = toBgPattern(
          event.newValue ?? settingsDefaults().backgroundPattern,
        );
        setBgPattern(next);
        applyBgPattern(next, false);
      } else if (event.key === HOME_PATTERN_KEY) {
        const show = storedSwitch(
          event.newValue,
          settingsDefaults().showPatternOnHomepage,
        );
        setHomePattern(show);
        applyHomePattern(show, false);
      } else if (event.key === FONT_KEY) {
        void followAlternativeFont(storedAlternativeFont(event.newValue));
      } else if (event.key === HOME_PAGINATION_KEY) {
        followHomePagination(
          storedSwitch(event.newValue, settingsDefaults().homepagePagination),
        );
      } else if (event.key === DEFAULT_PER_ROW_KEY) {
        followDefaultPerRow();
      } else if (event.key === HOME_CARDS_PER_ROW_KEY) {
        followHomeCardsPerRow();
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const handleThemeChange = (value: string) => {
    const next = toTheme(value);
    setTheme(next);
    applyTheme(next);
  };

  const handleBgPatternChange = (value: BgPattern) => {
    setBgPattern(value);
    applyBgPattern(value);
  };

  const handleHomePatternChange = (show: boolean) => {
    setHomePattern(show);
    applyHomePattern(show);
  };

  /**
   * vaul names the prop backwards: `false` turns off its own scroll lock, which
   * runs on iPhone only and scrolls the page on every touch, so Safari drops
   * the tap. The dialog under it still locks the page, as on Android.
   */
  return (
    <Drawer.Root
      direction="right"
      noBodyStyles
      autoFocus
      disablePreventScroll={false}
    >
      <HoverTooltip text="Settings">
        <Drawer.Trigger className="settings-trigger">
          <svg
            viewBox="0 0 24 24"
            width="26"
            height="26"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span className="settings-sr-only">Settings</span>
        </Drawer.Trigger>
      </HoverTooltip>
      <Drawer.Portal>
        <Drawer.Overlay className="settings-overlay" />
        <Drawer.Content className="settings-drawer">
          <div className="settings-header">
            <Drawer.Title className="settings-title">Settings</Drawer.Title>
            <Drawer.Description className="settings-sr-only">
              Appearance and canvas preferences
            </Drawer.Description>
            <Drawer.Close className="settings-close">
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
              <span className="settings-sr-only">Close</span>
            </Drawer.Close>
          </div>
          <div
            className="settings-body"
            tabIndex={-1}
            onFocus={(event) => revealFocused(event.target as HTMLElement)}
          >
            <SettingsSection title="Theme" htmlFor="settings-theme">
              <SettingsSelect
                id="settings-theme"
                value={theme}
                options={[
                  { value: "dark", label: "Dark" },
                  { value: "light", label: "Light" },
                  { value: "system", label: "System" },
                ]}
                onChange={handleThemeChange}
              />
            </SettingsSection>
            <SettingsSection
              title="Background pattern"
              titleId="settings-bg-pattern-title"
            >
              <BgPatternPicker
                value={bgPattern}
                labelledBy="settings-bg-pattern-title"
                onChange={handleBgPatternChange}
              />
              <SettingsSwitch
                label="Show it on homepage"
                checked={homePattern}
                disabled={bgPattern === "none"}
                onChange={handleHomePatternChange}
              />
            </SettingsSection>
            <div className="settings-section">
              <AlternativeFontSwitch />
            </div>
            <div className="settings-section">
              <HomePaginationSwitch />
            </div>
            <HomeCardsPerRowSection />
            <DefaultPerRowSection />
          </div>
          <SettingsGithubLink />
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
