import { NextRequest } from "next/server";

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
    vaultItemId = formData.get("vaultItemId") as string | null;
    const encryptedFile = formData.get("encryptedFile") as File | null;
    encryptedName = formData.get("encryptedName") as string | null;
    mimeType = (formData.get("mimeType") as string | null) ?? "application/octet-stream";
    if (encryptedFile) {
      bytes = await encryptedFile.arrayBuffer();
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
