/**
 * Shared secret-redaction and pagination helpers for the Admin Database Explorer APIs.
 */

const REDACTED_COLUMNS_BY_TABLE: Record<string, ReadonlySet<string>> = {
  session: new Set(["token"]),
  account: new Set(["password", "accessToken", "refreshToken", "idToken"]),
  twoFactor: new Set(["secret", "backupCodes"]),
};

const READONLY_SECRET_COLUMNS: Record<string, ReadonlySet<string>> = {
  session: new Set(["token"]),
  account: new Set(["password", "accessToken", "refreshToken", "idToken"]),
  user_profiles: new Set(["kdfIterations", "kdf_iterations", "kdfSalt", "kdf_salt"]),
};

export function clampPagination(rawLimit: string | null, rawOffset: string | null): {
  limit: number;
  offset: number;
} {
  const parsedLimit = Number.parseInt(rawLimit ?? "50", 10);
  const parsedOffset = Number.parseInt(rawOffset ?? "0", 10);
  const limit = Number.isFinite(parsedLimit) ? Math.min(100, Math.max(1, parsedLimit)) : 50;
  const offset = Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0;
  return { limit, offset };
}

export function isSecretColumnEditable(table: string, column: string): boolean {
  const blocked = READONLY_SECRET_COLUMNS[table];
  return !blocked || !blocked.has(column);
}

export function redactRow<T extends Record<string, unknown>>(table: string, row: T): T {
  const redactedSet = REDACTED_COLUMNS_BY_TABLE[table];
  if (!redactedSet) return row;

  const copy: Record<string, unknown> = { ...row };
  for (const col of redactedSet) {
    if (col in copy && copy[col] !== null && copy[col] !== undefined) {
      copy[col] = "[REDACTED]";
    }
  }
  return copy as T;
}

export function redactValueForAudit(table: string, field: string, value: unknown): unknown {
  const redactedSet = REDACTED_COLUMNS_BY_TABLE[table];
  if (redactedSet && redactedSet.has(field) && value !== null && value !== undefined) {
    return "[REDACTED]";
  }
  return value;
}
