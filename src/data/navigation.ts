/**
 * Single source of truth for site navigation: desktop nav, mobile
 * drawer groups, footer columns, and the footer runtime strip.
 * Base.astro imports this module; no link lists live in the layout.
 */

export interface NavLink {
  href: string
  label: string
}

export interface NavItem {
  href?: string
  label: string
  children?: NavLink[]
}

export interface DrawerGroup {
  label: string
  links: NavLink[]
}

export interface FooterColumn {
  label: string
  links: NavLink[]
}

export const NAV_USE_CASES: NavLink[] = [
  { href: "/use-cases", label: "Overview" },
  { href: "/use-cases/libraries", label: "Libraries & archives" },
  { href: "/use-cases/geospatial", label: "Geospatial & standards" },
  { href: "/use-cases/newsrooms", label: "Newsrooms" },
  { href: "/use-cases/academic", label: "Academic citations" },
  { href: "/use-cases/passports", label: "Passports & identity" },
  { href: "/use-cases/genealogy", label: "Genealogy" },
  { href: "/use-cases/vocalization", label: "Voice & language models" },
]

export const NAV_MAPS_AND_STANDARDS: NavLink[] = [
  { href: "/maps", label: "Map catalogue" },
  { href: "/authorities", label: "Authorities" },
  { href: "/standards/ics-630-01", label: "ICS 630-01" },
  { href: "/scripts", label: "Scripts" },
]

export const NAV_MODELS: NavLink[] = [
  { href: "/ml", label: "Model catalogue" },
  { href: "/vocalization", label: "Vocalization suite" },
  { href: "/neural", label: "Neural demo" },
  { href: "/docs/phonological-layer", label: "Phonological layer" },
]

export const NAV_TOOLS: NavLink[] = [
  { href: "/playground", label: "Playground" },
  { href: "/compare", label: "Compare" },
  { href: "/diff", label: "Diff" },
  { href: "/batch", label: "Batch" },
  { href: "/detect", label: "Detect" },
  { href: "/marc", label: "MARC" },
  { href: "/subtitles", label: "Subtitles" },
]

export const NAV_DEVELOPERS: NavLink[] = [
  { href: "/docs", label: "Docs" },
  { href: "/docs/Libraries", label: "Libraries & SDKs" },
  { href: "/api", label: "API" },
  { href: "https://api.interscript.org/docs", label: "API reference" },
  { href: "/openapi.json", label: "OpenAPI" },
  { href: "/benchmarks", label: "Benchmarks" },
  { href: "/status", label: "Status" },
]

export const NAV_PROJECT: NavLink[] = [
  { href: "/about", label: "About" },
  { href: "/blog", label: "Blog" },
  { href: "/contributing", label: "Contributing" },
]

export const navItems: NavItem[] = [
  { href: "/demo", label: "Try it" },
  { label: "Use cases", children: NAV_USE_CASES },
  { label: "Maps & standards", children: NAV_MAPS_AND_STANDARDS },
  { label: "Models", children: NAV_MODELS },
  { label: "Tools", children: NAV_TOOLS },
  { label: "Developers", children: NAV_DEVELOPERS },
  { label: "Project", children: NAV_PROJECT },
]

export const drawerGroups: DrawerGroup[] = [
  {
    label: "Try it",
    links: [{ href: "/demo", label: "Live transliteration" }],
  },
  { label: "Use cases", links: NAV_USE_CASES },
  { label: "Maps & standards", links: NAV_MAPS_AND_STANDARDS },
  { label: "Models", links: NAV_MODELS },
  { label: "Tools", links: NAV_TOOLS },
  { label: "Developers", links: NAV_DEVELOPERS },
  { label: "Project", links: NAV_PROJECT },
]

export const footerColumns: FooterColumn[] = [
  {
    label: "Use cases",
    links: [{ href: "/use-cases", label: "All use cases" }, ...NAV_USE_CASES.slice(1)],
  },
  {
    label: "Product",
    links: [
      { href: "/maps", label: "Maps" },
      { href: "/authorities", label: "Authorities" },
      { href: "/standards/ics-630-01", label: "ICS 630-01" },
      { href: "/scripts", label: "Scripts" },
      { href: "/ml", label: "Model catalogue" },
      { href: "/vocalization", label: "Vocalization suite" },
      { href: "/demo", label: "Live demo" },
      { href: "/playground", label: "Playground" },
    ],
  },
  {
    label: "Developers",
    links: [
      { href: "/docs", label: "Docs" },
      { href: "/docs/Libraries", label: "Libraries & SDKs" },
      { href: "/api", label: "API" },
      { href: "https://api.interscript.org/docs", label: "API reference" },
      { href: "/openapi.json", label: "OpenAPI" },
      { href: "/benchmarks", label: "Benchmarks" },
      { href: "/status", label: "Status" },
      { href: "/contributing", label: "Contributing" },
    ],
  },
  {
    label: "Project",
    links: [
      { href: "/about", label: "About & funding" },
      { href: "/blog", label: "Blog" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
      {
        href: "https://github.com/interscript/interscript.org/blob/main/SECURITY.md",
        label: "Security policy",
      },
      { href: "https://www.ribose.com", label: "Ribose" },
    ],
  },
]

/**
 * Verified package and entry-point URLs. The Python link points at the
 * latest GitHub Release because PyPI still resolves `interscript` to 0.1.0.
 */
export const runtimeLinks: NavLink[] = [
  { href: "https://rubygems.org/gems/interscript", label: "RubyGems: interscript" },
  { href: "https://www.npmjs.com/package/interscript", label: "npm: interscript" },
  { href: "https://crates.io/crates/interscript", label: "crates.io: interscript" },
  {
    href: "https://github.com/interscript/interscript-py/releases/tag/v0.3.6",
    label: "Python v0.3.6 release",
  },
  { href: "/api#cli", label: "CLI" },
  { href: "/api", label: "API" },
]

export const runtimeNote =
  "Python wheels ship on the v0.3.6 GitHub Release; on PyPI, interscript still resolves to the old 0.1.0."
