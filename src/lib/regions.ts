// Countries: ISO codes, English names and flag emoji.

const names = new Intl.DisplayNames(["en"], { type: "region" });

/** ISO 3166-1 codes that have a flag emoji. */
export const REGION_CODES = (
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR " +
  "BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ " +
  "EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW " +
  "GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY " +
  "KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV " +
  "MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY " +
  "QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG " +
  "TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW"
).split(" ");
const flagged = new Set(REGION_CODES);

/** Codes that sources use in place of the ISO ones. iptv-org uses UK. */
const CODE_ALIASES: Record<string, string> = { UK: "GB" };

/** A two-letter region code in capitals, or "" when the value isn't one. */
export function regionCode(code: unknown): string {
  const upper = (typeof code === "string" ? code : "").trim().toUpperCase();
  const known = CODE_ALIASES[upper] ?? upper;
  return /^[A-Z]{2}$/.test(known) ? known : "";
}

/** English name of a region, such as Bulgaria for BG, or "". */
export function regionName(code: unknown): string {
  const known = regionCode(code);
  if (!known) return "";
  const name = names.of(known);
  return !name || name === known ? "" : name;
}

/** Names that catalogs use beyond the ones `Intl` gives. */
const NAME_ALIASES: Record<string, string> = {
  usa: "US",
  "united states of america": "US",
  uk: "GB",
  "czech republic": "CZ",
  turkey: "TR",
  "hong kong": "HK",
  macau: "MO",
  macao: "MO",
  "ivory coast": "CI",
  palestine: "PS",
  burma: "MM",
  swaziland: "SZ",
  macedonia: "MK",
  "republic of macedonia": "MK",
  "democratic republic of the congo": "CD",
  "republic of the congo": "CG",
};
let byName: Map<string, string> | undefined;

/** Code for a country name such as "United States", or "" for names without one. */
export function codeForName(name: string): string {
  byName ??= new Map([
    ...REGION_CODES.map((code) => [regionName(code).toLowerCase(), code] as const),
    ...Object.entries(NAME_ALIASES),
  ]);
  return byName.get(name.trim().toLowerCase()) ?? "";
}

/** Flag emoji for a code, or "" for regions without one, such as Kosovo. */
export function flagEmoji(code: unknown): string {
  const known = regionCode(code);
  if (!flagged.has(known)) return "";
  // Regional indicator symbol letters start at U+1F1E6 for A.
  return String.fromCodePoint(...known.split("").map((c) => c.charCodeAt(0) + 0x1f1a5));
}

/** Countries for pickers, by name. */
export function countryOptions(): { value: string; label: string }[] {
  return REGION_CODES.map((code) => ({ value: code, label: regionName(code) || code })).sort(
    (a, b) => a.label.localeCompare(b.label),
  );
}
