import { useEffect, useState } from "react";

import { HoverTooltip } from "@/components/common/HoverTooltip";
import {
  SettingsSection,
  SettingsSelect,
} from "@/components/settings/SettingsControls";

export const DEFAULT_PER_ROW_KEY = "firecanvas.defaultPerRow";
const DEFAULT_PER_ROW = 8;
const PER_ROW_OPTIONS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const PER_ROW_SELECT_ID = "settings-default-per-row";
const PER_ROW_TIP =
  "Default value used in new projects and in projects you have not arranged yet. A project where you changed the layout (the number per row, All in one row, Free placement or a dragged variant) keeps its own number.";

const readDefaultPerRow = (): string => {
  try {
    const stored = localStorage.getItem(DEFAULT_PER_ROW_KEY);
    return stored && PER_ROW_OPTIONS.includes(stored)
      ? stored
      : String(DEFAULT_PER_ROW);
  } catch (error) {
    console.error(error);
    return String(DEFAULT_PER_ROW);
  }
};

const applyDefaultPerRow = (value: string, persist = true) => {
  if (persist) {
    try {
      if (value === String(DEFAULT_PER_ROW))
        localStorage.removeItem(DEFAULT_PER_ROW_KEY);
      else localStorage.setItem(DEFAULT_PER_ROW_KEY, value);
    } catch (error) {
      console.error(error);
    }
  }
  document.dispatchEvent(
    new CustomEvent("firecanvas:default-per-row", {
      detail: { perRow: Number(value) },
    }),
  );
};

export const followDefaultPerRow = () =>
  applyDefaultPerRow(readDefaultPerRow(), false);

export const DefaultPerRowSection = () => {
  const [perRow, setPerRow] = useState(String(DEFAULT_PER_ROW));

  /** Picks up the stored default. */
  useEffect(() => {
    setPerRow(readDefaultPerRow());
  }, []);

  /** Follows the default changed in another tab. */
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === DEFAULT_PER_ROW_KEY) setPerRow(readDefaultPerRow());
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const handleChange = (value: string) => {
    setPerRow(value);
    applyDefaultPerRow(value);
  };

  return (
    <SettingsSection
      title="Variants per row"
      htmlFor={PER_ROW_SELECT_ID}
      inline
    >
      <HoverTooltip
        text={PER_ROW_TIP}
        offset="-6rem"
        bubbleId="settings-default-per-row-tip"
        hoverOnly
      >
        <SettingsSelect
          id={PER_ROW_SELECT_ID}
          value={perRow}
          options={PER_ROW_OPTIONS.map((value) => ({ value, label: value }))}
          describedBy="settings-default-per-row-tip"
          onChange={handleChange}
        />
      </HoverTooltip>
    </SettingsSection>
  );
};
