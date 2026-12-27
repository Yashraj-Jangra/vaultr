import { NextRequest } from "next/server";

export class AttachmentUploadValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttachmentUploadValidationError";
  }
}

export interface ParsedAttachmentUpload {
  vaultItemId: string | null;
  encryptedName: string | null;
  mimeType: string;
  buffer: Buffer;
}

/** Parses both multipart/form-data and raw binary octet-stream attachment uploads. */
export async function parseAttachmentUpload(req: NextRequest): Promise<ParsedAttachmentUpload> {
  let vaultItemId: string | null = null;
  let encryptedName: string | null = null;
  let mimeType = "application/octet-stream";
  let bytes: ArrayBuffer | null = null;

  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const rawItemId = formData.get("vaultItemId");
    const rawFile = formData.get("encryptedFile");
    const rawEncryptedName = formData.get("encryptedName");
    const rawMimeType = formData.get("mimeType");

    if (rawItemId !== null && typeof rawItemId !== "string") {
      throw new AttachmentUploadValidationError("Invalid vaultItemId field type");
    }
    if (rawEncryptedName !== null && typeof rawEncryptedName !== "string") {
      throw new AttachmentUploadValidationError("Invalid encryptedName field type");
    }
    if (rawMimeType !== null && typeof rawMimeType !== "string") {
      throw new AttachmentUploadValidationError("Invalid mimeType field type");
    }
    if (rawFile !== null && !(rawFile instanceof File)) {
      throw new AttachmentUploadValidationError("Invalid encryptedFile field type");
    }

    vaultItemId = rawItemId;
    encryptedName = rawEncryptedName;
    mimeType = rawMimeType ?? "application/octet-stream";
    if (rawFile) {
      bytes = await rawFile.arrayBuffer();
    }
  } else {
    vaultItemId = req.headers.get("x-vault-item-id");
    const rawName = req.headers.get("x-encrypted-name");
    if (rawName) {
      encryptedName = decodeURIComponent(rawName);
    }
    mimeType = req.headers.get("x-mime-type") ?? "application/octet-stream";
    bytes = await req.arrayBuffer();
  }

  return {
    vaultItemId,
    encryptedName,
    mimeType,
    buffer: bytes ? Buffer.from(bytes) : Buffer.alloc(0),
  };
}
