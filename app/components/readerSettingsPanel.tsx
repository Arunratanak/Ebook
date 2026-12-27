"use client";

import type { ReactNode } from "react";
import {
  alignOptions,
  contrast,
  defaultSettings,
  fonts,
  getColors,
  marginOptions,
  paragraphOptions,
  ranges,
  themes,
  updateReaderSettings,
  type Colors,
  type FontName,
  type ReaderSettings,
  type ThemeName,
} from "../lib/readerSettings";
import { useStoredValue, writeStored } from "../lib/storage";

const MIN_CONTRAST = 4.5;
/** The names of the open sections, separated by commas. */
const SECTIONS_KEY = "folio:reader-sections";

const colorLabels: Record<keyof Colors, string> = { text: "Text", background: "Background", link: "Links" };

type SectionProps = {
  title: string;
  /** The current choice, shown while the section is closed. */
  summary: string;
  isOpen: boolean;
  onToggle: (isOpen: boolean) => void;
  children: ReactNode;
};

function Section({ title, summary, isOpen, onToggle, children }: SectionProps) {
  return (
    <details
      className="reader-panel__section"
      open={isOpen}
      // The browser also reports a section that starts open.
      onToggle={(event) => event.currentTarget.open !== isOpen && onToggle(event.currentTarget.open)}
    >
      <summary>
        <span>{title}</span>
        <span className="reader-panel__summary">{summary}</span>
      </summary>
      <div className="reader-panel__content">{children}</div>
    </details>
  );
}

type ChoiceProps<T extends string> = {
  legend: string;
  name: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
};

function Choice<T extends string>({ legend, name, value, options, onChange }: ChoiceProps<T>) {
  return (
    <fieldset className="reader-panel__group">
      <legend>{legend}</legend>
      <div className="segments">
        {options.map(([option, label]) => (
          <label key={option} className="segments__option">
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type SliderProps = {
  label: string;
  value: number;
  display: string;
  range: { min: number; max: number; step: number };
  onChange: (value: number) => void;
};

function Slider({ label, value, display, range, onChange }: SliderProps) {
  return (
    <label className="reader-panel__slider">
      <span>{label}</span>
      <output>{display}</output>
      <input
        type="range"
        {...range}
        value={value}
        aria-valuetext={display}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function entries<T extends string>(options: Record<T, { label: string }>): [T, string][] {
  return (Object.keys(options) as T[]).map((key) => [key, options[key].label]);
}

function ThemePicker({ settings }: { settings: ReaderSettings }) {
  const choices: [ThemeName, string, Colors][] = [
    ...(Object.keys(themes) as (keyof typeof themes)[]).map(
      (name): [ThemeName, string, Colors] => [name, themes[name].label, themes[name]],
    ),
    ["custom", "Custom", settings.custom],
  ];
  const { background, text, link } = getColors(settings);
  const hardToRead = Math.min(contrast(text, background), contrast(link, background)) < MIN_CONTRAST;

  return (
    <fieldset className="reader-panel__group">
      <legend className="visually-hidden">Theme</legend>
      <div className="swatches">
        {choices.map(([name, label, colors]) => (
          <label key={name} className="swatches__option">
            <input
              type="radio"
              name="reader-theme"
              checked={settings.theme === name}
              onChange={() => updateReaderSettings({ theme: name })}
            />
            <span className="swatches__sample" aria-hidden="true" style={{ background: colors.background, color: colors.text }}>
              Aa
            </span>
            <span>{label}</span>
          </label>
        ))}
      </div>
      {settings.theme === "custom" && (
        <>
          <div className="reader-panel__colors">
            {(Object.keys(colorLabels) as (keyof Colors)[]).map((key) => (
              <label key={key}>
                <input
                  type="color"
                  value={settings.custom[key]}
                  onChange={(event) =>
                    updateReaderSettings({ custom: { ...settings.custom, [key]: event.target.value } })
                  }
                />
                {colorLabels[key]}
              </label>
            ))}
          </div>
          {hardToRead && (
            <p role="status" className="reader-panel__warning">
              These colors are close together, so the text may be hard to read.
            </p>
          )}
        </>
      )}
    </fieldset>
  );
}

type ReaderSettingsPanelProps = {
  id: string;
  settings: ReaderSettings;
  /** PDFs and comics have fixed pages, so only the page count applies. */
  fixedPages: boolean;
  onColumnsChange: (columns: 1 | 2) => void;
  onClose: () => void;
};

export default function ReaderSettingsPanel({
  id,
  settings,
  fixedPages,
  onColumnsChange,
  onClose,
}: ReaderSettingsPanelProps) {
  const stored = useStoredValue(SECTIONS_KEY);
  const openSections = (stored ?? "theme").split(",");
  const section = (name: string) => ({
    isOpen: openSections.includes(name),
    onToggle: (isOpen: boolean) => {
      const others = openSections.filter((other) => other && other !== name);
      writeStored(SECTIONS_KEY, (isOpen ? [...others, name] : others).join(","));
    },
  });

  const pageChoice = (
    <>
      <Choice
        legend="Pages"
        name="reader-columns"
        value={settings.columns === 1 ? "one" : "two"}
        options={[
          ["one", "One"],
          ["two", "Two"],
        ]}
        onChange={(value) => onColumnsChange(value === "one" ? 1 : 2)}
      />
      <p className="reader-panel__hint">Two pages need a wide screen.</p>
    </>
  );

  return (
    <section id={id} className="reader-panel" aria-label="Reading settings">
      <header className="reader-panel__header">
        <h2>Reading settings</h2>
        <button type="button" className="reader__nav" aria-label="Close reading settings" onClick={onClose}>
          ×
        </button>
      </header>

      {fixedPages ? (
        <>
          <p className="book-details__note">
            This file has fixed pages, so fonts, colors and spacing can’t be changed.
          </p>
          {pageChoice}
        </>
      ) : (
        <>
          <Section
            title="Theme"
            summary={settings.theme === "custom" ? "Custom" : themes[settings.theme].label}
            {...section("theme")}
          >
            <ThemePicker settings={settings} />
          </Section>
          <Section title="Text" summary={`${fonts[settings.font].label}, ${settings.textSize}%`} {...section("text")}>
            <label className="reader-panel__field">
              <span>Font</span>
              <select
                className="search-form__select"
                value={settings.font}
                onChange={(event) => updateReaderSettings({ font: event.target.value as FontName })}
              >
                {entries<FontName>(fonts).map(([name, label]) => (
                  <option key={name} value={name}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Slider
              label="Text size"
              value={settings.textSize}
              display={`${settings.textSize}%`}
              range={ranges.textSize}
              onChange={(textSize) => updateReaderSettings({ textSize })}
            />
            <Slider
              label="Line spacing"
              value={settings.lineHeight}
              display={settings.lineHeight.toFixed(1)}
              range={ranges.lineHeight}
              onChange={(lineHeight) => updateReaderSettings({ lineHeight })}
            />
            <Slider
              label="Letter spacing"
              value={settings.letterSpacing}
              display={settings.letterSpacing === 0 ? "Normal" : `+${Math.round(settings.letterSpacing * 100)}%`}
              range={ranges.letterSpacing}
              onChange={(letterSpacing) => updateReaderSettings({ letterSpacing })}
            />
          </Section>
          <Section
            title="Layout"
            summary={settings.scrolled ? "Scroll" : settings.columns === 1 ? "One page" : "Two pages"}
            {...section("layout")}
          >
            <Choice
              legend="Movement"
              name="reader-flow"
              value={settings.scrolled ? "scroll" : "pages"}
              options={[
                ["pages", "Turn pages"],
                ["scroll", "Scroll"],
              ]}
              onChange={(value) => updateReaderSettings({ scrolled: value === "scroll" })}
            />
            {!settings.scrolled && pageChoice}
            <Choice
              legend="Margins"
              name="reader-margins"
              value={settings.margins}
              options={entries<ReaderSettings["margins"]>(marginOptions)}
              onChange={(margins) => updateReaderSettings({ margins })}
            />
          </Section>
          <Section
            title="Paragraphs"
            summary={paragraphOptions[settings.paragraphs].label}
            {...section("paragraphs")}
          >
            <label className="reader-panel__field">
              <span>Spacing</span>
              <select
                className="search-form__select"
                value={settings.paragraphs}
                onChange={(event) =>
                  updateReaderSettings({ paragraphs: event.target.value as ReaderSettings["paragraphs"] })
                }
              >
                {entries<ReaderSettings["paragraphs"]>(paragraphOptions).map(([name, label]) => (
                  <option key={name} value={name}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Choice
              legend="Alignment"
              name="reader-align"
              value={settings.align}
              options={entries<ReaderSettings["align"]>(alignOptions)}
              onChange={(align) => updateReaderSettings({ align })}
            />
          </Section>
          <button
            type="button"
            className="secondary-button reader-panel__reset"
            onClick={() => updateReaderSettings(defaultSettings)}
          >
            Reset to defaults
          </button>
        </>
      )}
    </section>
  );
}
