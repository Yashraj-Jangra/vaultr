import {
  decrypt,
  decryptBinary,
  encrypt,
  encryptBinary,
  generateSecureId,
  reEncryptBlobs,
} from "./crypto";
import type { VaultrApiClient } from "./api-client";

export interface RotateVaultCredentialsParams {
  oldKey: CryptoKey | Uint8Array;
  newKey: CryptoKey | Uint8Array;
  items: Array<{ id: string; encryptedBlob: string }>;
  api: Pick<VaultrApiClient, "getAllAttachments" | "downloadAttachment" | "reencryptAttachment" | "reencryptVault">;
  kdfIterations?: number;
  kdfSalt?: string | null;
  signal?: AbortSignal;
  onItemProgress?: (done: number, total: number) => void;
  onAttachmentProgress?: (done: number, total: number) => void;
}

/**
 * Atomically rotates every vault item blob and encrypted attachment (metadata + S3 binary object)
 * from `oldKey` to `newKey` using staged attachment/item uploads and a single atomic server commit.
 * If any decryption, download, staging step, or abort signal occurs, server records stay untouched on `oldKey`.
 */
export async function rotateVaultCredentials(
  params: RotateVaultCredentialsParams
): Promise<{
  reEncryptedItems: Array<{ id: string; encryptedBlob: string }>;
  attachmentsCount: number;
  lastPasswordChangedAt?: string;
}> {
  const {
    oldKey,
    newKey,
    items,
    api,
    kdfIterations,
    kdfSalt,
    signal,
    onItemProgress,
    onAttachmentProgress,
  } = params;

  const ensureNotAborted = () => {
    if (signal?.aborted) {
      throw new Error("Password rotation cancelled.");
    }
  };

  ensureNotAborted();
  const rotationId = generateSecureId();

  const itemsWithBlobs = items.filter((item) => Boolean(item.encryptedBlob));
  const reEncryptedItems = await reEncryptBlobs(itemsWithBlobs, oldKey, newKey, onItemProgress);
  ensureNotAborted();

  const attachments = await api.getAllAttachments();
  const stagedAttachmentTokens: string[] = [];

  for (let i = 0; i < attachments.length; i++) {
    ensureNotAborted();
    const att = attachments[i];
    const oldCipherBuf = await api.downloadAttachment(att.id);
    const plainBytes = await decryptBinary(oldKey, new Uint8Array(oldCipherBuf));
    const plainName = await decrypt(oldKey, att.encryptedName);

    const newCipherBytes = await encryptBinary(newKey, plainBytes);
    const newEncryptedName = await encrypt(newKey, plainName);

    ensureNotAborted();
    const staged = await api.reencryptAttachment(
      att.id,
      {
        bytes: newCipherBytes,
        encryptedName: newEncryptedName,
        mimeType: att.mimeType || "application/octet-stream",
      },
      true,
      rotationId
    );
    if (!staged.stageToken) {
      throw new Error(`Missing stage token for attachment ${att.id}`);
    }
    stagedAttachmentTokens.push(staged.stageToken);
    onAttachmentProgress?.(i + 1, attachments.length);
  }

  ensureNotAborted();
  let lastPasswordChangedAt: string | undefined;
  if (
    reEncryptedItems.length > 0 ||
    stagedAttachmentTokens.length > 0 ||
    kdfIterations !== undefined
  ) {
    const commitRes = await api.reencryptVault({
      rotationId,
      items: reEncryptedItems,
      ...(stagedAttachmentTokens.length > 0 ? { stagedAttachmentTokens } : {}),
      ...(kdfIterations !== undefined ? { kdfIterations } : {}),
      ...(kdfSalt !== undefined ? { kdfSalt } : {}),
      ...(signal ? { signal } : {}),
    });
    lastPasswordChangedAt = commitRes.lastPasswordChangedAt;
  }

  return {
    reEncryptedItems,
    attachmentsCount: attachments.length,
    ...(lastPasswordChangedAt ? { lastPasswordChangedAt } : {}),
  };
}
