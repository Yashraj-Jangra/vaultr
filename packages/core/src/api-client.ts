/**
 * Vaultr REST API client wrapper.
 * Can be used by browser extensions, mobile apps, or CLI tools.
 */

import { VaultItem, NewVaultItemPayload, BatchAction } from "./types";
import { stripTrailingChar } from "./string-utils";
import { generateSecureId } from "./crypto";

export interface ApiClientOptions {
  baseUrl: string;
  getToken?: () => string | Promise<string>;
  getCookies?: () => string | Promise<string>;
  customFetch?: typeof fetch;
}

export class VaultrApiClient {
  public baseUrl: string;
  public getToken?: () => string | Promise<string>;
  public getCookies?: () => string | Promise<string>;
  private fetchImpl: typeof fetch;

  constructor(options: ApiClientOptions) {
    this.baseUrl = stripTrailingChar(options.baseUrl, "/");
    this.getToken = options.getToken;
    this.getCookies = options.getCookies;
    const fn = options.customFetch || globalThis.fetch;
    this.fetchImpl = typeof fn === "function" ? fn.bind(globalThis) : fn;
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    onResponse?: (res: Response) => void
  ): Promise<T> {
    const headers = new Headers(init.headers || {});
    if (!headers.has("Content-Type") && init.body) {
      headers.set("Content-Type", "application/json");
    }

    if (!headers.has("Origin") && this.baseUrl) {
      headers.set("Origin", this.baseUrl);
    }
    if (!headers.has("Referer") && this.baseUrl) {
      headers.set("Referer", `${this.baseUrl}/`);
    }

    if (this.getToken) {
      const token = await this.getToken();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
    }

    if (this.getCookies) {
      const cookieStr = await this.getCookies();
      if (cookieStr) {
        headers.set("Cookie", cookieStr);
      }
    }

    const url = `${this.baseUrl}${path}`;
    const res = await this.fetchImpl(url, {
      ...init,
      headers,
      credentials: init.credentials ?? "include",
    });

    if (!res.ok) {
      let errorMessage = `HTTP Error ${res.status}: ${res.statusText}`;
      try {
        const errJson = await res.json();
        if (errJson.error || errJson.message) errorMessage = errJson.error || errJson.message;
      } catch {
        // ignore JSON parse error
      }
      const err = new Error(errorMessage);
      (err as any).status = res.status;
      throw err;
    }

    onResponse?.(res);
    return res.json() as Promise<T>;
  }

  /** Get all vault items for the authenticated user. */
  async getItems(): Promise<VaultItem[]> {
    const data = await this.request<{ items: VaultItem[] }>("/api/vault/items");
    return (data.items || []).map((item) => ({
      ...item,
      isPasskey: Boolean((item as any).isPasskey || item.tags?.includes("passkey")),
    }));
  }

  /** Create a new vault item. */
  async createItem(payload: NewVaultItemPayload): Promise<VaultItem> {
    const data = await this.request<{ item: VaultItem }>("/api/vault/items", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return {
      ...data.item,
      isPasskey: Boolean((data.item as any).isPasskey || data.item.tags?.includes("passkey")),
    };
  }

  /** Create a new vault item, returning server capability metadata alongside the item. */
  async createItemWithMeta(
    payload: NewVaultItemPayload
  ): Promise<{ item: VaultItem; supportsConditionalWrite: boolean }> {
    let supportsConditionalWrite = false;
    const data = await this.request<{ item: VaultItem }>(
      "/api/vault/items",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      (res) => {
        supportsConditionalWrite = res.headers.get("x-vaultr-conditional-write") === "1";
      }
    );
    return {
      item: {
        ...data.item,
        isPasskey: Boolean((data.item as any).isPasskey || data.item.tags?.includes("passkey")),
      },
      supportsConditionalWrite,
    };
  }

  /** Update an existing vault item by ID. */
  async updateItem(
    id: string,
    patch: Partial<VaultItem> & { expectedUpdatedAt?: string }
  ): Promise<VaultItem> {
    const { item } = await this.updateItemWithMeta(id, patch);
    return item;
  }

  /** Update an existing vault item, returning server capability metadata alongside the item. */
  async updateItemWithMeta(
    id: string,
    patch: Partial<VaultItem> & { expectedUpdatedAt?: string }
  ): Promise<{ item: VaultItem; supportsConditionalWrite: boolean }> {
    let supportsConditionalWrite = false;
    const data = await this.request<{ item: VaultItem }>(
      `/api/vault/items/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify(patch),
      },
      (res) => {
        supportsConditionalWrite = res.headers.get("x-vaultr-conditional-write") === "1";
      }
    );
    return {
      item: {
        ...data.item,
        isPasskey: Boolean((data.item as any).isPasskey || data.item.tags?.includes("passkey")),
      },
      supportsConditionalWrite,
    };
  }

  /** Soft delete (trash) a vault item. */
  async deleteItem(id: string): Promise<void> {
    await this.request<{ success: boolean }>(`/api/vault/items/${id}`, {
      method: "DELETE",
    });
  }

  /** Hard delete (permanently remove) a vault item. */
  async hardDeleteItem(
    id: string,
    options?: { expectedUpdatedAt?: string }
  ): Promise<void> {
    const params = new URLSearchParams({ permanent: "true" });
    if (options && options.expectedUpdatedAt !== undefined) {
      if (typeof options.expectedUpdatedAt !== "string" || !options.expectedUpdatedAt.trim()) {
        throw new Error("expectedUpdatedAt must be a non-empty ISO timestamp.");
      }
      params.set("expectedUpdatedAt", options.expectedUpdatedAt.trim());
    }
    await this.request<{ success: boolean }>(`/api/vault/items/${id}?${params.toString()}`, {
      method: "DELETE",
    });
  }

  /** Perform a batch operation (trash/restore/favorite/unfavorite/move/purge) on multiple items. */
  async batchAction(action: BatchAction, ids: string[], payload?: string): Promise<{ count: number }> {
    if (!ids || ids.length === 0) return { count: 0 };
    const CHUNK_SIZE = 500;
    let totalUpdated = 0;
    for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
      const chunk = ids.slice(i, i + CHUNK_SIZE);
      const res = await this.request<{ updated?: number; count?: number }>("/api/vault/items/batch", {
        method: "POST",
        body: JSON.stringify({ action, ids: chunk, payload: payload || undefined }),
      });
      totalUpdated += res.updated ?? res.count ?? chunk.length;
    }
    return { count: totalUpdated };
  }

  /** Get list of folders. */
  async getFolders(): Promise<string[]> {
    const data = await this.request<{ folders: Array<string | { name?: string; path?: string }> }>("/api/vault/folders");
    if (!data || !Array.isArray(data.folders)) return [];
    return data.folders
      .map((f) => (typeof f === "string" ? f : f?.name || f?.path || ""))
      .filter((f): f is string => typeof f === "string" && f.trim().length > 0);
  }

  /** Create a new empty folder (POST /api/vault/folders) */
  async createFolder(name: string): Promise<{ success: boolean; folder: string; customFolders?: string[] }> {
    return this.request<{ success: boolean; folder: string; customFolders?: string[] }>("/api/vault/folders", {
      method: "POST",
      body: JSON.stringify({ name }),
    });
  }

  /** Rename a folder across all items (PATCH /api/vault/folders) */
  async renameFolder(from: string, to: string): Promise<{ updated: number; customFolders?: string[] }> {
    return this.request<{ updated: number; customFolders?: string[] }>("/api/vault/folders", {
      method: "PATCH",
      body: JSON.stringify({ from, to }),
    });
  }

  /** Delete a folder (DELETE /api/vault/folders) */
  async deleteFolder(name: string, disposition: "uncategorize" | "trash" = "uncategorize"): Promise<{ updated: number; disposition: string; customFolders?: string[] }> {
    return this.request<{ updated: number; disposition: string; customFolders?: string[] }>("/api/vault/folders", {
      method: "DELETE",
      body: JSON.stringify({ name, disposition }),
    });
  }

  /** List all attachments across the entire vault for the authenticated user */
  async getAllAttachments(): Promise<Array<{ id: string; vaultItemId: string; encryptedName: string; mimeType: string; sizeBytes: number; createdAt: string }>> {
    const res = await this.request<{
      attachments: Array<{ id: string; vaultItemId: string; encryptedName: string; mimeType: string; sizeBytes: number; createdAt: string }>;
    }>("/api/vault/attachments?all=1");
    return res.attachments || [];
  }

  /** Build shared auth/CSRF headers for non-JSON requests such as binary attachment transfers */
  private async buildAuthHeaders(): Promise<Headers> {
    const headers = new Headers();
    if (this.baseUrl) {
      headers.set("Origin", this.baseUrl);
      headers.set("Referer", `${this.baseUrl}/`);
    }
    if (this.getToken) {
      const token = await this.getToken();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
    }
    if (this.getCookies) {
      const cookieStr = await this.getCookies();
      if (cookieStr) {
        headers.set("Cookie", cookieStr);
      }
    }
    return headers;
  }

  /** Re-encrypt an existing attachment in place (supports raw binary payload or FormData) */
  async reencryptAttachment(
    attachmentId: string,
    payload: FormData | { bytes: Uint8Array; encryptedName: string; mimeType?: string },
    stage = false,
    rotationId?: string
  ): Promise<{ attachment?: any; stageToken?: string; s3Key?: string }> {
    const headers = await this.buildAuthHeaders();
    let body: BodyInit;
    if (typeof FormData !== "undefined" && payload instanceof FormData) {
      body = payload;
    } else {
      const bin = payload as { bytes: Uint8Array; encryptedName: string; mimeType?: string };
      headers.set("Content-Type", "application/octet-stream");
      headers.set("x-encrypted-name", encodeURIComponent(bin.encryptedName));
      headers.set("x-mime-type", bin.mimeType || "application/octet-stream");
      body = bin.bytes as unknown as BodyInit;
    }
    const params = new URLSearchParams();
    if (stage) params.set("stage", "1");
    if (rotationId) params.set("rotationId", rotationId);
    const qs = params.toString() ? `?${params.toString()}` : "";
    const response = await this.fetchImpl(
      `${this.baseUrl}/api/vault/attachments/${encodeURIComponent(attachmentId)}/reencrypt${qs}`,
      {
        method: "POST",
        headers,
        body,
        credentials: "include",
      }
    );
    if (!response.ok) {
      const errBody = await response.json().catch(() => ({}));
      throw new Error(errBody.error || `Attachment re-encryption failed with status ${response.status}`);
    }
    return response.json();
  }

  /** Re-encrypt vault items with new key in safe batches (POST /api/vault/items/reencrypt) */
  async reencryptItems(items: Array<{ id: string; encryptedBlob: string }>): Promise<{ success: boolean; count: number }> {
    return this.reencryptVault({ items });
  }

  /** Finalize staged vault items + staged attachments + optional KDF rotation in one atomic server commit */
  async reencryptVault(payload: {
    rotationId?: string;
    items: Array<{ id: string; encryptedBlob: string }>;
    stagedAttachmentTokens?: string[];
    kdfIterations?: number;
    kdfSalt?: string | null;
    signal?: AbortSignal;
  }): Promise<{
    success: boolean;
    count: number;
    attachmentsUpdated?: number;
    lastPasswordChangedAt?: string;
  }> {
    const CHUNK_SIZE = 250;
    const { items, stagedAttachmentTokens, kdfIterations, kdfSalt, rotationId, signal } = payload;

    const assertNotAborted = () => {
      if (signal?.aborted) {
        throw new Error("Password rotation was cancelled.");
      }
    };

    const runCommit = async (bodyPayload: Record<string, unknown>) => {
      try {
        return await this.request<{
          success: boolean;
          count: number;
          attachmentsUpdated?: number;
          lastPasswordChangedAt?: string;
        }>("/api/vault/items/reencrypt", {
          method: "POST",
          signal,
          body: JSON.stringify(bodyPayload),
        });
      } catch (err) {
        if (signal?.aborted || (err as { name?: string })?.name === "AbortError") {
          const unknownErr = new Error(
            "Password rotation was interrupted after submission. Checking server state is required before retrying."
          );
          (unknownErr as { commitOutcomeUnknown?: boolean }).commitOutcomeUnknown = true;
          throw unknownErr;
        }
        throw err;
      }
    };

    assertNotAborted();

    // Single-request fast path when item count fits cleanly in one batch
    if (items.length <= CHUNK_SIZE) {
      return runCommit({
        action: "commit",
        ...(rotationId ? { rotationId } : {}),
        items,
        stagedAttachmentTokens,
        kdfIterations,
        kdfSalt,
      });
    }

    // Large vaults stage item chunks server-side first so live ciphertext only updates on atomic commit
    const effectiveRotationId = rotationId || generateSecureId();
    const totalBatches = Math.ceil(items.length / CHUNK_SIZE);
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      assertNotAborted();
      const batch = items.slice(i, i + CHUNK_SIZE);
      const batchIndex = Math.floor(i / CHUNK_SIZE);
      await this.request<{ success: boolean; staged: number }>("/api/vault/items/reencrypt", {
        method: "POST",
        signal,
        body: JSON.stringify({
          action: "stage_items",
          rotationId: effectiveRotationId,
          batchIndex,
          totalBatches,
          items: batch,
        }),
      });
    }

    assertNotAborted();
    return runCommit({
      action: "commit",
      rotationId: effectiveRotationId,
      items: [],
      expectedBatches: totalBatches,
      expectedItemCount: items.length,
      stagedAttachmentTokens,
      kdfIterations,
      kdfSalt,
    });
  }

  /** List attachments for a vault entry (GET /api/vault/attachments?vaultItemId=...) */
  async getAttachments(vaultItemId: string): Promise<Array<{ id: string; encryptedName: string; mimeType: string; sizeBytes: number; createdAt: string }>> {
    const res = await this.request<{ attachments: Array<{ id: string; encryptedName: string; mimeType: string; sizeBytes: number; createdAt: string }> }>(
      `/api/vault/attachments?vaultItemId=${encodeURIComponent(vaultItemId)}`
    );
    return res.attachments || [];
  }

  /** Upload an encrypted attachment (POST /api/vault/attachments) */
  async uploadAttachment(formData: FormData): Promise<{ attachment: any }> {
    const headers = await this.buildAuthHeaders();
    const response = await this.fetchImpl(`${this.baseUrl}/api/vault/attachments`, {
      method: "POST",
      headers,
      body: formData,
      credentials: "include",
    });
    if (!response.ok) {
      const errBody = await response.json().catch(() => ({}));
      throw new Error(errBody.error || `Upload failed with status ${response.status}`);
    }
    return response.json();
  }

  /** Download raw encrypted attachment bytes (GET /api/vault/attachments/:id/download) */
  async downloadAttachment(attachmentId: string): Promise<ArrayBuffer> {
    const headers = await this.buildAuthHeaders();
    const response = await this.fetchImpl(`${this.baseUrl}/api/vault/attachments/${encodeURIComponent(attachmentId)}/download`, {
      method: "GET",
      headers,
      credentials: "include",
    });
    if (!response.ok) {
      throw new Error(`Download failed with status ${response.status}`);
    }
    return response.arrayBuffer();
  }

  /** Delete an attachment (DELETE /api/vault/attachments/:id) */
  async deleteAttachment(attachmentId: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/api/vault/attachments/${encodeURIComponent(attachmentId)}`, {
      method: "DELETE",
    });
  }

  /** Bulk import encrypted items (POST /api/vault/items/import) */
  async importItems(items: Array<{
    id?: string | null;
    name: string;
    encryptedBlob: string;
    domain?: string | null;
    folder?: string | null;
    template?: "login" | "card" | "address" | "profile" | "note";
    favorite?: boolean;
    hasTotp?: boolean;
    tags?: string[];
  }>): Promise<{ inserted: number; updated?: number; insertedIds?: string[]; failedItems?: Array<{ name: string; reason: string }> }> {
    return this.request<{ inserted: number; updated?: number; insertedIds?: string[]; failedItems?: Array<{ name: string; reason: string }> }>("/api/vault/items/import", {
      method: "POST",
      body: JSON.stringify({ items }),
    });
  }
}
