import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  EFF_WORDS,
  VAULTR_KDF_ITERATIONS_V1,
  VAULTR_KDF_ITERATIONS_V2,
  VaultrApiClient,
  decrypt,
  decryptBackupEnvelope,
  decryptBinary,
  deriveKey,
  encrypt,
  encryptBackupEnvelope,
  encryptBinary,
  generateKdfSalt,
  generatePassphrase,
  generateRandomPassword,
  normalizeRandomOptions,
  resolveKdfParams,
  rotateVaultCredentials,
  scorePassword,
} from "../src/index";

describe("@vaultr/core Password Generator (#52)", () => {
  it("bundles the full 7,776-word EFF Large Wordlist", () => {
    assert.equal(EFF_WORDS.length, 7776);
    assert.equal(new Set(EFF_WORDS).size, 7776);
    const phrase = generatePassphrase({ wordCount: 5, separator: " ", capitalize: false });
    assert.equal(phrase.split(" ").length, 5);
  });

  it("preserves all enabled required character classes when minimums exceed length", () => {
    for (let trial = 0; trial < 20; trial++) {
      const pw = generateRandomPassword({
        length: 6,
        useLower: true,
        useUpper: true,
        useDigits: true,
        useSymbols: true,
        pronounceable: false,
        minUpper: 4,
        minDigits: 4,
        minSymbols: 4,
        exclude: "",
      });
      assert.equal(pw.length, 6);
      assert.match(pw, /[A-Z]/);
      assert.match(pw, /[0-9]/);
      assert.match(pw, /[^A-Za-z0-9]/);
    }
  });

  it("supports pronounceable mode cleanly and rejects excluding all vowels/consonants", () => {
    const pw = generateRandomPassword({
      length: 14,
      useLower: true,
      useUpper: false,
      useDigits: false,
      useSymbols: false,
      pronounceable: true,
      minUpper: 0,
      minDigits: 0,
      minSymbols: 0,
      exclude: "aeiou".slice(0, 1),
    });
    assert.equal(pw.length, 14);
    assert.equal(pw.includes("a"), false);
    assert.throws(() =>
      generateRandomPassword({
        length: 14,
        useLower: true,
        useUpper: false,
        useDigits: false,
        useSymbols: false,
        pronounceable: true,
        minUpper: 0,
        minDigits: 0,
        minSymbols: 0,
        exclude: "aeiou",
      })
    );
  });

  it("preserves stored kdfSalt verbatim without trimming whitespace", () => {
    const resolved = resolveKdfParams("user-123", {
      kdfIterations: VAULTR_KDF_ITERATIONS_V2,
      kdfSalt: " salt ",
    });
    assert.equal(resolved.salt, " salt ");
    assert.equal(resolved.version, 2);
  });

  it("scores multi-word EFF passphrases conservatively instead of character entropy", () => {
    const ppScore = scorePassword("abacus-baffle-cactus-dancer");
    assert.ok(ppScore.entropy >= 48 && ppScore.entropy <= 56, `Unexpected passphrase entropy: ${ppScore.entropy}`);
    const randomScore = scorePassword("k9#Pq2!mZ8@vL4$xR1");
    assert.ok(randomScore.entropy > ppScore.entropy);
  });
});

describe("@vaultr/core KDF v2 & Portable Backups (#51)", () => {
  it("resolves v1 defaults safely and honors v2 per-vault parameters", () => {
    const v1 = resolveKdfParams("user-123");
    assert.equal(v1.version, 1);
    assert.equal(v1.iterations, VAULTR_KDF_ITERATIONS_V1);
    assert.equal(v1.salt, "user-123");

    const salt = generateKdfSalt();
    const v2 = resolveKdfParams("user-123", { kdfIterations: VAULTR_KDF_ITERATIONS_V2, kdfSalt: salt });
    assert.equal(v2.version, 2);
    assert.equal(v2.iterations, VAULTR_KDF_ITERATIONS_V2);
    assert.equal(v2.salt, salt);
  });

  it("decrypts legacy v1 backups even when the random salt begins with '2\\x00' (overlapping v2 prefix)", async () => {
    const enc = new TextEncoder();
    const passphrase = "legacy-test-passphrase";
    const salt = new Uint8Array(16).fill(0xab);
    salt[0] = 0x32; // '2' -> makes header start with "vaultr-enc2"
    salt[1] = 0x00;

    // Derive v1 backup AES key manually with 100k iterations and encrypt JSON
    const baseKey = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, [
      "deriveBits",
      "deriveKey",
    ]);
    const aesKey = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: VAULTR_KDF_ITERATIONS_V1, hash: "SHA-256" },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt"]
    );
    const cipherBuf = await encryptBinary(aesKey, enc.encode('{"items":[]}'));
    const magic = enc.encode("vaultr-enc");
    const legacyEnvelope = new Uint8Array(magic.length + salt.length + cipherBuf.length);
    legacyEnvelope.set(magic, 0);
    legacyEnvelope.set(salt, magic.length);
    legacyEnvelope.set(cipherBuf, magic.length + salt.length);

    const plain = await decryptBackupEnvelope(passphrase, legacyEnvelope);
    assert.equal(plain, '{"items":[]}');
  });

  it("roundtrips portable v2 encrypted backups and rejects wrong passphrases", async () => {
    const payload = JSON.stringify({ version: 2, portable: true, items: [{ name: "Example" }] });
    // Use 12_000 iterations in test for speed while verifying header iteration roundtrip
    const envelope = await encryptBackupEnvelope("correct-horse-battery", payload, 12_000);
    assert.equal(new TextDecoder().decode(envelope.subarray(0, 11)), "vaultr-enc2");

    const decrypted = await decryptBackupEnvelope("correct-horse-battery", envelope);
    assert.equal(decrypted, payload);

    await assert.rejects(() => decryptBackupEnvelope("wrong-passphrase", envelope));
  });

  it("rotates items and attachments atomically via rotateVaultCredentials (#36)", async () => {
    const oldKey = await deriveKey("old-master-pw", "user-1", 10_000);
    const newKey = await deriveKey("new-master-pw", "random-salt", 10_000);

    const items = await Promise.all(
      [1, 2, 3].map(async (idx) => ({
        id: `00000000-0000-0000-0000-00000000000${idx}`,
        encryptedBlob: await encrypt(oldKey, JSON.stringify({ password: `secret-${idx}` })),
      }))
    );

    const origBytes = new Uint8Array([10, 20, 30, 40]);
    const origEncName = await encrypt(oldKey, "secret.pdf");
    const origCipher = await encryptBinary(oldKey, origBytes);

    const capture: {
      stagedPayload?: { bytes: Uint8Array; encryptedName: string; mimeType?: string };
      committed?: {
        items: Array<{ id: string; encryptedBlob: string }>;
        stagedAttachmentTokens?: string[];
        kdfIterations?: number;
        kdfSalt?: string | null;
      };
    } = {};

    const mockApi = {
      getAllAttachments: async () => [
        {
          id: "att-1",
          vaultItemId: items[0].id,
          encryptedName: origEncName,
          mimeType: "application/pdf",
          sizeBytes: origCipher.byteLength,
          createdAt: new Date().toISOString(),
        },
      ],
      downloadAttachment: async () => origCipher.slice().buffer,
      reencryptAttachment: async (_id: string, payload: unknown) => {
        capture.stagedPayload = payload as { bytes: Uint8Array; encryptedName: string; mimeType?: string };
        return { stageToken: "signed-stage-token-1" };
      },
      reencryptVault: async (payload: {
        items: Array<{ id: string; encryptedBlob: string }>;
        stagedAttachmentTokens?: string[];
        kdfIterations?: number;
        kdfSalt?: string | null;
      }) => {
        capture.committed = payload;
        return { success: true, count: payload.items.length, attachmentsUpdated: 1 };
      },
    };

    const result = await rotateVaultCredentials({
      oldKey,
      newKey,
      items,
      api: mockApi,
      kdfIterations: VAULTR_KDF_ITERATIONS_V2,
      kdfSalt: "random-salt",
    });

    assert.equal(result.reEncryptedItems.length, 3);
    assert.equal(result.attachmentsCount, 1);
    if (!capture.stagedPayload || !capture.committed) {
      throw new Error("Expected staged attachment and committed vault payload");
    }

    const verifiedItem = JSON.parse(await decrypt(newKey, capture.committed.items[1].encryptedBlob));
    assert.equal(verifiedItem.password, "secret-2");

    const verifiedName = await decrypt(newKey, capture.stagedPayload.encryptedName);
    const verifiedBytes = await decryptBinary(newKey, capture.stagedPayload.bytes);
    assert.equal(verifiedName, "secret.pdf");
    assert.deepEqual(Array.from(verifiedBytes), [10, 20, 30, 40]);
    assert.deepEqual(capture.committed.stagedAttachmentTokens, ["signed-stage-token-1"]);
    assert.equal(capture.committed.kdfIterations, VAULTR_KDF_ITERATIONS_V2);
  });

  it("normalizes random generator minimums so enabled totals never exceed length", () => {
    const clamped = normalizeRandomOptions(
      {
        length: 6,
        useLower: true,
        useUpper: true,
        useDigits: true,
        useSymbols: true,
        pronounceable: false,
        minUpper: 5,
        minDigits: 5,
        minSymbols: 5,
        exclude: "",
      },
      5
    );
    assert.equal(clamped.minUpper + clamped.minDigits + clamped.minSymbols, 6);
    assert.deepEqual([clamped.minUpper, clamped.minDigits, clamped.minSymbols], [2, 2, 2]);
  });

  it("forwards rotationId and aborts before committing when signal is aborted", async () => {
    const oldKey = await deriveKey("old-pw", "user-2", 10_000);
    const newKey = await deriveKey("new-pw", "salt-2", 10_000);
    const blob = await encrypt(oldKey, JSON.stringify({ password: "x" }));
    const controller = new AbortController();
    let committedCalled = false;

    const mockApi = {
      getAllAttachments: async () => [],
      downloadAttachment: async () => new ArrayBuffer(0),
      reencryptAttachment: async () => ({ stageToken: "unused" }),
      reencryptVault: async () => {
        committedCalled = true;
        return { success: true, count: 1, attachmentsUpdated: 0 };
      },
    };

    const abortedApi = {
      ...mockApi,
      getAllAttachments: async () => {
        controller.abort();
        return [];
      },
    };

    await assert.rejects(
      () =>
        rotateVaultCredentials({
          oldKey,
          newKey,
          items: [{ id: "00000000-0000-0000-0000-000000000010", encryptedBlob: blob }],
          api: abortedApi,
          kdfIterations: VAULTR_KDF_ITERATIONS_V2,
          kdfSalt: "salt-2",
          signal: controller.signal,
        }),
      /cancelled/i
    );
    assert.equal(committedCalled, false);
  });

  it("stages >250 item batches with expectedBatches/expectedItemCount before commit", async () => {
    const calls: Array<Record<string, unknown>> = [];
    const client = new VaultrApiClient({
      baseUrl: "https://vault.example",
      customFetch: async (_url, init) => {
        calls.push(JSON.parse(String(init?.body || "{}")));
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, count: 251, staged: 250 }),
        } as unknown as Response;
      },
    });

    const items = Array.from({ length: 251 }, (_, idx) => ({
      id: `00000000-0000-0000-0000-${String(idx).padStart(12, "0")}`,
      encryptedBlob: `blob-${idx}`,
    }));

    await client.reencryptVault({
      items,
      kdfIterations: VAULTR_KDF_ITERATIONS_V2,
      kdfSalt: "salt-251",
    });

    assert.equal(calls.length, 3);
    assert.equal(calls[0].action, "stage_items");
    assert.equal(calls[0].batchIndex, 0);
    assert.equal(calls[0].totalBatches, 2);
    assert.equal((calls[0].items as unknown[]).length, 250);

    assert.equal(calls[1].action, "stage_items");
    assert.equal(calls[1].batchIndex, 1);
    assert.equal(calls[1].totalBatches, 2);
    assert.equal((calls[1].items as unknown[]).length, 1);

    assert.equal(calls[2].action, "commit");
    assert.equal(calls[2].expectedBatches, 2);
    assert.equal(calls[2].expectedItemCount, 251);
    assert.equal(calls[2].rotationId, calls[0].rotationId);
    assert.equal(calls[2].rotationId, calls[1].rotationId);
  });
});
