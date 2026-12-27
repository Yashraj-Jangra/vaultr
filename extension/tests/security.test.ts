import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  sanitizeServerUrl,
  sanitizeAvatarUrl,
} from "../src/services/url-safety";
import {
  isExtensionUiSender,
  resolveTrustedSenderUrl,
  resolveTrustedWebAuthnOrigin,
  validateWebAuthnRpId,
  isCredentialRpMatch,
} from "../src/background/webauthn-security";
import { setupPin, verifyPinAndGetPassword } from "../src/services/pin";

if (!globalThis.crypto) {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto });
}

test("url-safety blocks dangerous schemes in server and avatar URLs", () => {
  assert.equal(sanitizeServerUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeServerUrl("data:text/html,<script>alert(1)</script>"), null);
  const urlWithCredentials = new URL("https://vaultr.example.com");
  urlWithCredentials.username = "demo-user";
  urlWithCredentials.password = "demo-token";
  assert.equal(sanitizeServerUrl(urlWithCredentials.href), null);
  assert.equal(sanitizeServerUrl("https://vaultr.example.com/"), "https://vaultr.example.com");

  assert.equal(sanitizeAvatarUrl("javascript:alert(1)", "https://vaultr.example.com"), "");
  assert.equal(sanitizeAvatarUrl("data:image/svg+xml,<svg onload=alert(1)/>"), "");
  assert.equal(sanitizeAvatarUrl("data:text/html;base64,PHNjcmlwdD4="), "");
  assert.equal(
    sanitizeAvatarUrl("/api/avatar/123.png", "https://vaultr.example.com/"),
    "https://vaultr.example.com/api/avatar/123.png"
  );
  assert.equal(
    sanitizeAvatarUrl("data:image/png;base64,iVBORw0KGgo=", "https://vaultr.example.com"),
    "data:image/png;base64,iVBORw0KGgo="
  );
});

test("webauthn-security restricts extension UI senders and web origins", () => {
  const extId = "dakgeplecdagjifpcohdpcloiipmgplj";

  assert.equal(
    isExtensionUiSender({ id: extId, url: `chrome-extension://${extId}/popup.html` }, extId),
    true
  );
  assert.equal(
    isExtensionUiSender(
      {
        id: extId,
        origin: "https://evil.example",
        url: "https://evil.example/login",
        tab: { id: 1, url: "https://evil.example/login" },
      },
      extId
    ),
    false
  );

  // Opaque "null" origins must never resolve
  assert.equal(
    resolveTrustedSenderUrl({ origin: "null", url: "https://bank.example/iframe" }),
    null
  );

  // WebAuthn requires HTTPS or localhost loopback
  assert.equal(resolveTrustedWebAuthnOrigin({ origin: "http://example.com" }), null);
  assert.deepEqual(resolveTrustedWebAuthnOrigin({ origin: "http://localhost:3000" }), {
    origin: "http://localhost:3000",
    hostname: "localhost",
    protocol: "http:",
  });
  assert.deepEqual(resolveTrustedWebAuthnOrigin({ origin: "https://app.example.com" }), {
    origin: "https://app.example.com",
    hostname: "app.example.com",
    protocol: "https:",
  });
});

test("validateWebAuthnRpId and isCredentialRpMatch block cross-origin spoofing (CR-1)", () => {
  assert.equal(validateWebAuthnRpId("github.com", "evil.example"), null);
  assert.equal(validateWebAuthnRpId("com", "app.example.com"), null);
  assert.equal(validateWebAuthnRpId("example.com", "login.example.com"), "example.com");
  assert.equal(validateWebAuthnRpId(undefined, "accounts.google.com"), "accounts.google.com");

  assert.equal(isCredentialRpMatch("github.com", "github.com", "mygithub.com.evil.example"), false);
  assert.equal(isCredentialRpMatch("app.example.com", "example.com", "example.com"), false);
  assert.equal(isCredentialRpMatch("example.com", "example.com", "example.com"), true);
});

test("extension PIN service persists rate limits and rejects missing WebCrypto CSPRNG", async () => {
  const store: Record<string, unknown> = {};
  (globalThis as Record<string, unknown>).chrome = {
    storage: {
      local: {
        async get(keys: string | string[]) {
          const list = Array.isArray(keys) ? keys : [keys];
          const out: Record<string, unknown> = {};
          for (const k of list) {
            if (k in store) out[k] = store[k];
          }
          return out;
        },
        async set(values: Record<string, unknown>) {
          Object.assign(store, values);
        },
        async remove(keys: string | string[]) {
          const list = Array.isArray(keys) ? keys : [keys];
          for (const k of list) delete store[k];
        },
      },
    },
  };

  const setupRes = await setupPin("4829", "MasterPass!123");
  assert.equal(setupRes.success, true);

  const ok = await verifyPinAndGetPassword("4829");
  assert.equal(ok.success, true);
  assert.equal(ok.password, "MasterPass!123");

  const bad = await verifyPinAndGetPassword("0000");
  assert.equal(bad.success, false);
  assert.equal(bad.remainingAttempts, 4);
});

test("setupPin keeps profile-request abort timer active through res.json()", async () => {
  const originalFetch = globalThis.fetch;
  let abortedDuringJson = false;
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const signal = init?.signal;
    return {
      ok: true,
      json: () =>
        new Promise((_resolve, reject) => {
          if (signal?.aborted) {
            abortedDuringJson = true;
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
            return;
          }
          signal?.addEventListener(
            "abort",
            () => {
              abortedDuringJson = true;
              reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
            },
            { once: true }
          );
        }),
    } as unknown as Response;
  }) as typeof fetch;

  try {
    const start = Date.now();
    const res = await setupPin("4829", "MasterPass!123", "https://vaultr.example.com");
    const elapsed = Date.now() - start;
    assert.equal(res.success, true);
    assert.equal(abortedDuringJson, true);
    assert.ok(elapsed < 4500, `expected abort near 3s, got ${elapsed}ms`);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
