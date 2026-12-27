import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  deriveKey,
  encrypt,
  decrypt,
  encryptBinary,
  decryptBinary,
  reEncryptBlobs,
} from "../src/crypto";

describe("AES-256-GCM cryptography & key rotation", () => {
  it("encrypts and decrypts strings roundtrip with unique 12-byte IVs", async () => {
    const key = await deriveKey("correct-horse-battery-staple", "user-123");
    const secret = JSON.stringify({ username: "alice@example.com", password: "S3cure!Password#99" });

    const blob1 = await encrypt(key, secret);
    const blob2 = await encrypt(key, secret);

    assert.notEqual(blob1, blob2, "Two encryptions of same plaintext must use distinct IVs");
    assert.equal(await decrypt(key, blob1), secret);
    assert.equal(await decrypt(key, blob2), secret);
  });

  it("rejects decryption with wrong key or tampered ciphertext", async () => {
    const key = await deriveKey("master-pass-1", "user-abc");
    const wrongKey = await deriveKey("master-pass-2", "user-abc");
    const wrongSaltKey = await deriveKey("master-pass-1", "user-xyz");

    const blob = await encrypt(key, "sensitive-secret");
    await assert.rejects(() => decrypt(wrongKey, blob));
    await assert.rejects(() => decrypt(wrongSaltKey, blob));

    const bytes = Uint8Array.from(atob(blob), (c) => c.charCodeAt(0));
    bytes[bytes.length - 1] ^= 0xff;
    const tampered = btoa(String.fromCharCode(...bytes));
    await assert.rejects(() => decrypt(key, tampered));
  });

  it("encrypts and decrypts binary buffers cleanly", async () => {
    const key = await deriveKey("binary-passphrase", "user-bin");
    const raw = new Uint8Array([0, 1, 2, 127, 128, 255, 42, 99]);

    const encrypted = await encryptBinary(key, raw);
    assert.ok(encrypted.byteLength > raw.byteLength + 12);

    const decrypted = await decryptBinary(key, encrypted);
    assert.deepEqual(decrypted, raw);
  });

  it("re-encrypts vault item batches cleanly across key rotation", async () => {
    const oldKey = await deriveKey("old-password", "user-rotate");
    const newKey = await deriveKey("new-password", "user-rotate");

    const b1 = await encrypt(oldKey, "{\"name\":\"item1\"}");
    const b2 = await encrypt(oldKey, "{\"name\":\"item2\"}");

    const progress: number[] = [];
    const rotated = await reEncryptBlobs(
      [
        { id: "1", encryptedBlob: b1 },
        { id: "2", encryptedBlob: b2 },
      ],
      oldKey,
      newKey,
      (done) => progress.push(done)
    );

    assert.deepEqual(progress, [1, 2]);
    assert.equal(await decrypt(newKey, rotated[0].encryptedBlob), "{\"name\":\"item1\"}");
    assert.equal(await decrypt(newKey, rotated[1].encryptedBlob), "{\"name\":\"item2\"}");
    await assert.rejects(() => decrypt(oldKey, rotated[0].encryptedBlob));
  });
});
