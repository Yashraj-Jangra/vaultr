import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  extractDomainHost,
  getBaseRootDomain,
  calculateDomainMatchScore,
  isIpAddress,
} from "../src/domain";

describe("domain host extraction (CR-6 & URL canonicalization)", () => {
  it("extracts and normalizes standard web URLs and bare domains", () => {
    assert.equal(extractDomainHost("https://WWW.Example.com:8443/login?next=/vault"), "example.com");
    assert.equal(extractDomainHost("app.example.co.uk/settings#security"), "app.example.co.uk");
    assert.equal(extractDomainHost("192.168.1.50:3000/dashboard"), "192.168.1.50");
    assert.equal(extractDomainHost("localhost:3005/vault"), "localhost");
    assert.equal(extractDomainHost("www.example.com...."), "example.com");
  });

  it("handles IPv6 authority literals without letting path tokens spoof intranet hosts", () => {
    assert.equal(extractDomainHost("https://[::1]:8080/api"), "::1");
    assert.equal(extractDomainHost("[2001:db8::1]:443/path"), "2001:db8::1");
    assert.equal(extractDomainHost("::1"), "::1");
    assert.equal(extractDomainHost("2001:DB8:0:0:0:0:0:1"), "2001:db8::1");
    assert.equal(calculateDomainMatchScore("2001:DB8:0:0:0:0:0:1", "https://[2001:db8::1]/"), 3);

    // Non-IPv6 hex-only host:port inputs must still normalize through URL parsing
    assert.equal(extractDomainHost("db:5432"), "db");
    assert.equal(extractDomainHost("cafe:8080/admin"), "cafe");
    assert.equal(calculateDomainMatchScore("db:5432", "https://db/login"), 3);

    // CR-6 regression: bracketed hex tokens inside path/query must not become hostname
    assert.equal(extractDomainHost("https://evil.example/[db]/login"), "evil.example");
    assert.equal(extractDomainHost("https://evil.example/login?host=[ad]"), "evil.example");
    assert.equal(extractDomainHost("https://evil.example/#[deadbeef]"), "evil.example");
    assert.equal(extractDomainHost("evil.example/[db]"), "evil.example");
    assert.equal(extractDomainHost("[db]"), "");
  });

  it("rejects browser-internal and non-web URI schemes", () => {
    assert.equal(extractDomainHost("chrome://settings"), "");
    assert.equal(extractDomainHost("about:blank"), "");
    assert.equal(extractDomainHost("javascript:alert(1)"), "");
    assert.equal(extractDomainHost("data:text/html,<h1>x</h1>"), "");
    assert.equal(extractDomainHost("mailto:user@example.com"), "");
    assert.equal(extractDomainHost("androidapp://com.example.app"), "");
    assert.equal(extractDomainHost("https://chrome.google.com/webstore"), "chrome.google.com");
    assert.equal(extractDomainHost("https://edge.microsoft.com/addons"), "edge.microsoft.com");
  });

  it("strips thousands of trailing dots in linear time without ReDoS", () => {
    const start = performance.now();
    const host = extractDomainHost(`https://example.com${".".repeat(50000)}`);
    const elapsedMs = performance.now() - start;
    assert.equal(host, "example.com");
    assert.ok(elapsedMs < 200, `Expected linear runtime, took ${elapsedMs}ms`);
  });

  it("recognizes IPv4 and IPv6 addresses accurately", () => {
    assert.equal(isIpAddress("127.0.0.1"), true);
    assert.equal(isIpAddress("[::1]"), true);
    assert.equal(isIpAddress("2001:DB8::1"), true);
    assert.equal(isIpAddress("db:5432"), false);
    assert.equal(isIpAddress("cafe:8080"), false);
    assert.equal(isIpAddress("example.com"), false);
  });
});

describe("domain suffix boundaries and match scoring (CR-4)", () => {
  it("resolves ICANN multi-part ccTLDs and standard registrable domains", () => {
    assert.equal(getBaseRootDomain("login.example.co.uk"), "example.co.uk");
    assert.equal(getBaseRootDomain("portal.bank.co.in"), "bank.co.in");
    assert.equal(getBaseRootDomain("sub.example.com"), "example.com");
  });

  it("isolates tenants under multi-tenant private hosting suffixes", () => {
    assert.equal(getBaseRootDomain("alice.github.io"), "alice.github.io");
    assert.equal(getBaseRootDomain("app.alice.github.io"), "alice.github.io");
    assert.equal(getBaseRootDomain("bob.github.io"), "bob.github.io");

    // Different tenants under github.io / vercel.app / pages.dev / qzz.io must never match
    assert.equal(calculateDomainMatchScore("https://alice.github.io", "https://bob.github.io", true), 0);
    assert.equal(calculateDomainMatchScore("https://app.vercel.app", "https://evil.vercel.app", true), 0);
    assert.equal(calculateDomainMatchScore("https://team.pages.dev", "https://attacker.pages.dev", true), 0);
    assert.equal(calculateDomainMatchScore("https://vaultr.cvweb.qzz.io", "https://attacker.qzz.io", true), 0);

    // Subdomains belonging to the SAME tenant still match
    assert.equal(calculateDomainMatchScore("https://alice.github.io", "https://app.alice.github.io", true), 2);
    assert.equal(calculateDomainMatchScore("https://api.alice.github.io", "https://app.alice.github.io", true), 1);

    // Preserve 'www' when it is itself a private-suffix tenant label (e.g. www.github.io)
    assert.equal(extractDomainHost("https://www.github.io"), "www.github.io");
    assert.equal(calculateDomainMatchScore("https://www.github.io", "https://app.www.github.io", true), 2);
    assert.equal(calculateDomainMatchScore("https://www.github.io", "https://bob.github.io", true), 0);
  });

  it("requires exact host matching for internal/unknown TLDs, IPs, localhost, and suffix-only hosts", () => {
    assert.equal(calculateDomainMatchScore("https://hr.corp.internal", "https://evil.corp.internal", true), 0);
    assert.equal(calculateDomainMatchScore("https://corp.internal", "https://evil.corp.internal", true), 0);
    assert.equal(calculateDomainMatchScore("https://hr.corp.internal", "https://hr.corp.internal", true), 3);

    assert.equal(calculateDomainMatchScore("https://github.io", "https://alice.github.io", true), 0);
    assert.equal(calculateDomainMatchScore("http://192.168.1.10:3000", "http://192.168.1.10:8080", true), 3);
    assert.equal(calculateDomainMatchScore("http://localhost:3000", "http://localhost:3005", true), 3);
  });

  it("enforces strict exact match when allowBaseDomain is false", () => {
    assert.equal(calculateDomainMatchScore("https://example.com", "https://app.example.com", false), 0);
    assert.equal(calculateDomainMatchScore("https://app.example.com", "https://app.example.com", false), 3);
  });
});
