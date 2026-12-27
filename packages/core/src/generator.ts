/**
 * Pure password generation logic (no framework dependencies).
 * Portable across web, extensions, Node, and mobile.
 */

import { EFF_WORDS, EFF_WORD_SET } from "./eff-wordlist";
export { EFF_WORDS };

const LOWER  = "abcdefghijklmnopqrstuvwxyz";
const UPPER  = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";
const SYMS   = "!@#$%^&*()-_=+[]{}|;:,.<>?";

export type GeneratorMode = "random" | "passphrase" | "pin" | "pattern";

export interface RandomOptions {
  length: number;
  useLower: boolean;
  useUpper: boolean;
  useDigits: boolean;
  useSymbols: boolean;
  pronounceable: boolean;
  minUpper: number;
  minDigits: number;
  minSymbols: number;
  exclude: string;
}

export interface PassphraseOptions {
  wordCount: number;
  separator: string;
  capitalize: boolean;
}

export interface PinOptions {
  length: number;
}

export interface PatternOptions {
  pattern: string;
}

/**
 * Normalizes RandomOptions so total enabled class minimums never exceed target length.
 * Preserves disabled class preferences while keeping active minimums feasible.
 */
export function normalizeRandomOptions(opts: RandomOptions, perClassCap = 8): RandomOptions {
  const safeLen = Math.max(1, Math.floor(opts.length));
  const pairs = [
    ["useUpper", "minUpper"],
    ["useDigits", "minDigits"],
    ["useSymbols", "minSymbols"],
  ] as const;

  const next: RandomOptions = { ...opts, length: safeLen };
  for (const [, minKey] of pairs) {
    next[minKey] = Math.max(0, Math.min(perClassCap, Math.floor(next[minKey] || 0)));
  }

  let activeTotal = pairs.reduce(
    (sum, [enabledKey, minKey]) => sum + (next[enabledKey] ? next[minKey] : 0),
    0
  );
  while (activeTotal > safeLen) {
    let maxKey: "minUpper" | "minDigits" | "minSymbols" | null = null;
    let maxVal = 0;
    for (const [enabledKey, minKey] of pairs) {
      if (next[enabledKey] && next[minKey] > maxVal) {
        maxVal = next[minKey];
        maxKey = minKey;
      }
    }
    if (!maxKey || maxVal <= 0) break;
    next[maxKey] = maxVal - 1;
    activeTotal--;
  }

  return next;
}

function secureRandInt(max: number): number {
  const cryptoObj =
    (typeof globalThis !== "undefined" && globalThis.crypto) ||
    (typeof window !== "undefined" && window.crypto);
  if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
    const arr = new Uint32Array(1);
    let result: number;
    do {
      cryptoObj.getRandomValues(arr);
      result = arr[0];
    } while (result >= Math.floor(4294967296 / max) * max);
    return result % max;
  }
  throw new Error("CSPRNG unavailable: crypto.getRandomValues is required");
}

function secureChoice(str: string): string {
  if (!str || str.length === 0) return "";
  return str[secureRandInt(str.length)];
}

function shuffleString(str: string): string {
  const arr = str.split("");
  for (let i = arr.length - 1; i > 0; i--) {
    const j = secureRandInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.join("");
}

function generatePronounceable(length: number, exclude: string): string {
  const ex = new Set(exclude.split(""));
  const vAll = "aeiou".split("").filter((ch) => !ex.has(ch)).join("");
  const cAll = "bcdfghjklmnpqrstvwxyz".split("").filter((ch) => !ex.has(ch)).join("");
  if (!vAll || !cAll) {
    throw new Error("Excluded characters remove all vowels or consonants required for pronounceable mode.");
  }
  let result = "";
  let useVowel = secureRandInt(2) === 0;
  for (let i = 0; i < length; i++) {
    result += secureChoice(useVowel ? vAll : cAll);
    useVowel = !useVowel;
  }
  return result;
}

export function generateRandomPassword(opts: RandomOptions): string {
  const targetLength = Math.max(1, Math.floor(opts.length));

  if (opts.pronounceable) {
    return generatePronounceable(targetLength, opts.exclude || "");
  }

  let lowerSet  = LOWER;
  let upperSet  = UPPER;
  let digitSet  = DIGITS;
  let symbolSet = SYMS;

  if (opts.exclude) {
    const ex = new Set(opts.exclude.split(""));
    lowerSet  = lowerSet.split("").filter(c => !ex.has(c)).join("");
    upperSet  = upperSet.split("").filter(c => !ex.has(c)).join("");
    digitSet  = digitSet.split("").filter(c => !ex.has(c)).join("");
    symbolSet = symbolSet.split("").filter(c => !ex.has(c)).join("");
  }

  let pool = "";
  if (opts.useLower)   pool += lowerSet;
  if (opts.useUpper)   pool += upperSet;
  if (opts.useDigits)  pool += digitSet;
  if (opts.useSymbols) pool += symbolSet;

  if (!pool) pool = lowerSet || LOWER;

  const minSpecs: Array<{ charset: string; count: number }> = [];
  if (opts.useUpper && opts.minUpper > 0 && upperSet.length > 0) {
    minSpecs.push({ charset: upperSet, count: Math.floor(opts.minUpper) });
  }
  if (opts.useDigits && opts.minDigits > 0 && digitSet.length > 0) {
    minSpecs.push({ charset: digitSet, count: Math.floor(opts.minDigits) });
  }
  if (opts.useSymbols && opts.minSymbols > 0 && symbolSet.length > 0) {
    minSpecs.push({ charset: symbolSet, count: Math.floor(opts.minSymbols) });
  }

  // Round-robin allocate guaranteed minimums before filling to targetLength so slicing never drops required classes.
  const allocated = new Array<number>(minSpecs.length).fill(0);
  let remainingSlots = targetLength;
  let progress = true;
  while (remainingSlots > 0 && progress) {
    progress = false;
    for (let idx = 0; idx < minSpecs.length && remainingSlots > 0; idx++) {
      if (allocated[idx] < minSpecs[idx].count) {
        allocated[idx]++;
        remainingSlots--;
        progress = true;
      }
    }
  }

  const result: string[] = [];
  for (let idx = 0; idx < minSpecs.length; idx++) {
    for (let c = 0; c < allocated[idx]; c++) {
      result.push(secureChoice(minSpecs[idx].charset));
    }
  }

  while (result.length < targetLength) {
    result.push(secureChoice(pool));
  }

  return shuffleString(result.join(""));
}

export const generateRandom = generateRandomPassword;

export function generatePassphrase(opts: PassphraseOptions): string {
  const count = Math.max(1, Math.floor(opts.wordCount));
  const words: string[] = [];
  for (let i = 0; i < count; i++) {
    let word = EFF_WORDS[secureRandInt(EFF_WORDS.length)];
    if (opts.capitalize) {
      word = word.charAt(0).toUpperCase() + word.slice(1);
    }
    words.push(word);
  }
  return words.join(opts.separator);
}

export function generatePin(opts: PinOptions): string {
  const result: string[] = [];
  for (let i = 0; i < opts.length; i++) {
    result.push(secureChoice(DIGITS));
  }
  return result.join("");
}

export function generatePattern(opts: PatternOptions): string {
  return opts.pattern.split("").map(ch => {
    switch (ch) {
      case "L": return secureChoice(LOWER);
      case "U": return secureChoice(UPPER);
      case "d": return secureChoice(DIGITS);
      case "S": return secureChoice(SYMS);
      case "*": return secureChoice(LOWER + DIGITS + SYMS);
      default:  return ch;
    }
  }).join("");
}

export interface StrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  color: string;
  crackTime: string;
  entropy: number;
}

export function scorePassword(password: string): StrengthResult {
  if (!password) return { score: 0, label: "", color: "", crackTime: "", entropy: 0 };

  let charsetSize = 0;
  if (/[a-z]/.test(password)) charsetSize += 26;
  if (/[A-Z]/.test(password)) charsetSize += 26;
  if (/[0-9]/.test(password)) charsetSize += 10;
  if (/[^A-Za-z0-9]/.test(password)) charsetSize += 32;

  const charEntropy = Math.log2(Math.max(charsetSize, 1)) * password.length;

  // Avoid overestimating multi-word passphrases using raw character length.
  let entropy = charEntropy;
  const wordTokens = password
    .split(/[\s\-_.,/|:;]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  if (
    wordTokens.length >= 3 &&
    wordTokens.every((token) => /^[A-Za-z]{3,}$/.test(token))
  ) {
    const effMatches = wordTokens.filter((token) => EFF_WORD_SET.has(token.toLowerCase())).length;
    if (effMatches >= Math.ceil(wordTokens.length / 2) || effMatches >= 2) {
      const bitsPerWord = Math.log2(EFF_WORDS.length);
      const wordEntropy =
        effMatches * bitsPerWord + (wordTokens.length - effMatches) * Math.log2(2048);
      entropy = Math.min(charEntropy, wordEntropy);
    } else {
      entropy = Math.min(charEntropy, wordTokens.length * Math.log2(2048));
    }
  }

  const guesses = Math.pow(2, entropy);
  const seconds = guesses / 10_000_000_000;

  let crackTime: string;
  if (seconds < 1)              crackTime = "instantly";
  else if (seconds < 60)        crackTime = `${Math.round(seconds)}s`;
  else if (seconds < 3600)      crackTime = `${Math.round(seconds / 60)}min`;
  else if (seconds < 86400)     crackTime = `${Math.round(seconds / 3600)}hr`;
  else if (seconds < 2592000)   crackTime = `${Math.round(seconds / 86400)}d`;
  else if (seconds < 31536000)  crackTime = `${Math.round(seconds / 2592000)}mo`;
  else if (seconds < 3.15e9)    crackTime = `${Math.round(seconds / 31536000)}yr`;
  else if (seconds < 3.15e12)   crackTime = `${Math.round(seconds / 3.15e9)}K yr`;
  else if (seconds < 3.15e15)   crackTime = `${Math.round(seconds / 3.15e12)}M yr`;
  else                          crackTime = "centuries";

  let score: 0 | 1 | 2 | 3 | 4;
  let label: string;
  let color: string;

  if (entropy < 28)      { score = 1; label = "Weak";        color = "#ef4444"; }
  else if (entropy < 40) { score = 2; label = "Fair";        color = "#f97316"; }
  else if (entropy < 60) { score = 3; label = "Strong";      color = "#22c55e"; }
  else                   { score = 4; label = "Very strong";  color = "#10b981"; }

  return { score, label, color, crackTime, entropy: Math.round(entropy) };
}
