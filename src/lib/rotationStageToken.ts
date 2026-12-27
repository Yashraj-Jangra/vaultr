import { createHmac, randomBytes, timingSafeEqual } from "crypto";

export interface StagedAttachmentClaim {
  stageId: string;
  rotationId: string;
  attachmentId: string;
  userId: string;
  s3Key: string;
  expectedOldS3Key: string;
  encryptedName: string;
  mimeType: string;
  sizeBytes: number;
  exp: number;
}

let ephemeralFallbackSecret: Buffer | null = null;

function getSigningSecret(): Buffer | string {
  const configured = (process.env.BETTER_AUTH_SECRET || process.env.AUTH_SECRET || "").trim();
  if (configured) return configured;
  if (!ephemeralFallbackSecret) {
    ephemeralFallbackSecret = randomBytes(32);
  }
  return ephemeralFallbackSecret;
}

function signPayload(payloadB64: string): Buffer {
  return createHmac("sha256", getSigningSecret()).update(payloadB64).digest();
}

export function createStagedAttachmentToken(
  claim: Omit<StagedAttachmentClaim, "exp">,
  ttlMs = 15 * 60 * 1000
): string {
  const fullClaim: StagedAttachmentClaim = {
    ...claim,
    exp: Date.now() + ttlMs,
  };
  const payloadB64 = Buffer.from(JSON.stringify(fullClaim), "utf8").toString("base64url");
  const sigB64 = signPayload(payloadB64).toString("base64url");
  return `${payloadB64}.${sigB64}`;
}

export function verifyStagedAttachmentToken(
  token: string,
  expectedUserId: string
): StagedAttachmentClaim | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = signPayload(payloadB64);
  const actualSig = Buffer.from(sigB64, "base64url");
  if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }

  try {
    const claim = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as StagedAttachmentClaim;
    if (
      !claim ||
      claim.userId !== expectedUserId ||
      typeof claim.stageId !== "string" ||
      !claim.stageId ||
      typeof claim.rotationId !== "string" ||
      !claim.rotationId ||
      typeof claim.attachmentId !== "string" ||
      typeof claim.s3Key !== "string" ||
      !claim.s3Key.startsWith(`${expectedUserId}/`) ||
      typeof claim.expectedOldS3Key !== "string" ||
      !claim.expectedOldS3Key ||
      typeof claim.encryptedName !== "string" ||
      typeof claim.mimeType !== "string" ||
      typeof claim.sizeBytes !== "number" ||
      !Number.isFinite(claim.sizeBytes) ||
      claim.sizeBytes <= 0 ||
      typeof claim.exp !== "number" ||
      claim.exp < Date.now()
    ) {
      return null;
    }
    return claim;
  } catch {
    return null;
  }
}
