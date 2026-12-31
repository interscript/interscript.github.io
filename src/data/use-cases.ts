/**
 * Use-case records shared by the /use-cases hub, the per-case landing
 * pages (/use-cases/[slug]), the home page, and the navigation footer.
 * System codes must exist in src/data/maps-catalogue.json.
 */

export interface UseCaseSystem {
  code: string
  label: string
}

export interface UseCaseTool {
  href: string
  label: string
  note: string
}

export interface UseCaseLink {
  href: string
  label: string
  note: string
}

export interface UseCase {
  slug: string
  navLabel: string
  title: string
  job: string
  summary: string
  body: string
  systems: UseCaseSystem[]
  exampleInput: string
  exampleOutput: string
  exampleLabel?: string
  tools: UseCaseTool[]
  authorityHeading: string
  authorityNote: string
  authorities: UseCaseLink[]
  privacy: string
}

export const useCases: UseCase[] = [
  {
    slug: "libraries",
    navLabel: "Libraries & archives",
    title: "Library catalogs (MARC)",
    job: "Romanize MARC access points in the authority tables catalogers already cite.",
    summary:
      "Cataloging authorities use specific romanization standards. Interscript makes it easy to convert author names and titles consistently across collections.",
    systems: [
      { code: "alalc-rus-Cyrl-Latn-2012", label: "ALA-LC Russian (2012)" },
      { code: "alalc-amh-Ethi-Latn-2011", label: "ALA-LC Amharic (2011)" },
      { code: "alalc-ara-Arab-Latn-1997", label: "ALA-LC Arabic (1997)" },
    ],
    exampleInput: "Достоевский",
    exampleOutput: "Dostoevskiĭ",
    body: "MARC 21 records encode the script of the work; catalogers romanize the access points using ALA-LC rules so readers can find materials across writing systems. Interscript gives libraries a single, versioned source of truth.",
    tools: [
      {
        href: "/marc",
        label: "MARC romanization tool",
        note: "Paste text-mode MARC fields and get parallel 880 fields with ALA-LC romanizations.",
      },
      {
        href: "/batch",
        label: "Batch transliteration",
        note: "Romanize a column of author names from a MARC export and get CSV back.",
      },
    ],
    authorityHeading: "ALA-LC sets the cataloging form.",
    authorityNote:
      "ALA-LC romanization tables are the dominant standard in North American library cataloging, and MARC 21 reserves the 880 field for the romanized parallel of a vernacular field.",
    authorities: [
      {
        href: "/authorities/alalc",
        label: "ALA-LC",
        note: "American Library Association – Library of Congress romanization tables",
      },
      {
        href: "/authorities/iso",
        label: "ISO",
        note: "ISO 9, ISO 233, ISO 259, ISO 843 and other ISO romanization standards",
      },
    ],
    privacy:
      "The MARC and batch tools run in your browser via a Web Worker — nothing is uploaded, so acquisition records in progress and restricted collections stay local.",
  },
  {
    slug: "passports",
    navLabel: "Passports & identity",
    title: "Passports & ID documents",
    job: "Produce MRZ-ready romanizations that match ICAO 9303 exactly.",
    summary:
      "ICAO 9303 defines the machine-readable zone. Issuing countries transliterate local-script names into the MRZ following strict character mappings.",
    systems: [
      { code: "icao-ukr-Cyrl-Latn-9303", label: "ICAO Ukrainian (9303)" },
      { code: "icao-bul-Cyrl-Latn-9303", label: "ICAO Bulgarian (9303)" },
      { code: "icao-fas-Arab-Latn-9303", label: "ICAO Persian (9303)" },
    ],
    exampleInput: "ОЛЕКСАНДР",
    exampleOutput: "OLEKSANDR",
    body: "The MRZ of a passport must be unambiguously parseable. ICAO 9303 transliteration strips diacritics and maps source-script characters to a restricted ASCII set. Interscript's ICAO maps give you that exact mapping.",
    tools: [
      {
        href: "/batch",
        label: "Batch transliteration",
        note: "Romanize a list of holder names through an ICAO map and export CSV.",
      },
      {
        href: "/api",
        label: "REST API",
        note: "Call the same ICAO map from issuance or verification pipelines — no account, no key.",
      },
      {
        href: "/demo",
        label: "Live transliteration",
        note: "Type a name and watch the ICAO map produce the MRZ-ready form.",
      },
    ],
    authorityHeading: "ICAO 9303 defines the machine-readable zone.",
    authorityNote:
      "ICAO Document 9303 defines the machine-readable travel document standard used in passports and ID cards worldwide; its transliteration rules map source-script names into a restricted ASCII set suitable for OCR and the MRZ.",
    authorities: [
      {
        href: "/authorities/icao",
        label: "ICAO",
        note: "Document 9303 — machine-readable travel documents (MRTD)",
      },
    ],
    privacy:
      "The browser tools run locally — nothing is uploaded. Pipelines that must stay in-network can embed the same engine through the Ruby, Rust, Python, and TypeScript libraries.",
  },
  {
    slug: "newsrooms",
    navLabel: "Newsrooms",
    title: "Newsroom style guides",
    job: "Keep foreign names spelled the way your style guide says, every time.",
    summary:
      "AP, Reuters, and the BBC each romanize foreign names differently — readers expect consistency within a publication. Interscript lets a newsroom encode its house style.",
    systems: [
      { code: "bgnpcgn-rus-Cyrl-Latn-1947", label: "BGN/PCGN Russian (1947)" },
      { code: "bgnpcgn-ara-Arab-Latn-1956", label: "BGN/PCGN Arabic (1956)" },
      { code: "bgnpcgn-zho-Hans-Latn-1979", label: "BGN/PCGN Chinese (1979)" },
    ],
    exampleInput: "بغداد",
    exampleOutput: "Baghdad",
    body: "BGN/PCGN has long been the de-facto standard for English-language newsrooms covering geographic names. The same machinery can power byline consistency, search indexing, and archive deduplication.",
    tools: [
      {
        href: "/compare",
        label: "Compare systems",
        note: "Put BGN/PCGN, ISO, ALA-LC, and ODNI side by side on the same name.",
      },
      {
        href: "/subtitles",
        label: "Subtitles & captions",
        note: "Transliterate .srt and .vtt dialogue while preserving timestamps.",
      },
    ],
    authorityHeading: "BGN/PCGN is the newsroom default.",
    authorityNote:
      "BGN/PCGN is a joint product of the U.S. Board on Geographic Names and the Permanent Committee on Geographical Names for British Official Use; ODNI publishes the U.S. intelligence community's counterpart standards.",
    authorities: [
      {
        href: "/authorities/bgnpcgn",
        label: "BGN/PCGN",
        note: "Board on Geographic Names / Permanent Committee on Geographical Names",
      },
      {
        href: "/authorities/odni",
        label: "ODNI",
        note: "Office of the Director of National Intelligence romanization standards",
      },
    ],
    privacy:
      "Pasted names and subtitle files never leave your browser — the compare, batch, and subtitles tools run locally, in a Web Worker.",
  },
  {
    slug: "academic",
    navLabel: "Academic citations",
    title: "Academic citations",
    job: "Cite every non-Latin source in the romanization your journal requires.",
    summary:
      "Chicago, MLA, and APA each prescribe specific romanization systems for non-Latin source scripts. Get them right consistently with one tool.",
    systems: [
      { code: "iso-rus-Cyrl-Latn-9-1995", label: "ISO 9 Russian (1995)" },
      { code: "iso-hin-Deva-Latn-15919-2001", label: "ISO 15919 Devanagari" },
      { code: "var-pra-Deva-Latn-iast-1912", label: "IAST Prakrit/Sanskrit" },
    ],
    exampleInput: "महात्मा गांधी",
    exampleOutput: "mahātmā gāṁdhī",
    body: "Indological journals typically require ISO 15919 or IAST. Slavistics journals use ISO 9 or ALA-LC. Scholars switching between fields spend real time re-romanizing the same names — Interscript lets them encode the chosen system once.",
    tools: [
      {
        href: "/diff",
        label: "Map diff",
        note: "Compare two systems rule by rule — ISO 9 against ALA-LC, or ISO 15919 against IAST.",
      },
      {
        href: "/compare",
        label: "Compare systems",
        note: "See how each authority romanizes the same title or author.",
      },
      {
        href: "/batch",
        label: "Batch transliteration",
        note: "Run a bibliography of source-script titles through ISO 15919, ISO 9, or IAST.",
      },
    ],
    authorityHeading: "ISO standards and IAST cover the citations.",
    authorityNote:
      "Chicago, MLA, and APA each prescribe specific romanization systems for non-Latin scripts. Indological journals typically require ISO 15919 or IAST, while Slavistics journals use ISO 9 or ALA-LC.",
    authorities: [
      {
        href: "/authorities/iso",
        label: "ISO",
        note: "ISO 9, ISO 233, ISO 259, ISO 843, ISO 15919 and other ISO standards",
      },
      {
        href: "/authorities/var",
        label: "Variation systems",
        note: "Research and experimental systems, including IAST",
      },
    ],
    privacy:
      "Browser tools run locally — draft citations, unpublished titles, and bibliography exports stay on your machine.",
  },
  {
    slug: "geospatial",
    navLabel: "Geospatial & standards",
    title: "Geographic names (geocoding)",
    job: "Normalize place names across scripts with UNGEGN and BGN systems.",
    summary:
      "Map services need consistent handling of place names in different scripts. The UN Group of Experts on Geographical Names (UNGEGN) publishes romanization systems used by national mapping agencies.",
    systems: [
      { code: "un-rus-Cyrl-Latn-1987", label: "UN Russian (1987)" },
      { code: "un-hin-Deva-Latn-2016", label: "UN Hindi (2016)" },
      { code: "un-tam-Taml-Latn-1972", label: "UN Tamil (1972)" },
    ],
    exampleInput: "Горбачёв",
    exampleOutput: "Gorbachëv",
    body: "OpenStreetMap, Google Maps, and the US Board on Geographic Names all rely on UNGEGN systems. Interscript provides them as machine-readable maps so geocoders can normalize inputs consistently.",
    tools: [
      {
        href: "/batch",
        label: "Batch transliteration",
        note: "Normalize a gazetteer or place-name list through a UNGEGN system.",
      },
      {
        href: "/compare",
        label: "Compare systems",
        note: "See where UNGEGN, BGN, and national systems differ on the same place.",
      },
      {
        href: "/api",
        label: "REST API",
        note: "Normalize geocoder inputs programmatically — no account, no key.",
      },
    ],
    authorityHeading: "UNGEGN and BGN map the place names.",
    authorityNote:
      "UNGEGN publishes romanization systems used by national mapping agencies, the UN itself, and cartographic organizations worldwide; the U.S. Board on Geographic Names publishes the complementary BGN systems.",
    authorities: [
      {
        href: "/authorities/un",
        label: "UNGEGN",
        note: "United Nations Group of Experts on Geographical Names",
      },
      {
        href: "/authorities/bgn",
        label: "BGN",
        note: "U.S. Board on Geographic Names",
      },
    ],
    privacy:
      "Browser tools run locally, and the REST API processes requests in memory without an account or key.",
  },
  {
    slug: "genealogy",
    navLabel: "Genealogy",
    title: "Genealogy & family history",
    job: "Find one ancestor across records romanized under different conventions.",
    summary:
      "Family records span multiple scripts across generations — a great-grandparent's name recorded in Cyrillic, their immigration papers in Latin, ship manifests in a third convention.",
    systems: [
      { code: "odni-rus-Cyrl-Latn-2015", label: "ODNI Russian (2015)" },
      { code: "bgnpcgn-ell-Grek-Latn-1962", label: "BGN/PCGN Greek (1962)" },
      { code: "alalc-amh-Ethi-Latn-2011", label: "ALA-LC Amharic (2011)" },
    ],
    exampleInput: "Ελευθερίου",
    exampleOutput: "Eleutheriou",
    body: "Genealogy tools can offer multiple romanizations of the same source-script name so descendants searching across records can find matches under any convention.",
    tools: [
      {
        href: "/detect",
        label: "Detect transliteration system",
        note: "Paste a source-script name and an observed Latin form to find which system produced it.",
      },
      {
        href: "/batch",
        label: "Batch transliteration",
        note: "Convert a surname list to one romanization for cross-record matching.",
      },
    ],
    authorityHeading: "ODNI systems and ICS 630-01 set the standard.",
    authorityNote:
      "ODNI issued ICS 630-01, the Foreign Language Transliteration Standards, with language-specific annexes; the BGN/PCGN and ALA-LC tables cover many of the other records family historians encounter.",
    authorities: [
      {
        href: "/authorities/odni",
        label: "ODNI",
        note: "Office of the Director of National Intelligence (2015 systems)",
      },
      {
        href: "/standards/ics-630-01",
        label: "ICS 630-01",
        note: "ODNI Foreign Language Transliteration Standards and annexes",
      },
      {
        href: "/authorities/bgnpcgn",
        label: "BGN/PCGN",
        note: "Board on Geographic Names / Permanent Committee on Geographical Names",
      },
    ],
    privacy:
      "Browser tools run locally — family records and personal names never leave your machine.",
  },
  {
    slug: "vocalization",
    navLabel: "Voice & language models",
    title: "Voice & language models",
    job: "Restore the vowels and phonemes a map cannot infer.",
    summary:
      "Some conversions have no committee: the haraqat a scribe left out, the nikud of unpointed Hebrew, unwritten Thai read as phonemes. Those are learned — and ship as checksummed neural models under the same discipline as the maps.",
    systems: [
      { code: "bgnpcgn-ara-Arab-Latn-1956", label: "BGN/PCGN Arabic (1956)" },
      { code: "alalc-heb-Hebr-Latn-2011", label: "ALA-LC Hebrew (2011)" },
      { code: "bgnpcgn-urd-Arab-Latn-2007", label: "BGN/PCGN Urdu (2007)" },
      { code: "bgnpcgn-tha-Thai-Latn-2002", label: "BGN/PCGN Thai (2002)" },
    ],
    exampleInput: "ואם הזה, כשר",
    exampleOutput: "וְאִם הִזָּה, כָּשֵׁר",
    exampleLabel: "Conformance vector · heb-vocalized-plane-3.0",
    body: "The vocalization suite covers Hebrew (heb-vocalized-plane-3.0, DER 6.6078), Urdu (urd-vocalized-2.1, CER 3.632%), and Persian (fas-vocalized-base-1.0 and the poetry-register specialist fas-vocalized-poetry-1.0), plus the joint Hebrew + Urdu model multi-vocalized-base-1.0. Arabic diacritization and the Thai, Khmer, and Urdu grapheme-to-phoneme models sit in the broader neural catalogue. Each id resolves from the models.yaml index, verifies its sha256 on every load, and runs locally with byte-identical output from TypeScript, Ruby, and Python.",
    tools: [
      {
        href: "/vocalization",
        label: "The vocalization suite",
        note: "Hebrew, Urdu, and Persian models with measured gates and release records.",
      },
      {
        href: "/neural",
        label: "Neural demo",
        note: "Run diacritization and vocalization models locally in your browser.",
      },
      {
        href: "/playground",
        label: "Playground",
        note: "Vocalize first, then transliterate — the full two-layer stack on one page.",
      },
      {
        href: "/ml",
        label: "Model catalogue",
        note: "Every model, every measured score, and its release artifact.",
      },
    ],
    authorityHeading: "No committee publishes these conversions.",
    authorityNote:
      "Each model ships under a pre-registered error budget, a checksum-verified IMF v1 artifact, and measured metrics quoted from its release record. No language model is used as a teacher — language-model teachers hallucinate diacritics.",
    authorities: [
      {
        href: "/docs/phonological-layer",
        label: "Phonological layer",
        note: "How maps and neural models compose",
      },
      {
        href: "/docs/How_we_measure",
        label: "How we measure",
        note: "The measurement protocol behind every published number",
      },
      {
        href: "/ml",
        label: "The neural layer",
        note: "The full catalogue, contract, and IMF v1 artifact format",
      },
    ],
    privacy:
      "Model artifacts download once, are sha256-verified on every load, and run locally — no server involved. The browser demos run off the main thread; a REST endpoint is there when you want it.",
  },
]
