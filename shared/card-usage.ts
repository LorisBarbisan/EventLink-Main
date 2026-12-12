/**
 * Card usage (admin): which freelancers have customised their digital
 * business card, read from the settings their profile already stores. The
 * appearance picker saves nothing until a choice is made, so a stored value
 * is a real choice; values that equal the defaults (Inter, no texture) don't
 * count.
 */

export const CARD_FEATURES = [
  "colour",
  "font",
  "texture",
  "layout",
  "dark_mode",
  "custom_link",
] as const;
export type CardFeature = (typeof CARD_FEATURES)[number];

export const CARD_FEATURE_LABELS: Record<CardFeature, string> = {
  colour: "Colour",
  font: "Font",
  texture: "Texture",
  layout: "Layout",
  dark_mode: "Dark mode",
  custom_link: "Custom link",
};

export interface CardSettingsInput {
  profile_theme: unknown;
  card_dark_mode: boolean | null;
  custom_slug: string | null;
  phone: string | null;
  contact_email: string | null;
}

export interface CardCustomisation {
  features: Record<CardFeature, boolean>;
  /** Any of the features above. */
  customised: boolean;
  /** A phone or email shown on the card: content, counted on its own. */
  card_contact: boolean;
}

const filled = (v: unknown) => typeof v === "string" && v.trim() !== "";
const nonEmptyList = (v: unknown) => Array.isArray(v) && v.length > 0;

/** profile_theme may come back as an object or, from some rows, a JSON string. */
function themeOf(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof raw === "object" ? (raw as Record<string, unknown>) : {};
}

export function cardCustomisation(p: CardSettingsInput): CardCustomisation {
  const t = themeOf(p.profile_theme);
  const features: Record<CardFeature, boolean> = {
    colour: filled(t.accent) || filled(t.button_color),
    font: filled(t.font) && t.font !== "inter",
    texture: filled(t.texture) && t.texture !== "none",
    layout: nonEmptyList(t.section_order) || nonEmptyList(t.hidden_sections),
    dark_mode: p.card_dark_mode === true,
    custom_link: filled(p.custom_slug),
  };
  return {
    features,
    customised: CARD_FEATURES.some((f) => features[f]),
    card_contact: filled(p.phone) || filled(p.contact_email),
  };
}

export interface CardUsageRow {
  user_id: number;
  name: string;
  signed_up: string;
  /** The address the card is shared at. */
  card_path: string;
  features: Record<CardFeature, boolean>;
  customised: boolean;
  card_contact: boolean;
  profile_updated: string | null;
}

export interface CardUsageResponse {
  freelancers: number;
  customised: number;
  card_contact: number;
  by_feature: Record<CardFeature, number>;
  rows: CardUsageRow[];
}

/** Totals for the tiles, from the rows. */
export function summariseCardUsage(rows: CardUsageRow[]): Omit<CardUsageResponse, "rows"> {
  const by_feature = Object.fromEntries(CARD_FEATURES.map((f) => [f, 0])) as Record<
    CardFeature,
    number
  >;
  let customised = 0;
  let card_contact = 0;
  for (const r of rows) {
    if (r.customised) customised++;
    if (r.card_contact) card_contact++;
    for (const f of CARD_FEATURES) if (r.features[f]) by_feature[f]++;
  }
  return { freelancers: rows.length, customised, card_contact, by_feature };
}
