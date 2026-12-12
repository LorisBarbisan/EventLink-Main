import { describe, expect, it } from "vitest";
import { cardCustomisation, summariseCardUsage, type CardUsageRow } from "./card-usage";

const base = {
  profile_theme: null,
  card_dark_mode: false,
  custom_slug: null,
  phone: null,
  contact_email: null,
};

describe("cardCustomisation", () => {
  it("an untouched card is not customised", () => {
    for (const theme of [null, {}, "{}", "null", "not json"]) {
      const r = cardCustomisation({ ...base, profile_theme: theme });
      expect(r.customised).toBe(false);
      expect(r.card_contact).toBe(false);
    }
  });

  it("default values (Inter, no texture) don't count as choices", () => {
    const r = cardCustomisation({ ...base, profile_theme: { font: "inter", texture: "none" } });
    expect(r.customised).toBe(false);
  });

  it("reads each kind of choice", () => {
    const r = cardCustomisation({
      ...base,
      profile_theme: {
        accent: "#0F2C59",
        font: "playfair",
        texture: "grid",
        hidden_sections: ["kit"],
      },
      card_dark_mode: true,
      custom_slug: "alan",
    });
    expect(r.features).toEqual({
      colour: true,
      font: true,
      texture: true,
      layout: true,
      dark_mode: true,
      custom_link: true,
    });
    expect(r.customised).toBe(true);
  });

  it("a button colour alone, or a reordered layout alone, counts", () => {
    expect(cardCustomisation({ ...base, profile_theme: { button_color: "#fff" } }).customised).toBe(
      true
    );
    expect(
      cardCustomisation({ ...base, profile_theme: '{"section_order":["about","kit"]}' }).features
        .layout
    ).toBe(true);
  });

  it("card contact details are counted apart from customisation", () => {
    const r = cardCustomisation({ ...base, phone: "07700 900123" });
    expect(r.card_contact).toBe(true);
    expect(r.customised).toBe(false);
    expect(cardCustomisation({ ...base, contact_email: "  " }).card_contact).toBe(false);
  });
});

describe("summariseCardUsage", () => {
  it("totals the tiles", () => {
    const row = (o: Partial<CardUsageRow>): CardUsageRow => ({
      user_id: 1,
      name: "x",
      signed_up: "2026-01-01",
      card_path: "/card/1",
      features: {
        colour: false,
        font: false,
        texture: false,
        layout: false,
        dark_mode: false,
        custom_link: false,
      },
      customised: false,
      card_contact: false,
      profile_updated: null,
      ...o,
    });
    const s = summariseCardUsage([
      row({}),
      row({ customised: true, features: { ...row({}).features, colour: true, font: true } }),
      row({ card_contact: true }),
    ]);
    expect(s).toEqual({
      freelancers: 3,
      customised: 1,
      card_contact: 1,
      by_feature: {
        colour: 1,
        font: 1,
        texture: 0,
        layout: 0,
        dark_mode: 0,
        custom_link: 0,
      },
    });
  });
});
