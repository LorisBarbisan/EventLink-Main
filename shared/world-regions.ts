/**
 * Regions for the country filter: groupings the events industry works in
 * (EMEA, DACH, Benelux…) and broad parts of the world. Country names are the
 * exact names the country picker stores (client/src/components/ui/country-
 * select.tsx); a test keeps the two in step. A country can sit in several
 * regions (Egypt is in Africa and the Middle East).
 *
 * A filter is a list of selections — country names and "region:<key>" — sent
 * as one string joined by "|" (country names can contain commas).
 */

export interface WorldRegion {
  key: string;
  label: string;
  countries: readonly string[];
}

const EUROPE = [
  "Albania",
  "Andorra",
  "Armenia",
  "Austria",
  "Azerbaijan",
  "Belarus",
  "Belgium",
  "Bosnia and Herzegovina",
  "Bulgaria",
  "Croatia",
  "Cyprus",
  "Czech Republic",
  "Denmark",
  "Estonia",
  "Finland",
  "France",
  "Georgia",
  "Germany",
  "Greece",
  "Hungary",
  "Iceland",
  "Ireland",
  "Italy",
  "Latvia",
  "Liechtenstein",
  "Lithuania",
  "Luxembourg",
  "Malta",
  "Moldova",
  "Monaco",
  "Montenegro",
  "Netherlands",
  "North Macedonia",
  "Norway",
  "Poland",
  "Portugal",
  "Romania",
  "Russia",
  "San Marino",
  "Serbia",
  "Slovakia",
  "Slovenia",
  "Spain",
  "Sweden",
  "Switzerland",
  "Turkey",
  "Ukraine",
  "United Kingdom",
] as const;

const MIDDLE_EAST = [
  "Bahrain",
  "Egypt",
  "Iran",
  "Iraq",
  "Israel",
  "Jordan",
  "Kuwait",
  "Lebanon",
  "Oman",
  "Qatar",
  "Saudi Arabia",
  "Syria",
  "United Arab Emirates",
  "Yemen",
] as const;

const AFRICA = [
  "Algeria",
  "Angola",
  "Benin",
  "Botswana",
  "Burkina Faso",
  "Burundi",
  "Cabo Verde",
  "Cameroon",
  "Central African Republic",
  "Chad",
  "Comoros",
  "Congo",
  "Congo, DR",
  "Côte d'Ivoire",
  "Djibouti",
  "Egypt",
  "Equatorial Guinea",
  "Eritrea",
  "Eswatini",
  "Ethiopia",
  "Gabon",
  "Gambia",
  "Ghana",
  "Guinea",
  "Guinea-Bissau",
  "Kenya",
  "Lesotho",
  "Liberia",
  "Libya",
  "Madagascar",
  "Malawi",
  "Mali",
  "Mauritania",
  "Mauritius",
  "Morocco",
  "Mozambique",
  "Namibia",
  "Niger",
  "Nigeria",
  "Rwanda",
  "São Tomé and Príncipe",
  "Senegal",
  "Seychelles",
  "Sierra Leone",
  "Somalia",
  "South Africa",
  "South Sudan",
  "Sudan",
  "Tanzania",
  "Togo",
  "Tunisia",
  "Uganda",
  "Zambia",
  "Zimbabwe",
] as const;

const OCEANIA = [
  "Australia",
  "Fiji",
  "Kiribati",
  "Marshall Islands",
  "Micronesia",
  "Nauru",
  "New Zealand",
  "Palau",
  "Papua New Guinea",
  "Samoa",
  "Solomon Islands",
  "Tonga",
  "Tuvalu",
  "Vanuatu",
] as const;

const ASIA = [
  "Afghanistan",
  "Bangladesh",
  "Bhutan",
  "Brunei",
  "Cambodia",
  "China",
  "India",
  "Indonesia",
  "Japan",
  "Kazakhstan",
  "Korea, North",
  "Korea, South",
  "Kyrgyzstan",
  "Laos",
  "Malaysia",
  "Maldives",
  "Mongolia",
  "Myanmar",
  "Nepal",
  "Pakistan",
  "Philippines",
  "Singapore",
  "Sri Lanka",
  "Taiwan",
  "Tajikistan",
  "Thailand",
  "Timor-Leste",
  "Turkmenistan",
  "Uzbekistan",
  "Vietnam",
] as const;

const LATIN_AMERICA = [
  "Antigua and Barbuda",
  "Argentina",
  "Bahamas",
  "Barbados",
  "Belize",
  "Bolivia",
  "Brazil",
  "Chile",
  "Colombia",
  "Costa Rica",
  "Cuba",
  "Dominica",
  "Dominican Republic",
  "Ecuador",
  "El Salvador",
  "Grenada",
  "Guatemala",
  "Guyana",
  "Haiti",
  "Honduras",
  "Jamaica",
  "Mexico",
  "Nicaragua",
  "Panama",
  "Paraguay",
  "Peru",
  "Saint Kitts and Nevis",
  "Saint Lucia",
  "Saint Vincent and the Grenadines",
  "Suriname",
  "Trinidad and Tobago",
  "Uruguay",
  "Venezuela",
] as const;

/** In the order the picker lists them: the industry groupings first, then the world. */
export const WORLD_REGIONS: readonly WorldRegion[] = [
  { key: "uk-ireland", label: "UK & Ireland", countries: ["United Kingdom", "Ireland"] },
  { key: "benelux", label: "Benelux", countries: ["Belgium", "Netherlands", "Luxembourg"] },
  { key: "dach", label: "DACH", countries: ["Germany", "Austria", "Switzerland"] },
  {
    key: "nordics",
    label: "Nordics",
    countries: ["Denmark", "Finland", "Iceland", "Norway", "Sweden"],
  },
  { key: "europe", label: "Europe", countries: EUROPE },
  { key: "middle-east", label: "Middle East", countries: MIDDLE_EAST },
  { key: "africa", label: "Africa", countries: AFRICA },
  {
    key: "emea",
    label: "EMEA",
    countries: [...new Set<string>([...EUROPE, ...MIDDLE_EAST, ...AFRICA])],
  },
  { key: "north-america", label: "North America", countries: ["United States", "Canada"] },
  { key: "latin-america", label: "Latin America & Caribbean", countries: LATIN_AMERICA },
  { key: "apac", label: "Asia-Pacific (APAC)", countries: [...ASIA, ...OCEANIA] },
  { key: "oceania", label: "Oceania", countries: OCEANIA },
];

const REGION_PREFIX = "region:";

export const regionSelection = (key: string) => `${REGION_PREFIX}${key}`;

export function regionFor(selection: string): WorldRegion | undefined {
  if (!selection.startsWith(REGION_PREFIX)) return undefined;
  const key = selection.slice(REGION_PREFIX.length);
  return WORLD_REGIONS.find((r) => r.key === key);
}

/** The selections in a filter string; "" and "all" mean no filter. */
export function decodeCountryFilter(value: string | null | undefined): string[] {
  if (!value || value === "all") return [];
  return [
    ...new Set(
      value
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean)
    ),
  ];
}

export function encodeCountryFilter(selections: readonly string[]): string {
  return [...new Set(selections.map((s) => s.trim()).filter(Boolean))].join("|");
}

/** Every country a filter covers: regions expanded, duplicates removed. Unknown regions are dropped. */
export function expandCountrySelections(selections: readonly string[]): string[] {
  const out = new Set<string>();
  for (const s of selections) {
    if (s.startsWith(REGION_PREFIX)) {
      for (const c of regionFor(s)?.countries ?? []) out.add(c);
    } else {
      out.add(s);
    }
  }
  return [...out];
}

/** What the filter button says: "All countries", the one choice, or the first two and a count. */
export function describeCountryFilter(selections: readonly string[]): string {
  const labels = selections.map((s) => regionFor(s)?.label ?? s);
  if (labels.length === 0) return "All countries";
  if (labels.length <= 2) return labels.join(", ");
  return `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`;
}
