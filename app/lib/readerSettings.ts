import { useMemo } from "react";
import { readStored, useStoredValue, writeStored } from "./storage";

const SETTINGS_KEY = "folio:reader";
// Used before the settings panel existed. Still read, so nobody loses theirs.
const OLD_THEME_KEY = "folio:theme";
const OLD_TEXT_SIZE_KEY = "folio:text-size";

export type Colors = { text: string; background: string; link: string };

export const themes = {
  dark: { label: "Dark", text: "#eadfe8", background: "#1a0b1b", link: "#f3a3da" },
  black: { label: "Black", text: "#d6d6d6", background: "#000000", link: "#8ab4f8" },
  gray: { label: "Gray", text: "#e4e4e7", background: "#3a3a3f", link: "#a9c7ff" },
  sepia: { label: "Sepia", text: "#43321f", background: "#f4ead5", link: "#8a4b14" },
  green: { label: "Green", text: "#1f3325", background: "#dcead9", link: "#1f5f8b" },
  light: { label: "Light", text: "#241a24", background: "#fdfcfd", link: "#7c2f8f" },
} as const satisfies Record<string, Colors & { label: string }>;

export type ThemeName = keyof typeof themes | "custom";

type FontFile = { file: string; style: "normal" | "italic"; weight: string; range?: string };
type Font = { label: string; family?: string; files?: FontFile[] };

const LATIN_EXT =
  "U+100-2BA, U+2BD-2C5, U+2C7-2CC, U+2CE-2D7, U+2DD-2FF, U+304, U+308, U+329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF";

const styles = ["normal", "italic"] as const;

/** One file per style and weight, plus accented letters where the font has them. */
function fontFiles(name: string, weights: { file: string; weight: string }[], hasLatinExt: boolean): FontFile[] {
  return styles.flatMap((style) =>
    weights.flatMap(({ file, weight }) => [
      // Later rules win, so the plain file must come after the accented one.
      ...(hasLatinExt ? [{ file: `${name}-latin-ext-${file}-${style}`, style, weight, range: LATIN_EXT }] : []),
      { file: `${name}-latin-${file}-${style}`, style, weight, range: hasLatinExt ? "U+0-FF, U+131, U+152-153, U+2000-201F, U+2021-206F, U+20AC, U+2122" : undefined },
    ]),
  );
}

const regularAndBold = [
  { file: "400", weight: "400" },
  { file: "700", weight: "700" },
];

export const fonts = {
  book: { label: "Book’s own" },
  serif: { label: "Serif", family: 'Georgia, "Times New Roman", serif' },
  sans: { label: "Sans", family: 'system-ui, "Helvetica Neue", Arial, sans-serif' },
  literata: {
    label: "Literata",
    family: '"Folio Literata", Georgia, serif',
    files: fontFiles("literata", [{ file: "wght", weight: "200 900" }], true),
  },
  atkinson: {
    label: "Atkinson Hyperlegible",
    family: '"Folio Atkinson", Arial, sans-serif',
    files: fontFiles("atkinson-hyperlegible", regularAndBold, true),
  },
  dyslexic: {
    label: "OpenDyslexic",
    family: '"Folio OpenDyslexic", Arial, sans-serif',
    files: fontFiles("opendyslexic", regularAndBold, false),
  },
} satisfies Record<string, Font>;

export type FontName = keyof typeof fonts;

export const paragraphOptions = {
  book: { label: "Book’s own", css: "" },
  indent: { label: "Indent, no gap", css: "p { margin-block: 0 !important; } p + p { text-indent: 1.5em !important; }" },
  small: { label: "Small gap", css: "p { margin-block: 0.5em !important; }" },
  medium: { label: "Medium gap", css: "p { margin-block: 1em !important; }" },
  large: { label: "Large gap", css: "p { margin-block: 1.6em !important; }" },
} as const;

export const marginOptions = {
  narrow: { label: "Narrow", gap: "4%", lineWidth: "880px" },
  normal: { label: "Normal", gap: "7%", lineWidth: "720px" },
  wide: { label: "Wide", gap: "13%", lineWidth: "560px" },
} as const;

export const alignOptions = {
  book: { label: "Book’s own" },
  left: { label: "Left" },
  justify: { label: "Justified" },
} as const;

export const ranges = {
  textSize: { min: 70, max: 250, step: 5 },
  lineHeight: { min: 1.2, max: 2.4, step: 0.1 },
  letterSpacing: { min: 0, max: 0.2, step: 0.01 },
} as const;

export type ReaderSettings = {
  theme: ThemeName;
  custom: Colors;
  font: FontName;
  /** Percentage of the book's own text size. */
  textSize: number;
  lineHeight: number;
  /** In ems. */
  letterSpacing: number;
  paragraphs: keyof typeof paragraphOptions;
  margins: keyof typeof marginOptions;
  align: keyof typeof alignOptions;
  /** The most pages to show side by side. Upright screens always show one. */
  columns: 1 | 2;
  scrolled: boolean;
};

export const defaultSettings: ReaderSettings = {
  theme: "dark",
  custom: { text: "#f2e9d8", background: "#1d2433", link: "#8fd0ff" },
  font: "book",
  textSize: 115,
  lineHeight: 1.6,
  letterSpacing: 0,
  paragraphs: "book",
  margins: "normal",
  align: "book",
  columns: 2,
  scrolled: false,
};

function pick<T extends string>(value: unknown, options: object, fallback: T): T {
  return typeof value === "string" && Object.hasOwn(options, value) ? (value as T) : fallback;
}

function clamp(value: unknown, { min, max }: { min: number; max: number }, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

// Colors go into a style sheet, so only plain hex colors are accepted.
function parseColor(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

function parseSettings(raw: string | null): ReaderSettings {
  let stored: Partial<Record<keyof ReaderSettings, unknown>> = {};
  if (raw === null) {
    stored = { theme: readStored(OLD_THEME_KEY), textSize: Number(readStored(OLD_TEXT_SIZE_KEY)) || undefined };
  } else {
    try {
      const value: unknown = JSON.parse(raw);
      if (value && typeof value === "object") stored = value;
    } catch {
      // Damaged settings fall back to the defaults.
    }
  }

  const fallback = defaultSettings;
  const custom = (stored.custom ?? {}) as Partial<Record<keyof Colors, unknown>>;
  return {
    theme: pick(stored.theme, { ...themes, custom: true }, fallback.theme),
    custom: {
      text: parseColor(custom.text, fallback.custom.text),
      background: parseColor(custom.background, fallback.custom.background),
      link: parseColor(custom.link, fallback.custom.link),
    },
    font: pick(stored.font, fonts, fallback.font),
    textSize: clamp(stored.textSize, ranges.textSize, fallback.textSize),
    lineHeight: clamp(stored.lineHeight, ranges.lineHeight, fallback.lineHeight),
    letterSpacing: clamp(stored.letterSpacing, ranges.letterSpacing, fallback.letterSpacing),
    paragraphs: pick(stored.paragraphs, paragraphOptions, fallback.paragraphs),
    margins: pick(stored.margins, marginOptions, fallback.margins),
    align: pick(stored.align, alignOptions, fallback.align),
    columns: stored.columns === 1 ? 1 : 2,
    scrolled: stored.scrolled === true,
  };
}

export function readReaderSettings(): ReaderSettings {
  return parseSettings(readStored(SETTINGS_KEY));
}

export function useReaderSettings(): ReaderSettings {
  const raw = useStoredValue(SETTINGS_KEY);
  return useMemo(() => (raw === undefined ? defaultSettings : parseSettings(raw)), [raw]);
}

export function updateReaderSettings(changes: Partial<ReaderSettings>) {
  writeStored(SETTINGS_KEY, JSON.stringify({ ...readReaderSettings(), ...changes }));
}

export function getColors({ theme, custom }: ReaderSettings): Colors {
  return theme === "custom" ? custom : themes[theme];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast, from 1 (the same color) to 21. Text should reach 4.5. */
export function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

function fontCss(name: FontName): string {
  const { family, files }: Font = fonts[name];
  if (!family) return "body { font-family: Georgia, serif; }";
  const faces = (files ?? []).map(
    // Book pages are blob: documents, so the address has to be absolute.
    ({ file, style, weight, range }) => `@font-face {
      font-family: ${family.split(",")[0]};
      font-style: ${style};
      font-weight: ${weight};
      font-display: swap;
      src: url("${location.origin}/fonts/${file}.woff2") format("woff2");
      ${range ? `unicode-range: ${range};` : ""}
    }`,
  );
  return `${faces.join("\n")}
    body, body *:not(pre, code, kbd, samp, pre *, code *) { font-family: ${family} !important; }`;
}

/** The style sheet added to every page of the book. */
export function bookStyles(settings: ReaderSettings): string {
  const { text, background, link } = getColors(settings);
  const { align, letterSpacing, lineHeight, paragraphs, textSize } = settings;
  return `
    ${fontCss(settings.font)}
    html {
      color-scheme: ${luminance(background) < 0.18 ? "dark" : "light"};
      color: ${text} !important;
      background: ${background} !important;
      font-size: ${textSize}% !important;
    }
    body, body * {
      color: inherit !important;
      background-color: transparent !important;
    }
    a:any-link { color: ${link} !important; }
    body, p, li, blockquote, dd, dt { line-height: ${lineHeight} !important; }
    ${letterSpacing > 0 ? `body, body * { letter-spacing: ${letterSpacing}em !important; }` : ""}
    ${paragraphOptions[paragraphs].css}
    ${
      align === "book"
        ? ""
        : // Leaves centered text, such as title pages, alone.
          `p:not([align="center"], [class*="center"], [style*="center"], [class*="center"] *), li, dd {
            text-align: ${align} !important;
            hyphens: ${align === "justify" ? "auto" : "manual"};
          }`
    }
    img, svg { max-width: 100%; }
    pre { white-space: pre-wrap !important; }
  `;
}
