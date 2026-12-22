import { useEffect, useState } from "react";

import {
  SettingsSection,
  SettingsSelect,
} from "@/components/settings/SettingsControls";
import { CARDS_PER_ROW } from "@/scripts/home/home-context";
import { settingsDefaults } from "@/utils/settings-defaults";

export const HOME_CARDS_PER_ROW_KEY = "firecanvas.projectCardsPerRow";
const SELECT_ID = "settings-home-cards-per-row";

const readCardsPerRow = (): string => {
  try {
    const stored = Number(localStorage.getItem(HOME_CARDS_PER_ROW_KEY));
    return String(
      CARDS_PER_ROW.includes(stored)
        ? stored
        : settingsDefaults().homepageCardsPerRow,
    );
  } catch (error) {
    console.error(error);
    return String(settingsDefaults().homepageCardsPerRow);
  }
};

const applyCardsPerRow = (value: string, persist = true) => {
  if (persist) {
    try {
      localStorage.setItem(HOME_CARDS_PER_ROW_KEY, value);
    } catch (error) {
      console.error(error);
    }
  }
  document.dispatchEvent(
    new CustomEvent("firecanvas:home-cards-per-row", {
      detail: { perRow: Number(value) },
    }),
  );
};

export const followHomeCardsPerRow = () =>
  applyCardsPerRow(readCardsPerRow(), false);

export const HomeCardsPerRowSection = () => {
  const [perRow, setPerRow] = useState(
    String(settingsDefaults().homepageCardsPerRow),
  );

  /** Picks up the stored choice. */
  useEffect(() => {
    setPerRow(readCardsPerRow());
  }, []);

  /** Follows the choice changed in another tab. */
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === HOME_CARDS_PER_ROW_KEY) setPerRow(readCardsPerRow());
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const handleChange = (value: string) => {
    setPerRow(value);
    applyCardsPerRow(value);
  };

  return (
    <SettingsSection title="Homepage cards per row" htmlFor={SELECT_ID} inline>
      <SettingsSelect
        id={SELECT_ID}
        value={perRow}
        options={CARDS_PER_ROW.map((count) => ({
          value: String(count),
          label: String(count),
        }))}
        onChange={handleChange}
      />
    </SettingsSection>
  );
};
