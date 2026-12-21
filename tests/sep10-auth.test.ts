import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  decodeSep10Jwt,
  isSep10TokenExpired,
  verifySep10JwtClaims,
  Sep10Client
} from "../src/sep10/auth.js";

function makeJwt(payload: Record<string, unknown>): string {
  const h = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${h}.${p}.sig`;
}

describe("SEP-10 Web Authentication helpers", () => {
  it("decodes JWT claims and checks expiration with clock skew", () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const validJwt = makeJwt({
      sub: "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO",
      iat: nowSec,
      exp: nowSec + 3600,
    });
    const decoded = decodeSep10Jwt(validJwt);
    assert.equal(decoded.sub, "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO");
    assert.equal(isSep10TokenExpired(validJwt, 30), false);

    const expiredJwt = makeJwt({
      sub: "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO",
      iat: nowSec - 7200,
      exp: nowSec - 10,
    });
    assert.equal(isSep10TokenExpired(expiredJwt, 30), true);
  });

  it("rejects non-HTTPS endpoints unless allowHttp is explicitly enabled", () => {
    assert.throws(
      () => new Sep10Client("http://localhost:8080/auth"),
      /Refusing non-HTTPS/
    );
    const ok = new Sep10Client("http://localhost:8080/auth", { allowHttp: true });
    assert.equal(ok.webAuthEndpoint, "http://localhost:8080/auth");
  });

  it("rejects invalid Stellar account formats before network calls", async () => {
    const client = new Sep10Client("https://anchor.example.com/auth");
    await assert.rejects(
      () => client.fetchChallenge({ account: "INVALID_ACCOUNT" }),
      /Invalid Stellar account/
    );
  });
  
it("verifies matching G-address and issuer claims", () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const account =
    "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO";

  const token = makeJwt({
    sub: account,
    iss: "https://anchor.example.com",
    iat: nowSec,
    exp: nowSec + 3600
  });

  const payload = verifySep10JwtClaims(token, {
    expectedAccount: account,
    expectedIssuer: "https://anchor.example.com"
  });

  assert.equal(payload.sub, account);
});

it("verifies a matching muxed account", () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const account = `M${"A".repeat(68)}`;

  const token = makeJwt({
    sub: account,
    iat: nowSec,
    exp: nowSec + 3600
  });

  assert.equal(
    verifySep10JwtClaims(token, {
      expectedAccount: account
    }).sub,
    account
  );
});

it("verifies a memo-qualified subject", () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const account =
    "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO";

  const token = makeJwt({
    sub: `${account}:12345`,
    iat: nowSec,
    exp: nowSec + 3600
  });

  assert.equal(
    verifySep10JwtClaims(token, {
      expectedAccount: account,
      expectedMemo: "12345"
    }).sub,
    `${account}:12345`
  );
});

it("rejects mismatched account, memo and issuer", () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const account =
    "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO";

  const token = makeJwt({
    sub: `${account}:12345`,
    iss: "https://anchor.example.com",
    iat: nowSec,
    exp: nowSec + 3600
  });

  assert.throws(() =>
    verifySep10JwtClaims(token, {
      expectedAccount: `G${"A".repeat(55)}`,
      expectedMemo: "12345"
    })
  );

  assert.throws(() =>
    verifySep10JwtClaims(token, {
      expectedAccount: account,
      expectedMemo: "67890"
    })
  );

  assert.throws(() =>
    verifySep10JwtClaims(token, {
      expectedAccount: account,
      expectedMemo: "12345",
      expectedIssuer: "https://wrong.example.com"
    })
  );
});

it("rejects missing issued-at and expired claims", () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const account =
    "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO";

  const missingIat = makeJwt({
    sub: account,
    exp: nowSec + 3600
  });

  const expired = makeJwt({
    sub: account,
    iat: nowSec - 3600,
    exp: nowSec - 60
  });

  assert.throws(() =>
    verifySep10JwtClaims(missingIat, {
      expectedAccount: account
    })
  );

  assert.throws(() =>
    verifySep10JwtClaims(expired, {
      expectedAccount: account
    })
  );
});
});
