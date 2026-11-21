import "@/styles/settings/settings-patterns.css";
import "@/styles/settings/settings-switch.css";

import type { ChangeEvent, ReactNode } from "react";

export type BgPattern = "default" | "grid" | "none";

interface SettingsSectionProps {
  title: string;
  htmlFor?: string;
  titleId?: string;
  inline?: boolean;
  children: ReactNode;
}

export const SettingsSection = ({
  title,
  htmlFor,
  titleId,
  inline,
  children,
}: SettingsSectionProps) => (
  <div className="settings-section" data-inline={inline || undefined}>
    {htmlFor ? (
      <label className="settings-section-title" htmlFor={htmlFor}>
        {title}
      </label>
    ) : (
      <span className="settings-section-title" id={titleId}>
        {title}
      </span>
    )}
    {children}
  </div>
);

interface SettingsSelectProps {
  id: string;
  value: string;
  options: { value: string; label: string }[];
  describedBy?: string;
  onChange: (value: string) => void;
}

export const SettingsSelect = ({
  id,
  value,
  options,
  describedBy,
  onChange,
}: SettingsSelectProps) => (
  <div className="settings-select">
    <select
      id={id}
      value={value}
      aria-describedby={describedBy}
      onChange={(event: ChangeEvent<HTMLSelectElement>) =>
        onChange(event.target.value)
      }
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  </div>
);

interface SettingsSwitchProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export const SettingsSwitch = ({
  label,
  checked,
  disabled,
  onChange,
}: SettingsSwitchProps) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    className="settings-switch"
    onClick={() => onChange(!checked)}
  >
    <span>{label}</span>
    <span className="settings-switch-track" aria-hidden="true" />
  </button>
);

const BG_PATTERNS: { value: BgPattern; label: string }[] = [
  { value: "default", label: "Default" },
  { value: "grid", label: "Grid" },
];

interface BgPatternPickerProps {
  value: BgPattern;
  labelledBy: string;
  onChange: (value: BgPattern) => void;
}

/**
 * One pattern or none: pressing the active card again turns it off, so
 * there is no separate "None" card.
 */
export const BgPatternPicker = ({
  value,
  labelledBy,
  onChange,
}: BgPatternPickerProps) => (
  <div className="settings-patterns" role="group" aria-labelledby={labelledBy}>
    {BG_PATTERNS.map((pattern) => (
      <label key={pattern.value} className="settings-pattern">
        <input
          type="checkbox"
          name="settings-bg-pattern"
          value={pattern.value}
          checked={value === pattern.value}
          onChange={() =>
            onChange(value === pattern.value ? "none" : pattern.value)
          }
        />
        <span
          className="settings-pattern-preview"
          data-pattern={pattern.value}
          aria-hidden="true"
        />
        <span className="settings-pattern-label">{pattern.label}</span>
      </label>
    ))}
  </div>
);
