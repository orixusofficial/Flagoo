const sovereignCodes = `
AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ
CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET
FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HN HR HT HU ID IE IL IN IQ IR IS IT
JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME
MG MH MK ML MM MN MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH
PK PL PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY
SZ TD TG TH TJ TL TM TN TO TR TT TV TZ UA UG US UY UZ VA VC VE VN VU WS YE ZA ZM ZW
`.trim().split(/\s+/)

const additionalCodes = `AI AW AX BM CK CW FK FO GI GL GU HK IM JE KY MO MP MS NU PF PN PR SX TC TW VG VI WF`.split(' ')

const english = new Intl.DisplayNames(['en'], { type: 'region' })
const displayNames: Record<string, string> = {
  CD: 'DR Congo',
  CG: 'Republic of the Congo',
  CZ: 'Czechia',
  GB: 'United Kingdom',
  HK: 'Hong Kong',
  MO: 'Macao',
  PS: 'Palestine',
  SZ: 'Eswatini',
  TL: 'Timor-Leste',
  TR: 'Türkiye',
  US: 'United States',
  VA: 'Vatican City',
  VG: 'British Virgin Islands',
  VI: 'U.S. Virgin Islands',
}

const aliases: Record<string, string[]> = {
  BO: ['Plurinational State of Bolivia'],
  CD: ['DRC', 'Congo-Kinshasa', 'Democratic Republic of the Congo'],
  CG: ['Congo-Brazzaville'],
  CI: ["Cote d'Ivoire", 'Ivory Coast'],
  CV: ['Cape Verde'],
  CZ: ['Czech Republic'],
  GB: ['UK', 'U.K.', 'United Kingdom of Great Britain and Northern Ireland'],
  KN: ['Saint Kitts and Nevis'],
  KP: ["Democratic People's Republic of Korea", 'DPRK'],
  KR: ['Republic of Korea', 'ROK'],
  LA: ['Lao PDR', "Lao People's Democratic Republic"],
  LC: ['Saint Lucia'],
  MM: ['Burma'],
  MO: ['Macau'],
  PS: ['State of Palestine', 'Palestinian Territories'],
  RU: ['Russian Federation'],
  SH: ['Saint Helena', 'St Helena', 'Saint Helena, Ascension and Tristan da Cunha'],
  ST: ['Sao Tome and Principe'],
  SZ: ['Swaziland'],
  TL: ['East Timor'],
  TR: ['Turkey'],
  TZ: ['United Republic of Tanzania'],
  US: ['USA', 'U.S.A.', 'US', 'U.S.', 'United States of America'],
  VA: ['Vatican', 'Holy See'],
  VC: ['Saint Vincent and the Grenadines'],
  VN: ['Viet Nam'],
}

export function normalizeCountryName(value: string) {
  return value.normalize('NFD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replace(/[.'’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export const countries = [...sovereignCodes, ...additionalCodes].map((code) => {
  const name = displayNames[code] ?? english.of(code) ?? code
  return { code, name, searchNames: [name, ...(aliases[code] ?? [])].map(normalizeCountryName) }
}).sort((left, right) => left.name.localeCompare(right.name, 'en'))

export type Country = (typeof countries)[number]

const countriesByName = new Map<string, Country>()
for (const country of countries) {
  for (const name of country.searchNames) {
    if (!countriesByName.has(name)) countriesByName.set(name, country)
  }
}

export function findCountry(query: string) {
  return countriesByName.get(normalizeCountryName(query))
}

export function suggestCountries(query: string) {
  const term = normalizeCountryName(query)
  if (!term) return []

  const limit = 6
  const exact: Country[] = []
  const prefixes: Country[] = []
  const partial: Country[] = []
  for (const country of countries) {
    const { searchNames } = country
    if (searchNames.includes(term)) {
      exact.push(country)
      if (exact.length === limit) return exact
    } else if (exact.length + prefixes.length < limit && searchNames.some((name) => name.startsWith(term))) {
      prefixes.push(country)
    } else if (exact.length + prefixes.length + partial.length < limit && searchNames.some((name) => name.includes(term))) {
      partial.push(country)
    }
  }
  return [...exact, ...prefixes, ...partial].slice(0, limit)
}

