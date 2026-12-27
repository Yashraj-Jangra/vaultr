/**
 * src/lib/linkOtpStore.ts
 *
 * Distributed, database-backed OTP store for email/password account linking.
 * Persists codes in the Postgres `verification` table to guarantee resilience
 * across serverless cold-starts, horizontal multi-container scaling, and hot-reloads.
 */

import crypto from "crypto";
import { db } from "@/db";
import { verification } from "@/db/schema";
import { eq, and, gt } from "drizzle-orm";

const TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS = 5;

function getIdentifier(userId: string): string {
  return `link_password:${userId}`;
}

interface StoredPayload {
  otp: string;
  attempts: number;
}

export async function generateAndStoreOtp(userId: string): Promise<string> {
  const identifier = getIdentifier(userId);
  const otp = crypto.randomInt(100000, 1000000).toString();
  const expiresAt = new Date(Date.now() + TTL_MS);
  const now = new Date();

  // Clear any pre-existing OTP records for this user
  try {
    await db.delete(verification).where(eq(verification.identifier, identifier));
  } catch {
    // Non-fatal if delete fails
  }

  // Persist new OTP record with 0 initial attempts
  const payload: StoredPayload = { otp, attempts: 0 };
  await db.insert(verification).values({
    id: crypto.randomUUID(),
    identifier,
    value: JSON.stringify(payload),
    expiresAt,
    createdAt: now,
    updatedAt: now,
  });

  return otp;
}

function timingSafeStringEqual(expected: string, actual: string): boolean {
  const expectedDigest = crypto.createHash("sha256").update(expected, "utf8").digest();
  const actualDigest = crypto.createHash("sha256").update(actual, "utf8").digest();
  return crypto.timingSafeEqual(expectedDigest, actualDigest);
}

export async function verifyOtp(userId: string, inputOtp: string): Promise<boolean> {
  if (typeof inputOtp !== "string") return false;
  const trimmedInput = inputOtp.trim();
  if (!trimmedInput) return false;

  const identifier = getIdentifier(userId);
  const now = new Date();

  return db.transaction(async (tx) => {
    // Acquire row-level lock inside transaction to prevent parallel brute-force race conditions
    const [record] = await tx
      .select()
      .from(verification)
      .where(
        and(
          eq(verification.identifier, identifier),
          gt(verification.expiresAt, now)
        )
      )
      .limit(1)
      .for("update");

    if (!record) {
      await tx.delete(verification).where(eq(verification.identifier, identifier));
      return false;
    }

    let payload: StoredPayload;
    try {
      payload = JSON.parse(record.value);
    } catch {
      payload = { otp: record.value, attempts: 0 };
    }

    if (typeof payload.attempts !== "number" || !Number.isFinite(payload.attempts)) {
      payload.attempts = 0;
    }
    if (payload.attempts >= MAX_ATTEMPTS) {
      await tx.delete(verification).where(eq(verification.id, record.id));
      return false;
    }

    payload.attempts += 1;
    const isValid = typeof payload.otp === "string" && timingSafeStringEqual(payload.otp, trimmedInput);

    if (isValid || payload.attempts >= MAX_ATTEMPTS) {
      await tx.delete(verification).where(eq(verification.id, record.id));
    } else {
      await tx
        .update(verification)
        .set({
          value: JSON.stringify(payload),
          updatedAt: now,
        })
        .where(eq(verification.id, record.id));
    }

    return isValid;
  });
}
