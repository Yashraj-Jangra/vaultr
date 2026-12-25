import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateTOTP, base32ToUint8Array } from "../src/totp";
import {
  toBase64Url,
  fromBase64Url,
  createPasskeyCredential,
  signPasskeyAssertion,
} from "../src/webauthn";
import { VaultrApiClient } from "../src/api-client";
import { stripTrailingChar } from "../src/string-utils";

describe("RFC 6238 TOTP & Base32 helpers", () => {
  it("matches official RFC 6238 SHA-1 test vector", async () => {
    // RFC 6238 secret "12345678901234567890" -> Base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    // At T = 59s (step 1): 8-digit vector is 94287082 -> last 6 digits "287082"
    const otp59 = await generateTOTP(secret, 59_000, 30_000);
    assert.equal(otp59, "287082");

    // Extracts secret cleanly from otpauth:// URIs and normalized Base32
    const uriOtp = await generateTOTP(
      `otpauth://totp/VaultR:alice@example.com?secret=${secret.toLowerCase()}&issuer=VaultR`,
      59_000,
      30_000
    );
    assert.equal(uriOtp, "287082");
  });

  it("rejects invalid Base32 characters", () => {
    assert.throws(() => base32ToUint8Array("INVALID!SECRET"));
  });
});

describe("string-utils, ApiClient & WebAuthn ReDoS/Base64URL guarantees", () => {
  it("strips trailing characters in linear time without ReDoS", () => {
    const start = performance.now();
    const result = stripTrailingChar(`https://vaultr.example${"/".repeat(50000)}`, "/");
    const elapsedMs = performance.now() - start;
    assert.equal(result, "https://vaultr.example");
    assert.ok(elapsedMs < 100, `Expected linear runtime, took ${elapsedMs}ms`);
  });

  it("strips trailing slashes in VaultrApiClient baseUrl", () => {
    const client = new VaultrApiClient({ baseUrl: "https://vaultr.example////" });
    assert.equal(client.baseUrl, "https://vaultr.example");
  });

  it("roundtrips Base64URL without '=' padding", () => {
    const sample = new Uint8Array([0xfb, 0xff, 0xbf, 0x00, 0x01]);
    const encoded = toBase64Url(sample);
    assert.equal(encoded.includes("="), false);
    assert.deepEqual(fromBase64Url(encoded), sample);
  });

  it("creates passkey credential and signs valid WebAuthn assertion", async () => {
    const created = await createPasskeyCredential({
      rpId: "example.com",
      userName: "alice@example.com",
      userHandle: "handle-1",
      challenge: toBase64Url(new Uint8Array([1, 2, 3, 4])),
      origin: "https://example.com",
    });

    assert.ok(created.credentialId.length > 0);
    assert.ok(created.passkeyPrivateKey.length > 0);

    const assertion = await signPasskeyAssertion({
      passkeyPrivateKey: created.passkeyPrivateKey,
      rpId: "example.com",
      challenge: toBase64Url(new Uint8Array([5, 6, 7, 8])),
      origin: "https://example.com",
      signCount: 0,
    });

    assert.ok(assertion.authenticatorData.byteLength >= 37);
    assert.ok(assertion.signature.byteLength >= 64);
    const parsedClientData = JSON.parse(assertion.clientDataJSON);
    assert.equal(parsedClientData.origin, "https://example.com");
    assert.equal(parsedClientData.type, "webauthn.get");
  });
});
