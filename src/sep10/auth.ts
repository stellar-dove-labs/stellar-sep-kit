import { buildQueryString, requestJson } from "../http.js";
import {
  assertSecureUrl,
  ChallengeSigner,
  ClientTransportOptions,
  isValidStellarAccount,
  Sep10ChallengeParams,
  Sep10ChallengeResponse,
  Sep10JwtPayload,
  Sep10TokenResponse,
  SepKitError,
} from "../types.js";

/**
 * Decodes the payload segment of a SEP-10 JWT without mutating or logging raw secrets.
 */
export function decodeSep10Jwt(token: string): Sep10JwtPayload {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) {
    throw new SepKitError("VALIDATION_ERROR", "Malformed SEP-10 JWT structure");
  }
  const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  try {
    const json = Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(json) as Sep10JwtPayload;
    if (typeof payload.sub !== "string" || typeof payload.exp !== "number") {
      throw new Error("Missing required JWT claims (sub, exp)");
    }
    return payload;
  } catch (err) {
    throw new SepKitError(
      "VALIDATION_ERROR",
      `Failed to decode SEP-10 JWT payload: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

/**
 * Checks whether a SEP-10 JWT is expired (with optional clock skew buffer in seconds).
 */
export function isSep10TokenExpired(
  token: string,
  skewSeconds = 30,
  nowMs: number = Date.now()
): boolean {
  const payload = decodeSep10Jwt(token);
  const nowSec = Math.floor(nowMs / 1000);
  return payload.exp <= nowSec + skewSeconds;
}

export interface VerifySep10JwtClaimsOptions {
  expectedAccount: string;
  expectedMemo?: string;
  expectedIssuer?: string;
  /** Allow this many seconds of clock drift when validating iat and exp. */
  skewSeconds?: number;
}

/**
 * Verifies SEP-10 JWT claims against the expected account and issuer.
 */
export function verifySep10JwtClaims(
  token: string,
  options: VerifySep10JwtClaimsOptions
): Sep10JwtPayload {
  const {
    expectedAccount,
    expectedMemo,
    expectedIssuer,
    skewSeconds = 30,
  } = options;

  if (!Number.isFinite(skewSeconds) || skewSeconds < 0) {
    throw new SepKitError(
      "VALIDATION_ERROR",
      "skewSeconds must be a non-negative finite number"
    );
  }

  if (!isValidStellarAccount(expectedAccount)) {
    throw new SepKitError(
      "VALIDATION_ERROR",
      "Invalid expected Stellar account"
    );
  }

  if (
    expectedMemo !== undefined &&
    !/^\d+$/.test(expectedMemo)
  ) {
    throw new SepKitError(
      "VALIDATION_ERROR",
      "Expected memo must be a numeric string"
    );
  }

  const payload = decodeSep10Jwt(token);

  const expectedSubject =
    expectedMemo === undefined
      ? expectedAccount
      : `${expectedAccount}:${expectedMemo}`;

  if (payload.sub !== expectedSubject) {
    throw new SepKitError(
      "VALIDATION_ERROR",
      "SEP-10 JWT subject does not match the expected account and memo"
    );
  }

  if (
    expectedIssuer !== undefined &&
    payload.iss !== expectedIssuer
  ) {
    throw new SepKitError(
      "VALIDATION_ERROR",
      "SEP-10 JWT issuer does not match the expected issuer"
    );
  }

  if (
    typeof payload.iat !== "number" ||
    !Number.isFinite(payload.iat)
  ) {
    throw new SepKitError(
      "VALIDATION_ERROR",
      "SEP-10 JWT has an invalid issued-at claim"
    );
  }

  if (
    typeof payload.exp !== "number" ||
    !Number.isFinite(payload.exp)
  ) {
    throw new SepKitError(
      "VALIDATION_ERROR",
      "SEP-10 JWT has an invalid expiration claim"
    );
  }

  const nowSeconds = Math.floor(Date.now() / 1000);

  if (payload.iat > nowSeconds + skewSeconds) {
    throw new SepKitError(
      "VALIDATION_ERROR",
      "SEP-10 JWT issued-at claim is in the future"
    );
  }

  if (payload.exp <= nowSeconds - skewSeconds) {
    throw new SepKitError(
      "VALIDATION_ERROR",
      "SEP-10 JWT has expired"
    );
  }

  return payload;
}


export class Sep10Client {
  public readonly webAuthEndpoint: string;

  constructor(
    webAuthEndpoint: string,
    private readonly options: ClientTransportOptions = {}
  ) {
    assertSecureUrl(webAuthEndpoint, options.allowHttp ?? false);
    this.webAuthEndpoint = webAuthEndpoint.replace(/\/+$/, "");
  }

  async fetchChallenge(params: Sep10ChallengeParams): Promise<Sep10ChallengeResponse> {
    if (!isValidStellarAccount(params.account)) {
      throw new SepKitError(
        "VALIDATION_ERROR",
        `Invalid Stellar account address: "${params.account}"`
      );
    }

    const qs = buildQueryString({
      account: params.account,
      memo: params.memo,
      home_domain: params.homeDomain,
      client_domain: params.clientDomain,
    });

    const result = await requestJson<Sep10ChallengeResponse>(
      `${this.webAuthEndpoint}${qs}`,
      {
        ...this.options,
        method: "GET",
        errorCode: "SEP10_ERROR",
      }
    );

    if (!result.transaction || typeof result.transaction !== "string") {
      throw new SepKitError(
        "SEP10_ERROR",
        "Anchor SEP-10 challenge response missing `transaction` XDR"
      );
    }

    return result;
  }

  async submitSignedChallenge(signedTransactionXdr: string): Promise<Sep10TokenResponse> {
    if (!signedTransactionXdr || signedTransactionXdr.trim().length === 0) {
      throw new SepKitError(
        "VALIDATION_ERROR",
        "signedTransactionXdr must be a non-empty base64 XDR string"
      );
    }

    const result = await requestJson<Sep10TokenResponse>(this.webAuthEndpoint, {
      ...this.options,
      method: "POST",
      body: { transaction: signedTransactionXdr },
      errorCode: "SEP10_ERROR",
    });

    if (!result.token || typeof result.token !== "string") {
      throw new SepKitError(
        "SEP10_ERROR",
        "Anchor SEP-10 token response missing `token` string"
      );
    }

    return result;
  }

  /**
   * Executes the full SEP-10 flow: fetch challenge -> invoke signer -> submit -> return JWT + decoded payload.
   */
  async authenticate(
    params: Sep10ChallengeParams,
    signer: ChallengeSigner
  ): Promise<{ token: string; payload: Sep10JwtPayload }> {
    const challenge = await this.fetchChallenge(params);
    const signedXdr = await signer(challenge.transaction, challenge.network_passphrase);
    const { token } = await this.submitSignedChallenge(signedXdr);
    const payload = decodeSep10Jwt(token);
    return { token, payload };
  }
}