import {
  decrypt,
  decryptBinary,
  encrypt,
  encryptBinary,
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
  onItemProgress?: (done: number, total: number) => void;
  onAttachmentProgress?: (done: number, total: number) => void;
}

/**
 * Atomically rotates every vault item blob and encrypted attachment (metadata + S3 binary object)
 * from `oldKey` to `newKey` using staged attachment uploads and chunked item batching (`<= 250`/req).
 * If any decryption, download, or staging step fails, server vault records remain untouched on `oldKey`.
 */
export async function rotateVaultCredentials(
  params: RotateVaultCredentialsParams
): Promise<{
  reEncryptedItems: Array<{ id: string; encryptedBlob: string }>;
  attachmentsCount: number;
}> {
  const {
    oldKey,
    newKey,
    items,
    api,
    kdfIterations,
    kdfSalt,
    onItemProgress,
    onAttachmentProgress,
  } = params;

  const itemsWithBlobs = items.filter((item) => Boolean(item.encryptedBlob));
  const reEncryptedItems = await reEncryptBlobs(itemsWithBlobs, oldKey, newKey, onItemProgress);

  const attachments = await api.getAllAttachments();
  const stagedAttachmentTokens: string[] = [];

  for (let i = 0; i < attachments.length; i++) {
    const att = attachments[i];
    const oldCipherBuf = await api.downloadAttachment(att.id);
    const plainBytes = await decryptBinary(oldKey, new Uint8Array(oldCipherBuf));
    const plainName = await decrypt(oldKey, att.encryptedName);

    const newCipherBytes = await encryptBinary(newKey, plainBytes);
    const newEncryptedName = await encrypt(newKey, plainName);

    const staged = await api.reencryptAttachment(
      att.id,
      {
        bytes: newCipherBytes,
        encryptedName: newEncryptedName,
        mimeType: att.mimeType || "application/octet-stream",
      },
      true
    );
    if (!staged.stageToken) {
      throw new Error(`Missing stage token for attachment ${att.id}`);
    }
    stagedAttachmentTokens.push(staged.stageToken);
    onAttachmentProgress?.(i + 1, attachments.length);
  }

  if (
    reEncryptedItems.length > 0 ||
    stagedAttachmentTokens.length > 0 ||
    kdfIterations !== undefined
  ) {
    await api.reencryptVault({
      items: reEncryptedItems,
      ...(stagedAttachmentTokens.length > 0 ? { stagedAttachmentTokens } : {}),
      ...(kdfIterations !== undefined ? { kdfIterations } : {}),
      ...(kdfSalt !== undefined ? { kdfSalt } : {}),
    });
  }

  return {
    reEncryptedItems,
    attachmentsCount: attachments.length,
  };
}
