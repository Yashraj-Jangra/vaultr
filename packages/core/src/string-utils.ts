/**
 * Shared pure string utilities for @vaultr/core.
 */

/**
 * Strips all trailing occurrences of a single character in O(n) time
 * without regular expressions, preventing polynomial ReDoS on pathological inputs.
 */
export function stripTrailingChar(value: string, char: string): string {
  if (!value || !char) return value;
  const code = char.charCodeAt(0);
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === code) {
    end--;
  }
  return end === value.length ? value : value.slice(0, end);
}
