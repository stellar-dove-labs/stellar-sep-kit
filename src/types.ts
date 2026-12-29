export type FetchLike = typeof fetch;

export type SepKitErrorCode =
  | "TOML_NOT_FOUND"
  | "TOML_PARSE_ERROR"
  | "INSECURE_URL"
  | "VALIDATION_ERROR"
  | "SEP10_ERROR"
  | "SEP24_ERROR"
  | "SEP38_ERROR"
  | "HTTP_ERROR"
  | "POLL_TIMEOUT";

export class SepKitError extends Error {
  constructor(
    public readonly code: SepKitErrorCode,
    message: string,
    public readonly status?: number,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "SepKitError";
  }
}

export interface ClientTransportOptions {
  fetchImpl?: FetchLike;
  /** Allow plain `http://` endpoints (for localhost / mock anchor testing only). */
  allowHttp?: boolean;
  timeoutMs?: number;
}

// ---------- SEP-1 Types ----------

export interface CurrencyMetadata {
  code?: string;
  issuer?: string;
  name?: string;
  desc?: string;
  status?: string;
  display_decimals?: number;
  is_asset_anchored?: boolean;
  anchor_asset_type?: string;
  anchor_asset?: string;
  [key: string]: unknown;
}

export interface StellarToml {
  VERSION?: string;
  NETWORK_PASSPHRASE?: string;
  SIGNING_KEY?: string;
  WEB_AUTH_ENDPOINT?: string;
  TRANSFER_SERVER?: string;
  TRANSFER_SERVER_SEP0024?: string;
  KYC_SERVER?: string;
  DIRECT_PAYMENT_SERVER?: string;
  ANCHOR_QUOTE_SERVER?: string;
  HORIZON_URL?: string;
  ACCOUNTS?: string[];
  DOCUMENTATION?: Record<string, unknown>;
  CURRENCIES?: CurrencyMetadata[];
  PRINCIPALS?: Record<string, unknown>[];
  VALIDATORS?: Record<string, unknown>[];
  [key: string]: unknown;
}

// ---------- SEP-10 Types ----------

export interface Sep10ChallengeParams {
  account: string;
  memo?: string;
  homeDomain?: string;
  clientDomain?: string;
}

export interface Sep10ChallengeResponse {
  transaction: string;
  network_passphrase?: string;
}

export interface Sep10TokenResponse {
  token: string;
}

export interface Sep10JwtPayload {
  iss?: string;
  sub: string;
  iat: number;
  exp: number;
  client_domain?: string;
  home_domain?: string;
  [key: string]: unknown;
}

export type ChallengeSigner = (
  challengeXdr: string,
  networkPassphrase?: string
) => Promise<string> | string;

// ---------- SEP-24 Types ----------

export interface Sep24AssetInfo {
  enabled: boolean;
  min_amount?: number;
  max_amount?: number;
  fee_fixed?: number;
  fee_percent?: number;
  fee_minimum?: number;
}

export interface Sep24InfoResponse {
  deposit: Record<string, Sep24AssetInfo>;
  withdraw: Record<string, Sep24AssetInfo>;
  fee?: { enabled: boolean; authentication_required?: boolean };
  features?: { account_creation?: boolean; claimable_balances?: boolean };
}

export interface Sep24InteractiveRequest {
  asset_code: string;
  asset_issuer?: string;
  amount?: string;
  account?: string;
  lang?: string;
  quote_id?: string;
  source_asset?: string;
  destination_asset?: string;
  [key: string]: string | undefined;
}

export interface Sep24InteractiveResponse {
  type: "interactive_customer_info_needed";
  url: string;
  id: string;
}

export type Sep24TransactionStatus =
  | "incomplete"
  | "pending_user_transfer_start"
  | "pending_user_transfer_complete"
  | "pending_external"
  | "pending_anchor"
  | "pending_stellar"
  | "pending_trust"
  | "pending_user"
  | "completed"
  | "refunded"
  | "expired"
  | "no_market"
  | "too_small"
  | "too_large"
  | "error";

export const SEP24_TERMINAL_STATUSES: ReadonlySet<Sep24TransactionStatus> = new Set([
  "completed",
  "refunded",
  "expired",
  "no_market",
  "too_small",
  "too_large",
  "error",
]);

export interface Sep24Transaction {
  id: string;
  kind: "deposit" | "withdrawal";
  status: Sep24TransactionStatus;
  status_eta?: number;
  more_info_url?: string;
  amount_in?: string;
  amount_in_asset?: string;
  amount_out?: string;
  amount_out_asset?: string;
  amount_fee?: string;
  amount_fee_asset?: string;
  started_at?: string;
  completed_at?: string;
  stellar_transaction_id?: string;
  external_transaction_id?: string;
  message?: string;
  refunded?: boolean;
  quote_id?: string;
}

export interface Sep24TransactionQuery {
  id?: string;
  stellar_transaction_id?: string;
  external_transaction_id?: string;
  lang?: string;
}

export interface Sep24ListTransactionsParams {
  asset_code: string;
  no_older_than?: string;
  limit?: number;
  kind?: "deposit" | "withdrawal";
  paging_id?: string;
  lang?: string;
}

export interface Sep24PollOptions {
  intervalMs?: number;
  timeoutMs?: number;
  onStatus?: (tx: Sep24Transaction) => void;
  signal?: AbortSignal;
}

// ---------- SEP-38 Types ----------

export interface Sep38DeliveryMethod {
  name: string;
  description: string;
}

export interface Sep38Asset {
  asset: string;
  sell_delivery_methods?: Sep38DeliveryMethod[];
  buy_delivery_methods?: Sep38DeliveryMethod[];
  country_codes?: string[];
}

export interface Sep38InfoResponse {
  assets: Sep38Asset[];
}

export interface Sep38PricesParams {
  sell_asset?: string;
  buy_asset?: string;
  sell_amount?: string;
  buy_amount?: string;
  sell_delivery_method?: string;
  buy_delivery_method?: string;
  country_code?: string;
}

export interface Sep38PricesResponse {
  buy_assets?: Array<{ asset: string; price: string; decimals: number }>;
  sell_assets?: Array<{ asset: string; price: string; decimals: number }>;
}

export interface Sep38PriceParams {
  sell_asset: string;
  buy_asset: string;
  sell_amount?: string;
  buy_amount?: string;
  sell_delivery_method?: string;
  buy_delivery_method?: string;
  country_code?: string;
  context: "sep6" | "sep24" | "sep31";
}

export interface Sep38FeeDetail {
  name: string;
  description?: string;
  amount: string;
}

export interface Sep38PriceResponse {
  total_price: string;
  price: string;
  sell_amount: string;
  buy_amount: string;
  fee: {
    total: string;
    asset: string;
    details?: Sep38FeeDetail[];
  };
}

export interface Sep38QuoteRequest {
  context: "sep6" | "sep24" | "sep31";
  sell_asset: string;
  buy_asset: string;
  sell_amount?: string;
  buy_amount?: string;
  expire_after?: string;
  sell_delivery_method?: string;
  buy_delivery_method?: string;
  country_code?: string;
}

export interface Sep38QuoteResponse {
  id: string;
  expires_at: string;
  total_price: string;
  price: string;
  sell_asset: string;
  sell_amount: string;
  buy_asset: string;
  buy_amount: string;
  fee: {
    total: string;
    asset: string;
    details?: Sep38FeeDetail[];
  };
}

// ---------- Validation Helpers ----------

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BASE32_LOOKUP = new Int8Array(128).fill(-1);
for (let i = 0; i < BASE32_ALPHABET.length; i++) {
  BASE32_LOOKUP[BASE32_ALPHABET.charCodeAt(i)] = i;
}

const STRKEY_VERSION_ED25519_PUBLIC_KEY = 6 << 3; // 'G' (0x30)
const STRKEY_VERSION_MED25519_PUBLIC_KEY = 12 << 3; // 'M' (0x60)
const STRKEY_VERSION_CONTRACT = 2 << 3; // 'C' (0x10)

/**
 * Computes the CRC-16/XModem checksum (polynomial 0x1021, init 0x0000) used by Stellar StrKeys.
 */
function crc16Xmodem(data: Uint8Array): number {
  let crc = 0x0000;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i]! << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc;
}

/**
 * Strictly decodes an unpadded uppercase RFC 4648 Base32 string.
 * Rejects non-alphabet characters, lowercase input, padding, and non-zero trailing bits.
 */
function decodeStrictBase32(input: string, expectedByteLength: number): Uint8Array | null {
  const output = new Uint8Array(expectedByteLength);
  let bitBuffer = 0;
  let bitCount = 0;
  let outIndex = 0;

  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 128) return null;
    const val = BASE32_LOOKUP[code]!;
    if (val === -1) return null;

    bitBuffer = (bitBuffer << 5) | val;
    bitCount += 5;

    if (bitCount >= 8) {
      bitCount -= 8;
      if (outIndex >= expectedByteLength) return null;
      output[outIndex++] = (bitBuffer >>> bitCount) & 0xff;
      bitBuffer &= (1 << bitCount) - 1;
    }
  }

  // Enforce exact byte length and canonical zero-padded trailing bits (e.g. 1 bit on 69-char M-keys).
  if (outIndex !== expectedByteLength || bitBuffer !== 0) {
    return null;
  }

  return output;
}

function isValidStrKey(
  value: string,
  expectedLength: number,
  expectedVersionByte: number,
  expectedPayloadBytes: number
): boolean {
  if (typeof value !== "string" || value.length !== expectedLength) {
    return false;
  }

  const totalBytes = 1 + expectedPayloadBytes + 2;
  const decoded = decodeStrictBase32(value, totalBytes);
  if (!decoded || decoded[0] !== expectedVersionByte) {
    return false;
  }

  const payloadWithVersion = decoded.subarray(0, totalBytes - 2);
  const expectedChecksum = decoded[totalBytes - 2]! | (decoded[totalBytes - 1]! << 8);
  return crc16Xmodem(payloadWithVersion) === expectedChecksum;
}

/**
 * Validates a Stellar Ed25519 public key (`G...`) via strict Base32 decoding,
 * version-byte verification, and CRC16-XModem checksum validation.
 */
export function isValidStellarPublicKey(value: string): boolean {
  return isValidStrKey(value, 56, STRKEY_VERSION_ED25519_PUBLIC_KEY, 32);
}

/**
 * Validates a Stellar SEP-23 muxed account (`M...`) via strict Base32 decoding,
 * version-byte verification, canonical trailing-bit check, and CRC16-XModem checksum validation.
 */
export function isValidStellarMuxedAccount(value: string): boolean {
  return isValidStrKey(value, 69, STRKEY_VERSION_MED25519_PUBLIC_KEY, 40);
}

/**
 * Validates a Soroban contract ID (`C...`) via strict Base32 decoding,
 * version-byte verification, and CRC16-XModem checksum validation.
 */
export function isValidStellarContractId(value: string): boolean {
  return isValidStrKey(value, 56, STRKEY_VERSION_CONTRACT, 32);
}

/**
 * Validates a Stellar account identifier (`G...` public key, `M...` muxed account, or `C...` contract ID).
 */
export function isValidStellarAccount(value: string): boolean {
  return (
    isValidStellarPublicKey(value) ||
    isValidStellarMuxedAccount(value) ||
    isValidStellarContractId(value)
  );
}

export function assertSecureUrl(rawUrl: string, allowHttp = false): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SepKitError("VALIDATION_ERROR", `Invalid URL: ${rawUrl}`);
  }
  if (parsed.protocol !== "https:" && !(allowHttp && parsed.protocol === "http:")) {
    throw new SepKitError(
      "INSECURE_URL",
      `Refusing non-HTTPS endpoint "${rawUrl}". Pass allowHttp: true for local development only.`
    );
  }
  return parsed;
}
