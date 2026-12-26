// Script families for the competitor benchmark (see README.md).
//
// Each group is one script pair of the golden capture
// (`<system>-<lang>-<src>-<dst>-<year>`):
//
//   pair  the script pair every golden row of the group starts from
//         (the group's text is the concatenation of those rows' `src`)
//   map   the Interscript map for the throughput column — the map with the
//         most golden rows for the pair
//   sampleMap  the map whose word-length golden rows are the samples (the
//         pair's most-represented map with rows of 4+ characters); the same
//         as `map` when that map already has them
//   icu   the ICU transliterator for the same script (the generic
//         script-level transform; ICU also ships a few authority variants,
//         e.g. Russian-Latin/BGN)
//
// unidecode and anyascii take plain text per script — no per-group setup.

export const GROUPS = [
  {
    id: "cyrl",
    label: "Cyrillic",
    pair: ["Cyrl", "Latn"],
    map: "iso-rus-Cyrl-Latn-9-2026",
    sampleMap: "alalc-rus-Cyrl-Latn-2012",
    icu: "Cyrillic-Latin",
  },
  {
    id: "grek",
    label: "Greek",
    pair: ["Grek", "Latn"],
    map: "din-grc-Grek-Latn-31634-2011-t1",
    icu: "Greek-Latin",
  },
  {
    id: "deva",
    label: "Devanagari",
    pair: ["Deva", "Latn"],
    map: "iso-san-Deva-Latn-15919-2026",
    sampleMap: "bgnpcgn-nep-Deva-Latn-2011",
    icu: "Devanagari-Latin",
  },
  {
    id: "arab",
    label: "Arabic",
    pair: ["Arab", "Latn"],
    map: "alalc-ara-Arab-Latn-1997",
    icu: "Arabic-Latin",
  },
  {
    id: "hebr",
    label: "Hebrew",
    pair: ["Hebr", "Latn"],
    map: "iso-heb-Hebr-Latn-259-2-1994",
    sampleMap: "din-heb-Hebr-Latn-31636-2018",
    icu: "Hebrew-Latin",
  },
  {
    id: "thai",
    label: "Thai",
    pair: ["Thai", "Latn"],
    map: "iso-tha-Thai-Latn-11940-1998",
    icu: "Thai-Latin",
  },
  {
    id: "hani",
    label: "Han",
    pair: ["Hani", "Latn"],
    map: "odni-zho-Hani-Latn-2015",
    sampleMap: "alalc-zho-Hani-Latn-2012",
    icu: "Han-Latin",
  },
  {
    id: "hang",
    label: "Hangul",
    pair: ["Hang", "Latn"],
    map: "var-kor-Hang-Latn-mr-1939",
    sampleMap: "alalc-kor-Hang-Latn-1997",
    icu: "Hangul-Latin",
  },
  {
    id: "geor",
    label: "Georgian",
    pair: ["Geor", "Latn"],
    map: "iso-kat-Geor-Latn-9984-2026",
    icu: "Georgian-Latin",
  },
  {
    id: "armn",
    label: "Armenian",
    pair: ["Armn", "Latn"],
    map: "alalc-hye-Armn-Latn-2022",
    icu: "Armenian-Latin",
  },
]
