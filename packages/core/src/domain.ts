import { parse as parsePublicSuffix } from "tldts";
import { stripTrailingChar } from "./string-utils";

export const KNOWN_BRANDS: Record<string, string> = {
  // User Requested & High Priority
  supabase: "supabase.com",
  oracle: "oracle.com",
  samsung: "samsung.com",
  unicornstore: "unicornstore.in",
  nvidia: "nvidia.com",
  ea: "ea.com",
  "electronic arts": "ea.com",
  fifa: "ea.com",
  origin: "ea.com",
  teamviewer: "teamviewer.com",
  anydesk: "anydesk.com",
  logmein: "logmein.com",

  // Global & US Banks / Financial Institutions
  chase: "chase.com",
  bankofamerica: "bankofamerica.com",
  bofa: "bankofamerica.com",
  wellsfargo: "wellsfargo.com",
  citibank: "citibank.com",
  citi: "citibank.com",
  capitalone: "capitalone.com",
  usbank: "usbank.com",
  pnc: "pnc.com",
  schwab: "schwab.com",
  fidelity: "fidelity.com",
  vanguard: "vanguard.com",
  etrade: "etrade.com",
  ally: "ally.com",
  discover: "discover.com",
  americanexpress: "americanexpress.com",
  amex: "americanexpress.com",

  // UK, European & International Banks
  hsbc: "hsbc.com",
  barclays: "barclays.com",
  santander: "santander.com",
  bnpparibas: "bnpparibas.com",
  ubs: "ubs.com",
  creditsuisse: "credit-suisse.com",
  monzo: "monzo.com",
  n26: "n26.com",
  starling: "starlingbank.com",
  revolut: "revolut.com",
  wise: "wise.com",

  // Indian Banks & Investment Apps
  hdfc: "hdfcbank.com",
  hdfcbank: "hdfcbank.com",
  icici: "icicibank.com",
  icicibank: "icicibank.com",
  sbi: "sbi.co.in",
  onlinesbi: "sbi.co.in",
  axis: "axisbank.com",
  axisbank: "axisbank.com",
  kotak: "kotak.com",
  kotakbank: "kotak.com",
  indusind: "indusind.com",
  yesbank: "yesbank.in",
  idfc: "idfcfirstbank.com",
  paytm: "paytm.com",
  phonepe: "phonepe.com",
  gpay: "pay.google.com",
  groww: "groww.in",
  zerodha: "zerodha.com",
  kite: "zerodha.com",

  // Major Tech & Hardware Giants
  apple: "apple.com",
  icloud: "apple.com",
  google: "google.com",
  gmail: "gmail.com",
  youtube: "youtube.com",
  microsoft: "microsoft.com",
  outlook: "outlook.com",
  hotmail: "outlook.com",
  amazon: "amazon.com",
  aws: "amazon.com",
  meta: "meta.com",
  facebook: "facebook.com",
  instagram: "instagram.com",
  whatsapp: "whatsapp.com",
  sony: "sony.com",
  amd: "amd.com",
  intel: "intel.com",
  dell: "dell.com",
  hp: "hp.com",
  lenovo: "lenovo.com",
  asus: "asus.com",
  acer: "acer.com",
  logitech: "logitech.com",
  corsair: "corsair.com",
  razer: "razer.com",

  // Cloud, Infrastructure & Hosting
  cloudflare: "cloudflare.com",
  digitalocean: "digitalocean.com",
  linode: "linode.com",
  hetzner: "hetzner.com",
  ovh: "ovh.com",
  scaleway: "scaleway.com",
  heroku: "heroku.com",
  render: "render.com",
  fly: "fly.io",
  vercel: "vercel.com",
  netlify: "netlify.com",
  firebase: "firebase.google.com",
  vultr: "vultr.com",
  backblaze: "backblaze.com",

  // Developer Tools, Package Managers & CI/CD
  github: "github.com",
  gitlab: "gitlab.com",
  bitbucket: "bitbucket.org",
  docker: "docker.com",
  kubernetes: "kubernetes.io",
  npm: "npmjs.com",
  pypi: "pypi.org",
  crates: "crates.io",
  rubygems: "rubygems.org",
  packagist: "packagist.org",
  postman: "postman.com",
  insomnia: "insomnia.rest",
  sentry: "sentry.io",
  datadog: "datadoghq.com",
  hashicorp: "hashicorp.com",
  terraform: "terraform.io",
  grafana: "grafana.com",
  prometheus: "prometheus.io",

  // AI, LLM & Machine Learning
  openai: "openai.com",
  chatgpt: "openai.com",
  anthropic: "anthropic.com",
  claude: "claude.ai",
  perplexity: "perplexity.ai",
  midjourney: "midjourney.com",
  huggingface: "huggingface.co",
  replicate: "replicate.com",
  runway: "runwayml.com",
  deepmind: "deepmind.google",
  cohere: "cohere.com",
  stability: "stability.ai",

  // E-Commerce, Retail & Payments
  stripe: "stripe.com",
  paypal: "paypal.com",
  razorpay: "razorpay.com",
  klarna: "klarna.com",
  square: "squareup.com",
  shopify: "shopify.com",
  ebay: "ebay.com",
  walmart: "walmart.com",
  target: "target.com",
  bestbuy: "bestbuy.com",
  aliexpress: "aliexpress.com",
  alibaba: "alibaba.com",
  etsy: "etsy.com",
  flipkart: "flipkart.com",
  myntra: "myntra.com",
  meesho: "meesho.com",

  // Social Media, Communication & Collaboration
  twitter: "twitter.com",
  x: "x.com",
  linkedin: "linkedin.com",
  reddit: "reddit.com",
  threads: "threads.net",
  pinterest: "pinterest.com",
  snapchat: "snapchat.com",
  tiktok: "tiktok.com",
  mastodon: "mastodon.social",
  bluesky: "bsky.app",
  slack: "slack.com",
  discord: "discord.com",
  telegram: "telegram.org",
  signal: "signal.org",
  zoom: "zoom.us",
  teams: "microsoft.com",

  // Productivity, SaaS & Design
  notion: "notion.so",
  figma: "figma.com",
  linear: "linear.app",
  trello: "trello.com",
  jira: "atlassian.com",
  confluence: "atlassian.com",
  atlassian: "atlassian.com",
  asana: "asana.com",
  monday: "monday.com",
  clickup: "clickup.com",
  airtable: "airtable.com",
  loom: "loom.com",
  miro: "miro.com",
  canva: "canva.com",
  adobe: "adobe.com",
  grammarly: "grammarly.com",
  zoominfo: "zoominfo.com",

  // Media, Streaming & Gaming
  netflix: "netflix.com",
  spotify: "spotify.com",
  hulu: "hulu.com",
  disney: "disneyplus.com",
  hbo: "hbomax.com",
  soundcloud: "soundcloud.com",
  audible: "audible.com",
  twitch: "twitch.tv",
  steam: "steampowered.com",
  epic: "epicgames.com",
  roblox: "roblox.com",
  playstation: "playstation.com",
  xbox: "xbox.com",
  nintendo: "nintendo.com",

  // Password Managers, Privacy & Mail
  vaultr: "vaultr.app",
  bitwarden: "bitwarden.com",
  onepassword: "1password.com",
  lastpass: "lastpass.com",
  dashlane: "dashlane.com",
  proton: "proton.me",
  protonmail: "proton.me",
  fastmail: "fastmail.com",
  zoho: "zoho.com",
  yahoo: "yahoo.com",
  nordvpn: "nordvpn.com",
  expressvpn: "expressvpn.com",
  surfshark: "surfshark.com",
  mullvad: "mullvad.net",

  // Publishing & CMS
  substack: "substack.com",
  medium: "medium.com",
  wordpress: "wordpress.com",
  wix: "wix.com",
  squarespace: "squarespace.com",
  ghost: "ghost.org",

  // Travel & Finance
  uber: "uber.com",
  airbnb: "airbnb.com",
  booking: "booking.com",
  binance: "binance.com",
  coinbase: "coinbase.com",
  kraken: "kraken.com",
};

export function cleanHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, "").trim();
}

export function resolveDomain(domain?: string | null, name?: string | null, url?: string | null): string {
  const d = (domain || "").toLowerCase().trim();
  const u = (url || "").toLowerCase().trim();
  const n = (name || "").toLowerCase().trim();

  // 1. Check if domain, url, or name indicates an android app entry (android, androidapp:// or android://)
  const isAndroidEntry =
    d === "android" ||
    d.startsWith("android") ||
    u.startsWith("android") ||
    d.includes("androidapp") ||
    u.includes("androidapp") ||
    n.includes("androidapp") ||
    d.includes("android://") ||
    u.includes("android://") ||
    n.includes("android://");

  if (isAndroidEntry) {
    return "androidapp";
  }

  // 2. Check explicit domain property
  if (d) {
    let target = d;
    if (!target.includes("://")) target = `https://${target}`;
    try {
      const parsed = new URL(target);
      if (parsed.hostname && parsed.hostname.includes(".")) {
        return cleanHostname(parsed.hostname);
      }
    } catch {
      const raw = d.split("/")[0].split(":")[0];
      if (raw.includes(".")) return cleanHostname(raw);
    }
  }

  // 3. Check entry URL property
  if (u) {
    let cleaned = u;
    if (!cleaned.includes("://")) cleaned = `https://${cleaned}`;
    try {
      const parsed = new URL(cleaned);
      if (parsed.hostname && parsed.hostname.includes(".")) {
        return cleanHostname(parsed.hostname);
      }
    } catch {
      /* ignore */
    }
  }

  // 4. Check entry name for domain patterns or brand names
  if (n) {
    if (n.includes(".")) {
      const parts = n.split(/\s+/);
      const withDot = parts.find((p) => p.includes(".") && !p.endsWith("."));
      if (withDot && !withDot.includes("androidapp") && !withDot.includes("android://")) {
        let cleaned = withDot;
        if (!cleaned.includes("://")) cleaned = `https://${cleaned}`;
        try {
          const parsed = new URL(cleaned);
          if (parsed.hostname && parsed.hostname.includes(".")) {
            return cleanHostname(parsed.hostname);
          }
        } catch {
          return cleanHostname(withDot);
        }
      }
    }

    // Match against known brands dictionary
    for (const [brand, domainVal] of Object.entries(KNOWN_BRANDS)) {
      if (n.includes(brand)) return domainVal;
    }
  }

  return "";
}

export function isWebProtocol(protocol?: string): boolean {
  if (!protocol) return false;
  const p = protocol.toLowerCase().trim();
  return p === "http:" || p === "https:" || p === "http" || p === "https";
}

const INTERNAL_BROWSER_HOSTS = new Set([
  "newtab",
  "new-tab-page",
  "blank",
  "about",
  "extensions",
  "settings",
  "flags",
  "history",
  "downloads",
  "bookmarks",
  "chrome",
  "edge",
  "chrome-extension",
  "chrome-untrusted",
]);

export function isInternalBrowserHost(hostname?: string): boolean {
  if (!hostname) return true;
  const h = hostname.toLowerCase().trim();
  if (!h || h.includes("://")) return true;
  return INTERNAL_BROWSER_HOSTS.has(h);
}

export function isWebPageUrl(rawUrl?: string): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  const str = rawUrl.trim().toLowerCase();

  // Explicitly ignore browser internal schemes and non-web protocols
  if (
    str.startsWith("chrome://") ||
    str.startsWith("chrome-extension://") ||
    str.startsWith("edge://") ||
    str.startsWith("about:") ||
    str.startsWith("file://") ||
    str.startsWith("view-source:") ||
    str.startsWith("brave://") ||
    str.startsWith("vivaldi://")
  ) {
    return false;
  }

  if (str.includes("://")) {
    try {
      const parsed = new URL(str);
      if (!isWebProtocol(parsed.protocol)) return false;
      if (isInternalBrowserHost(parsed.hostname)) return false;
      return true;
    } catch {
      return false;
    }
  }

  return !isInternalBrowserHost(str);
}

const IPV4_REGEX = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;

/**
 * Validates and canonicalizes an IPv6 literal (bare or bracketed) to RFC 5952 lowercase form.
 * Returns null for non-IPv6 inputs such as "db:5432" or "cafe:8080".
 */
function canonicalizeIpv6(raw: string): string | null {
  if (!raw) return null;
  let clean = raw.trim().toLowerCase();
  if (clean.startsWith("[") && clean.endsWith("]")) {
    clean = clean.slice(1, -1);
  }
  if (!clean || !clean.includes(":") || !/^[0-9a-f:.]+$/.test(clean)) {
    return null;
  }

  // Valid IPv6 addresses always contain at least 2 colons
  if (clean.split(":").length - 1 < 2) {
    return null;
  }

  const doubleColonParts = clean.split("::");
  if (doubleColonParts.length > 2) return null;

  const isHexHextet = (chunk: string) => /^[0-9a-f]{1,4}$/.test(chunk);
  const parseSide = (side: string, allowIpv4Tail: boolean): number => {
    if (!side) return 0;
    const chunks = side.split(":");
    let groups = 0;
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      if (!chunk) return -1;
      if (allowIpv4Tail && i === chunks.length - 1 && chunk.includes(".")) {
        if (!IPV4_REGEX.test(chunk)) return -1;
        groups += 2;
      } else if (isHexHextet(chunk)) {
        groups += 1;
      } else {
        return -1;
      }
    }
    return groups;
  };

  if (doubleColonParts.length === 2) {
    const leftGroups = parseSide(doubleColonParts[0], false);
    const rightGroups = parseSide(doubleColonParts[1], true);
    if (leftGroups < 0 || rightGroups < 0 || leftGroups + rightGroups >= 8) {
      return null;
    }
  } else {
    if (parseSide(clean, true) !== 8) return null;
  }

  try {
    const parsed = new URL(`http://[${clean}]`);
    const h = parsed.hostname.toLowerCase();
    if (h.startsWith("[") && h.endsWith("]")) {
      return h.slice(1, -1);
    }
  } catch {
    return null;
  }

  return clean;
}

/**
 * Detects whether a hostname string is an IPv4 or IPv6 address.
 */
export function isIpAddress(host: string): boolean {
  if (!host) return false;
  const clean = host.trim().toLowerCase().replace(/^\[/, "").replace(/\]$/, "");

  if (IPV4_REGEX.test(clean)) return true;
  return canonicalizeIpv6(clean) !== null;
}

const OPAQUE_NON_WEB_PREFIXES = [
  "chrome://",
  "chrome-extension://",
  "edge://",
  "about:",
  "file://",
  "view-source:",
  "brave://",
  "vivaldi://",
  "data:",
  "javascript:",
  "vbscript:",
  "blob:",
  "mailto:",
  "tel:",
  "androidapp:",
  "android://",
];

/**
 * Extracts a normalized domain hostname from a raw URL or domain string.
 * Parses URL authority before checking bracketed IPv6 syntax so URL paths/queries
 * cannot spoof internal hostnames.
 */
export function extractDomainHost(rawUrlOrDomain?: string): string {
  if (!rawUrlOrDomain || !rawUrlOrDomain.trim()) return "";
  const trimmed = rawUrlOrDomain.trim().toLowerCase();

  // Reject internal browser schemes and non-web protocols upfront
  if (OPAQUE_NON_WEB_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
    return "";
  }

  // Allow bare (or bare bracketed) IPv6 literals without scheme, canonicalizing form
  if (!trimmed.includes("://")) {
    const canonicalV6 = canonicalizeIpv6(trimmed);
    if (canonicalV6) {
      return canonicalV6;
    }
  }

  let parsed: URL;
  try {
    parsed = trimmed.includes("://")
      ? new URL(trimmed)
      : new URL(`https://${trimmed}`);
  } catch {
    return "";
  }

  if (!isWebProtocol(parsed.protocol)) {
    return "";
  }

  let host = stripTrailingChar(parsed.hostname.toLowerCase(), ".");
  if (!host) return "";

  // Accept bracketed notation only when the authority host itself is a valid IPv6 literal
  if (host.startsWith("[") || host.endsWith("]")) {
    if (host.startsWith("[") && host.endsWith("]")) {
      return canonicalizeIpv6(host.slice(1, -1)) || "";
    }
    return "";
  }

  if (!isIpAddress(host) && host.startsWith("www.")) {
    const { registrableDomain, isTrustedSuffix } = parseRegistrableHost(host);
    // Preserve "www" when it is itself the registrable tenant label (e.g. www.github.io)
    if (isTrustedSuffix ? host !== registrableDomain : host.slice(4).includes(".")) {
      host = host.slice(4);
    }
  }

  if (isInternalBrowserHost(host)) return "";
  return host;
}

/**
 * Resolves a hostname's registrable domain using the Mozilla Public Suffix List
 * (including private multi-tenant suffixes like github.io, vercel.app, qzz.io).
 */
function parseRegistrableHost(host: string): {
  registrableDomain: string | null;
  isTrustedSuffix: boolean;
} {
  if (!host || isIpAddress(host) || host === "localhost") {
    return { registrableDomain: null, isTrustedSuffix: false };
  }

  const parsed = parsePublicSuffix(host, { allowPrivateDomains: true });
  if (parsed.isIp || !parsed.domain) {
    return { registrableDomain: null, isTrustedSuffix: false };
  }

  const isTrustedSuffix = Boolean(parsed.isIcann || parsed.isPrivate);
  return {
    registrableDomain: isTrustedSuffix ? parsed.domain : null,
    isTrustedSuffix,
  };
}

/**
 * Derives the base root (registrable) domain for a given hostname.
 * - For IP addresses, localhost, or unknown/internal TLDs without a PSL suffix, returns the exact host itself.
 * - For multi-tenant private suffixes (e.g. app.alice.github.io), returns 'alice.github.io'.
 * - For ICANN multi-part ccTLDs (e.g. login.example.co.uk), returns 'example.co.uk'.
 */
export function getBaseRootDomain(hostname: string): string {
  if (!hostname) return "";
  const host = extractDomainHost(hostname);
  if (!host) return "";

  if (isIpAddress(host) || host === "localhost") {
    return host;
  }

  const { registrableDomain } = parseRegistrableHost(host);
  return registrableDomain || host;
}

/**
 * Splits a candidate string or array of strings into individual normalized domain or URL tokens.
 * Handles comma, semicolon, newline, and whitespace delimiters, trimming and removing empty entries.
 */
export function splitCandidateUrlsOrDomains(input?: any): string[] {
  if (!input) return [];
  const rawList: any[] = Array.isArray(input) ? input.flat(Infinity) : [input];
  const results: string[] = [];
  for (const raw of rawList) {
    if (!raw || typeof raw !== "string") continue;
    const tokens = raw.split(/[\s,;\n\r]+/);
    for (const token of tokens) {
      const trimmed = token.trim();
      if (trimmed) {
        results.push(trimmed);
      }
    }
  }
  return Array.from(new Set(results));
}

/**
 * Collects and splits all candidate URLs and domains from a vault item and its decrypted payload.
 * Inspects item.domain, item.url, item.urls, item.unencryptedPayload (domain, domains, url, urls),
 * and decrypted payload (domain, domains, url, urls).
 */
export function extractItemCandidateUrls(item: any, decrypted?: any): string[] {
  if (!item) return [];
  const sources: any[] = [];
  if (item.domain) sources.push(item.domain);
  if (item.url) sources.push(item.url);
  if (item.urls) sources.push(item.urls);
  if (item.unencryptedPayload?.domain) sources.push(item.unencryptedPayload.domain);
  if (item.unencryptedPayload?.domains) sources.push(item.unencryptedPayload.domains);
  if (item.unencryptedPayload?.url) sources.push(item.unencryptedPayload.url);
  if (item.unencryptedPayload?.urls) sources.push(item.unencryptedPayload.urls);
  if (decrypted?.domain) sources.push(decrypted.domain);
  if (decrypted?.domains) sources.push(decrypted.domains);
  if (decrypted?.url) sources.push(decrypted.url);
  if (decrypted?.urls) sources.push(decrypted.urls);

  return splitCandidateUrlsOrDomains(sources);
}

/**
 * Calculates a match score between a candidate URL/domain (from vault) and current page host.
 * 
 * Returns:
 * - 3: Exact host match (e.g., 192.168.1.50 == 192.168.1.50 regardless of port, or app.example.com == app.example.com)
 * - 2: Base domain match (saved: example.com, current: abc.example.com) [when allowBaseDomain is true]
 * - 1: Subdomain match (saved: abc.example.com, current: example.com or xyz.example.com) [when allowBaseDomain is true]
 * - 0: No match
 */
export function calculateDomainMatchScore(
  candidateUrlOrDomain: string,
  currentHostOrUrl: string,
  allowBaseDomain: boolean = true
): number {
  if (!candidateUrlOrDomain || !currentHostOrUrl) return 0;

  const candidateHost = extractDomainHost(candidateUrlOrDomain);
  const currentHost = extractDomainHost(currentHostOrUrl);

  if (!candidateHost || !currentHost) return 0;

  // Exact host match (matches across different ports, paths, and protocols, e.g. 192.168.1.100:8080 vs 192.168.1.100:3000, or app.example.com:443 vs app.example.com/login)
  if (candidateHost === currentHost) {
    return 3;
  }

  // IP addresses and localhost never have subdomains/base domains; only exact host matches
  if (isIpAddress(currentHost) || isIpAddress(candidateHost) || currentHost === "localhost" || candidateHost === "localhost") {
    return 0;
  }

  // If base domain matching is turned OFF, require exact host/subdomain match
  if (!allowBaseDomain) {
    return 0;
  }

  const candidateSuffix = parseRegistrableHost(candidateHost);
  const currentSuffix = parseRegistrableHost(currentHost);
  if (!candidateSuffix.isTrustedSuffix || !currentSuffix.isTrustedSuffix) {
    return 0;
  }

  const candidateRoot = candidateSuffix.registrableDomain;
  const currentRoot = currentSuffix.registrableDomain;

  if (!candidateRoot || !currentRoot) return 0;

  // Candidate is root domain, current page is subdomain (e.g. saved: example.com, current: abc.example.com)
  if (candidateHost === currentRoot) {
    return 2;
  }

  // Root domains match (e.g. saved: abc.example.com, current: example.com or xyz.example.com)
  if (candidateRoot === currentRoot) {
    return 1;
  }

  return 0;
}
