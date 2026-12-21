# Engineering Roadmap — `stellar-sep-kit`

This document tracks the multi-milestone engineering roadmap for `stellar-dove-labs/stellar-sep-kit` across 12 Stellar Ecosystem Proposal & SDK tracks (35 Trivial / 37 Medium / 12 High).

> **Contributing via Stellar Wave:** Open tasks from this roadmap are tracked in the [GitHub Issues](https://github.com/stellar-dove-labs/stellar-sep-kit/issues) tab and scheduled across monthly Drips Wave sprints. Please apply and wait to be assigned before opening a pull request.

---

## Track 1: SEP-1 `stellar.toml` Spec & Validation

### 1. `[feat]: Support multiline basic and literal strings in SEP-1 TOML parser`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-1`
- **Scope:** Extend `parseStellarToml` in `src/sep1/toml.ts` to handle TOML triple-quoted multiline strings (`"""..."""` and `'''...'''`) commonly used in `[DOCUMENTATION]` `ORG_DESCRIPTION` and `[[CURRENCIES]]` `desc` fields.
- **Acceptance Criteria:**
  - Preserves line breaks per TOML v1.0 rules (stripping immediate leading newline after opening `"""`).
  - Throws `TOML_PARSE_ERROR` on unterminated multiline strings.
  - Unit tests cover both basic and literal multiline blocks.

### 2. `[feat]: Support nested dotted tables and inline tables in SEP-1 TOML parser`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-1`
- **Scope:** Support dotted keys (e.g., `DOCUMENTATION.ORG_NAME = "..."`) and TOML inline tables (`{ key = "val" }`) in `src/sep1/toml.ts`.
- **Acceptance Criteria:**
  - Merges dotted keys cleanly into nested objects without overwriting sibling fields.
  - Rejects duplicate conflicting key redefinitions with `TOML_PARSE_ERROR`.
  - Covered by deterministic unit tests.

### 3. `[feat]: Implement SEP-1 currency lookup helpers (findCurrency, getAnchoredAssets)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-1`
- **Scope:** Add convenience helpers on `StellarAnchorClient` and `src/sep1/toml.ts` to find a currency by `(code, issuer?)`, filter active/live currencies, and list anchored fiat/RWA assets.
- **Acceptance Criteria:**
  - Case-sensitive code matching with optional issuer disambiguation.
  - Unit tests cover multiple assets sharing a code with different issuers.

### 4. `[feat]: Support linked external currency TOML files (toml field in [[CURRENCIES]])`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-1`
- **Scope:** Per SEP-1, a `[[CURRENCIES]]` entry may specify `toml = "https://..."` pointing to an external TOML file for that currency; add `resolveCurrencyToml(currency, options)` with HTTPS and redirect guards.
- **Acceptance Criteria:**
  - Enforces `assertSecureUrl` and caps recursion depth to prevent infinite redirect/fetch loops.
  - Unit tests cover valid linked currency TOMLs and malformed URL rejection.

### 5. `[feat]: Add in-memory TTL cache for fetched stellar.toml files`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `performance`, `good first issue`, `sep-1`
- **Scope:** Add an optional `TomlCache` (default TTL 5 minutes) to `fetchStellarToml` / `StellarAnchorClient.fromDomain` so high-traffic apps don't repeatedly fetch `/.well-known/stellar.toml`.
- **Acceptance Criteria:**
  - Supports `cacheTtlMs`, manual `clearCache(domain?)`, and cache bypass (`noCache: true`).
  - Unit tests verify cache hit, expiry reload, and manual invalidation.

### 6. `[feat]: Validate SEP-1 [[VALIDATORS]] and [DOCUMENTATION] required fields`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-1`
- **Scope:** Expand `validateStellarToml` in `src/sep1/toml.ts` to validate `VALIDATORS[*].PUBLIC_KEY` StrKeys, `HISTORY` URLs, and `DOCUMENTATION.ORG_URL` / `ORG_OFFICIAL_EMAIL`.
- **Acceptance Criteria:**
  - Separates hard `errors` (invalid keys/URLs) from advisory `warnings` (missing optional metadata).
  - Unit tests cover valid and invalid validator/documentation blocks.

### 7. `[feat]: Add stellar.toml serializer (serializeStellarToml) for anchor config generation`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-1`
- **Scope:** Implement `serializeStellarToml(toml: StellarToml): string` converting a typed `StellarToml` object back into a spec-compliant `stellar.toml` document (and use it in `MockAnchorServer`).
- **Acceptance Criteria:**
  - Round-trips cleanly: `parseStellarToml(serializeStellarToml(obj))` equals `obj`.
  - Properly escapes special characters in quoted strings.

---

## Track 2: SEP-10 Web Authentication & Security

### 8. `[feat]: Add client-side SEP-10 challenge XDR structural verifier`
- **Complexity:** High (200 pts)
- **Labels:** `security`, `enhancement`, `sep-10`
- **Scope:** Inspect SEP-10 challenge transaction envelopes before calling `signer`: verify sequence number is `0`, first `ManageData` operation matches `home_domain`, `web_auth_domain` matches the endpoint host, and `timeBounds` are within an acceptable window.
- **Acceptance Criteria:**
  - Rejects non-zero sequence numbers or mismatched `home_domain` with `SEP10_ERROR` before signing.
  - Unit tests cover valid challenges and replay/spoofing attack payloads.

### 9. `[feat]: Support SEP-10 client attribution (client_domain + clientDomainSigner)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-10`
- **Scope:** Extend `Sep10Client.authenticate` to accept an optional `clientDomain` and `clientDomainSigner` callback so non-custodial wallets can co-sign SEP-10 challenges for client attribution.
- **Acceptance Criteria:**
  - Passes `client_domain` query parameter on `GET /auth`, invokes both user and client-domain signers in order, and submits the dual-signed XDR.
  - Unit tests verify dual-signing flow and error handling when client signer rejects.

### 10. `[feat]: Support SEP-10 muxed accounts (M...) and memo authentication`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-10`
- **Scope:** Enforce SEP-10 rule that `memo` must NOT be passed when `account` is a muxed address (`M...`), and validate `memo` is a valid unsigned 64-bit integer string when provided with a `G...` account.
- **Acceptance Criteria:**
  - Rejects `M...` + `memo` combination and non-numeric memos with `VALIDATION_ERROR`.
  - Covered by unit tests in `tests/sep10-auth.test.ts`.

### 11. `[feat]: Add TokenManager with automatic SEP-10 JWT caching and proactive refresh`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-10`
- **Scope:** Implement `Sep10TokenManager` that caches JWTs keyed by `(homeDomain, account, memo)`, deduplicates concurrent `authenticate()` calls (in-flight promise coalescing), and proactively refreshes tokens before `exp - skewSeconds`.
- **Acceptance Criteria:**
  - Concurrent callers share a single auth handshake instead of issuing duplicate challenges.
  - Unit tests verify caching, proactive expiry refresh, and concurrent coalescing.

### 12. `[feat]: Add pluggable JwtStorage interface (MemoryStorage, WebStorage adapter)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-10`
- **Scope:** Define an async `JwtStorage` interface (`get`, `set`, `delete`) with a built-in `MemoryJwtStorage` implementation and safe browser `sessionStorage` adapter (avoiding insecure `localStorage` by default).
- **Acceptance Criteria:**
  - Works seamlessly in Node.js (SSR-safe) and browser environments.
  - Unit tests verify store/read/delete and SSR fallback.

### 13. `[feat]: Verify SEP-10 JWT subject (sub) and issuer (iss) claims match expected account/endpoint`
- **Complexity:** Trivial (100 pts)
- **Labels:** `security`, `good first issue`, `sep-10`
- **Scope:** Add `verifySep10JwtClaims(token, { expectedAccount, expectedMemo?, expectedIssuer? })` validating `sub` (including `G...:memo` format), `iss`, `iat`, and `exp`.
- **Acceptance Criteria:**
  - Rejects tokens minted for a different account or mismatched memo.
  - Unit tests cover standard `G...`, muxed `M...`, and `G...:12345` memo `sub` formats.

### 14. `[feat]: Add Stellar Ed25519 StrKey CRC16-XModem checksum validator`
- **Complexity:** Medium (150 pts)
- **Labels:** `security`, `enhancement`, `sep-10`
- **Scope:** Upgrade `isValidStellarPublicKey` and `isValidStellarAccount` in `src/types.ts` from regex-only to full Base32 decoding + version-byte + CRC16-XModem checksum verification (zero dependencies).
- **Acceptance Criteria:**
  - Rejects 56-character `G...` strings with flipped characters / invalid checksums while accepting valid Testnet/Mainnet `G...`, `M...`, and `C...` keys.
  - Unit tests verify known Stellar test vectors and corrupted checksums.

---

## Track 3: SEP-24 Interactive Deposit & Withdrawal

### 15. `[feat]: Support multipart/form-data encoding option for SEP-24 interactive requests`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-24`
- **Scope:** Many real-world Stellar Anchors expect `multipart/form-data` (or `application/x-www-form-urlencoded`) on `POST /transactions/{deposit|withdraw}/interactive`; add a configurable `encoding: "json" | "multipart" | "form"` option in `Sep24Client`.
- **Acceptance Criteria:**
  - Uses native `FormData` / `URLSearchParams` cleanly without manual boundary bugs.
  - MockAnchorServer and unit tests verify all 3 encodings.

### 16. `[feat]: Add SEP-24 popup / iframe URL builder with callback=postMessage helper`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-24`
- **Scope:** Implement `buildInteractiveUrl(baseUrl, { callback?: "postMessage" | string, lang?: string })` safely appending SEP-24 interactive query parameters without clobbering existing token query params.
- **Acceptance Criteria:**
  - Preserves Anchor's signed `token` query param intact and rejects non-HTTPS callback URLs.
  - Covered by unit tests.

### 17. `[feat]: Add SEP-24 postMessage listener helper for browser wallet integrations`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `security`, `sep-24`
- **Scope:** Implement `listenForSep24PostMessage(expectedOrigin, onTransaction)` validating `event.origin === expectedOrigin` strictly before parsing `event.data.transaction` updates from Anchor popups.
- **Acceptance Criteria:**
  - Ignores messages from untrusted origins and malformed payloads safely.
  - Returns an unsubscribe cleanup function; covered by mocked window event tests.

### 18. `[feat]: Add SEP-24 fee endpoint client (GET /fee) with local fallback calculation`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-24`
- **Scope:** Add `getFee(jwt, { operation, asset_code, amount, type? })` calling SEP-24 `GET /fee` plus a pure `estimateFeeFromInfo(assetInfo, amount)` helper using `fee_fixed`, `fee_percent`, and `fee_minimum`.
- **Acceptance Criteria:**
  - Handles both `fee.enabled === true` (server call) and `fee.enabled === false` (local calculation).
  - Unit tests cover `fee_minimum` floor clamping and percentage math.

### 19. `[feat]: Add async generator pagination iterator for SEP-24 listTransactions`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-24`
- **Scope:** Implement `iterateTransactions(jwt, params): AsyncGenerator<Sep24Transaction>` automatically walking `paging_id` cursors until all pages are consumed or `maxItems` is reached.
- **Acceptance Criteria:**
  - Prevents infinite loops if an Anchor returns a repeated `paging_id`.
  - Unit tests cover multi-page cursors, empty results, and `maxItems` cutoff.

### 20. `[feat]: Add SEP-24 withdrawal Stellar payment instruction extractor`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-24`
- **Scope:** Add `extractWithdrawalInstructions(tx: Sep24Transaction)` validating and returning `{ destination: withdraw_anchor_account, memo: withdraw_memo, memoType: withdraw_memo_type, amount: amount_in }` when `status === "pending_user_transfer_start"`.
- **Acceptance Criteria:**
  - Extends `Sep24Transaction` with full SEP-24 withdrawal fields (`withdraw_anchor_account`, `withdraw_memo`, `withdraw_memo_type`).
  - Unit tests cover ready vs. incomplete withdrawals and invalid destination accounts.

### 21. `[feat]: Add exponential backoff polling strategy to Sep24Client.pollTransaction`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-24`
- **Scope:** Support `backoffMultiplier` and `maxIntervalMs` in `Sep24PollOptions` (and respect Anchor's `status_eta` hint when present) so long-running bank wire deposits don't hammer Anchor servers.
- **Acceptance Criteria:**
  - Backward compatible with fixed `intervalMs` default.
  - Unit tests verify interval growth and ceiling clamping.

---

## Track 4: SEP-38 RFQ Quotes & FX Pricing

### 22. `[feat]: Add SEP-38 Asset Identification Format parser & builder (stellar: / iso4217:)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-38`
- **Scope:** Implement `parseSep38Asset(id)` and `formatSep38Asset(asset)` supporting `stellar:native`, `stellar:<CODE>:<ISSUER>`, and `iso4217:<CURRENCY>` (3-letter uppercase ISO codes).
- **Acceptance Criteria:**
  - Validates Stellar issuer StrKey and 3-letter ISO-4217 codes, throwing `VALIDATION_ERROR` on malformed strings.
  - Covered by unit tests.

### 23. `[feat]: Add SEP-38 quote expiration countdown & validity guard helpers`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-38`
- **Scope:** Add `isQuoteExpired(quote, bufferMs?)` and `quoteRemainingMs(quote)` so wallets can warn users or auto-refresh expiring FX quotes before initiating a SEP-24/SEP-6/SEP-31 transfer.
- **Acceptance Criteria:**
  - Handles ISO-8601 UTC timestamps safely and returns `0` (never negative) once expired.
  - Covered by unit tests.

### 24. `[feat]: Add SEP-38 effective exchange rate and fee breakdown calculator`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-38`
- **Scope:** Add `analyzeQuotePricing(quote)` computing spread between `price` and `total_price`, effective fee percentage in basis points, and human-readable rate formatting (e.g., `1 USD = 0.9950 USDC`).
- **Acceptance Criteria:**
  - Uses string-safe decimal parsing (avoiding floating-point display glitches) and handles zero fees cleanly.
  - Covered by unit tests.

### 25. `[feat]: Add SEP-38 multi-anchor quote comparator (best-quote router)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `sep-38`
- **Scope:** Implement `compareAnchorPrices(clients, params)` querying indicative `/price` across multiple Anchors in parallel (`Promise.allSettled`), ranking them by best `buy_amount` (or lowest `sell_amount`), and surfacing per-anchor failures cleanly.
- **Acceptance Criteria:**
  - Returns sorted `{ rankings, failures }` without failing the whole comparison if one Anchor times out.
  - Unit tests verify ranking for both `sell_amount` and `buy_amount` modes.

### 26. `[feat]: Support optional auth fallback on SEP-38 /info, /prices, and /price`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-38`
- **Scope:** Allow `Sep38Client` to automatically retry with a SEP-10 token provider callback if an Anchor returns HTTP `403` on `/price` or `/prices` (since SEP-38 allows Anchors to require auth for personalized pricing).
- **Acceptance Criteria:**
  - Only retries once per call to prevent infinite auth loops.
  - Covered by unit tests.

### 27. `[feat]: Add SEP-38 delivery method discovery helper (getDeliveryMethods)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-38`
- **Scope:** Add `getDeliveryMethods(info, assetId, direction: "sell" | "buy")` extracting supported delivery methods and country codes from `Sep38InfoResponse` for UI dropdowns.
- **Acceptance Criteria:**
  - Returns empty array cleanly when asset is unsupported or has no delivery methods.
  - Covered by unit tests.

### 28. `[feat]: Add SEP-38 indicative-to-firm quote slippage guard (createQuoteWithSlippageGuard)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `security`, `sep-38`
- **Scope:** Add a helper that compares a newly locked firm `/quote` against the user's previewed indicative `expectedBuyAmount` and throws `SLIPPAGE_EXCEEDED` if the firm quote is worse than `maxSlippageBps`.
- **Acceptance Criteria:**
  - Calculates exact bps deviation and returns the locked quote when within bounds.
  - Unit tests cover exact match, within-tolerance, and exceeded slippage.

---

## Track 5: SEP-6 Programmatic Deposit & Withdrawal

### 29. `[feat]: Implement SEP-6 core types and Sep6Client (/info, /fee)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-6`
- **Scope:** Add `src/sep6/programmatic.ts` with typed `Sep6InfoResponse`, `Sep6FeeResponse`, `getInfo(lang?)`, `getFee(params, jwt?)`, and auto-wiring from `TRANSFER_SERVER` in `StellarAnchorClient`.
- **Acceptance Criteria:**
  - Exposes `anchor.sep6` and `anchor.requireSep6()` on `StellarAnchorClient`.
  - Unit tests cover `/info` parsing and `/fee` query serialization.

### 30. `[feat]: Implement SEP-6 programmatic deposit & deposit-exchange endpoints`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-6`
- **Scope:** Add `deposit(jwt, req)` (`GET /deposit`) and `depositExchange(jwt, req)` (`GET /deposit-exchange` with SEP-38 `quote_id`) handling both `200 OK` instructions and `403` `non_interactive_customer_info_needed` / `customer_info_status` responses cleanly.
- **Acceptance Criteria:**
  - Returns a discriminated union (`instructions` | `kyc_required` | `kyc_status`) instead of throwing opaque HTTP 403 errors on standard SEP-6 KYC responses.
  - Covered by unit tests.

### 31. `[feat]: Implement SEP-6 programmatic withdraw & withdraw-exchange endpoints`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-6`
- **Scope:** Add `withdraw(jwt, req)` (`GET /withdraw`) and `withdrawExchange(jwt, req)` (`GET /withdraw-exchange`) returning typed Anchor deposit account, memo, ETA, and KYC status unions.
- **Acceptance Criteria:**
  - Validates required `type` and `asset_code` parameters before making HTTP calls.
  - Covered by unit tests.

### 32. `[feat]: Implement SEP-6 transaction lookup, list, and polling helpers`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-6`
- **Scope:** Add `getTransaction`, `listTransactions`, and `pollTransaction` to `Sep6Client` with SEP-6-specific statuses (`pending_customer_info_update`, `pending_transaction_info_update`, etc.).
- **Acceptance Criteria:**
  - Handles `PATCH /transaction/:id` status hints and `AbortSignal` cancellation cleanly.
  - Covered by unit tests.

### 33. `[feat]: Implement SEP-6 PATCH /transaction/:id transaction info update endpoint`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-6`
- **Scope:** Support submitting updated transaction fields when an Anchor places a SEP-6 transaction in `pending_transaction_info_update` status.
- **Acceptance Criteria:**
  - Sends authenticated `PATCH /transaction/:id` JSON payload and validates response status.
  - Covered by unit tests.

### 34. `[feat]: Add SEP-6 endpoints to MockAnchorServer for offline E2E testing`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `sep-6`, `mock-anchor`
- **Scope:** Add `TRANSFER_SERVER` in `MockAnchorServer`'s `stellar.toml` and serve `/sep6/info`, `/sep6/deposit`, `/sep6/withdraw`, `/sep6/transaction`, and `/sep6/transactions` in `src/mock/anchor-server.ts`.
- **Acceptance Criteria:**
  - Full E2E test verifies `StellarAnchorClient.fromDomain` → SEP-10 → SEP-6 deposit & withdraw flow against `MockAnchorServer`.

### 35. `[feat]: Add SEP-6 required_info_updates field schema parser`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-6`
- **Scope:** Parse `required_info_updates.transaction` field maps into a normalized array of `{ name, description, choices?, optional }` descriptors for dynamic frontend forms.
- **Acceptance Criteria:**
  - Handles missing or empty field maps safely; covered by unit tests.

---

## Track 6: SEP-12 KYC Customer API

### 36. `[feat]: Implement SEP-12 Sep12Client GET /customer and status parser`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-12`
- **Scope:** Add `src/sep12/kyc.ts` implementing `getCustomer(jwt, params)` returning typed `ACCEPTED`, `PROCESSING`, `NEEDS_INFO`, and `REJECTED` states with `fields` and `provided_fields`, wired to `KYC_SERVER` in `StellarAnchorClient`.
- **Acceptance Criteria:**
  - Supports lookup by `id`, `account`, `memo`, `memo_type`, `type`, and `lang`.
  - Unit tests cover all 4 SEP-12 customer statuses.

### 37. `[feat]: Implement SEP-12 PUT /customer JSON & binary document upload`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `sep-12`
- **Scope:** Add `putCustomer(jwt, fields)` supporting both JSON submissions for text SEP-9 fields and `multipart/form-data` (`Blob`/`Uint8Array`) uploads for binary identity documents (`photo_id_front`, `photo_id_back`, `photo_proof_residence`).
- **Acceptance Criteria:**
  - Automatically switches to `multipart/form-data` when any field value is binary.
  - Never logs PII field values in error messages.
  - Covered by unit tests.

### 38. `[feat]: Implement SEP-12 DELETE /customer/:account (GDPR / right-to-erasure)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-12`
- **Scope:** Add `deleteCustomer(jwt, account, { memo?, memo_type? })` invoking authenticated `DELETE /customer/:account` per SEP-12.
- **Acceptance Criteria:**
  - Validates Stellar account address before issuing request and handles `200 OK` / `404` cleanly.
  - Covered by unit tests.

### 39. `[feat]: Implement SEP-12 PUT /customer/verification for email/phone OTP codes`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-12`
- **Scope:** Add `verifyCustomerFields(jwt, { id, fields })` submitting verification codes (e.g., `mobile_number_verification`, `email_address_verification`) to `PUT /customer/verification`.
- **Acceptance Criteria:**
  - Validates non-empty `id` and at least one verification code field.
  - Covered by unit tests.

### 40. `[feat]: Implement SEP-12 PUT /customer/callback webhook registration`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-12`
- **Scope:** Add `registerCallback(jwt, { url, id?, account?, memo?, memo_type? })` enforcing HTTPS callback URLs via `assertSecureUrl`.
- **Acceptance Criteria:**
  - Rejects non-HTTPS callback URLs unless `allowHttp: true`.
  - Covered by unit tests.

### 41. `[feat]: Implement SEP-12 POST /customer/files & GET /customer/files binary attachment API`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-12`
- **Scope:** Add `uploadFile(jwt, fileBytes, contentType)` (`POST /customer/files`) returning `file_id` and `listFiles(jwt, { file_id?, customer_id? })` (`GET /customer/files`) per SEP-12 file upload extension.
- **Acceptance Criteria:**
  - Enforces configurable max file size guard (default 10 MiB) before upload.
  - Covered by unit tests.

### 42. `[feat]: Add stateful SEP-12 KYC endpoints to MockAnchorServer`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `sep-12`, `mock-anchor`
- **Scope:** Serve `GET /kyc/customer`, `PUT /kyc/customer`, `DELETE /kyc/customer/:account`, and `PUT /kyc/customer/verification` on `MockAnchorServer` transitioning customers from `NEEDS_INFO` → `ACCEPTED` once required fields are submitted.
- **Acceptance Criteria:**
  - Full E2E test verifies `NEEDS_INFO` → `PUT /customer` → `ACCEPTED` → `DELETE` lifecycle.

---

## Track 7: SEP-31 Cross-Border Direct Payments

### 43. `[feat]: Implement SEP-31 core types and Sep31Client (/info)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-31`
- **Scope:** Add `src/sep31/direct-payment.ts` implementing `getInfo(jwt, lang?)` (`GET /info`) returning receive assets, sender/receiver SEP-12 types, and transaction field requirements, auto-wired from `DIRECT_PAYMENT_SERVER`.
- **Acceptance Criteria:**
  - Exposes `anchor.sep31` and `anchor.requireSep31()` on `StellarAnchorClient`.
  - Covered by unit tests.

### 44. `[feat]: Implement SEP-31 POST /transactions cross-border payment initiation`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-31`
- **Scope:** Add `createTransaction(jwt, req)` supporting `amount`, `asset_code`, `sender_id`, `receiver_id`, `quote_id`, `funding_method`, and `fields`, returning Stellar payment destination and memo.
- **Acceptance Criteria:**
  - Handles `400` `transaction_info_needed` and `customer_info_needed` responses with structured error details.
  - Covered by unit tests.

### 45. `[feat]: Implement SEP-31 GET /transactions/:id, PATCH /transactions/:id, and polling`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-31`
- **Scope:** Add `getTransaction`, `patchTransaction`, and `pollTransaction` covering SEP-31 lifecycle statuses (`pending_sender`, `pending_stellar`, `pending_customer_info_update`, `pending_receiver`, `completed`, `error`).
- **Acceptance Criteria:**
  - Stops polling on terminal statuses or `AbortSignal`.
  - Covered by unit tests.

### 46. `[feat]: Implement SEP-31 PUT /transactions/:id/callback webhook registration`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-31`
- **Scope:** Add `registerTransactionCallback(jwt, id, callbackUrl)` enforcing HTTPS URL validation.
- **Acceptance Criteria:**
  - Rejects empty transaction IDs or insecure URLs; covered by unit tests.

### 47. `[feat]: Add SEP-31 webhook signature verifier (X-Stellar-Signature / Signature header)`
- **Complexity:** High (200 pts)
- **Labels:** `security`, `enhancement`, `sep-31`
- **Scope:** Implement `verifyAnchorWebhookSignature({ header, rawBody, signingKey, maxAgeSeconds? })` verifying timestamp freshness and Stellar Ed25519 signature over `<timestamp>.<host>.<rawBody>` per SEP-31 / SEP-12 callback specs.
- **Acceptance Criteria:**
  - Rejects expired timestamps (replay protection) and invalid signatures cleanly.
  - Unit tests use real Ed25519 keypairs via Node `node:crypto`.

### 48. `[feat]: Add SEP-31 endpoints to MockAnchorServer for cross-border remittance E2E tests`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `sep-31`, `mock-anchor`
- **Scope:** Expose `DIRECT_PAYMENT_SERVER` and `/sep31/info`, `/sep31/transactions`, `/sep31/transactions/:id` on `MockAnchorServer` for full cross-border payment testing.
- **Acceptance Criteria:**
  - E2E test runs SEP-1 → SEP-10 → SEP-38 quote → SEP-31 payment creation → status polling.

### 49. `[feat]: Add SEP-31 multi-corridor fee & delivery-time comparison helper`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-31`
- **Scope:** Build a helper comparing multiple receiving Anchors' SEP-31 `/info` + SEP-38 `/price` responses for a target remittance corridor (e.g., `USDC -> NGN` or `USDC -> MXN`).
- **Acceptance Criteria:**
  - Surfaces supported asset pairs, required KYC types, and net payout amounts cleanly.

---

## Track 8: SEP-7 URIs, SEP-9 KYC Fields & SEP-45 Soroban Web Auth

### 50. `[feat]: Implement SEP-7 web+stellar: URI builder and parser (pay & tx operations)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-7`
- **Scope:** Add `src/sep7/uri.ts` implementing `buildPayUri`, `buildTxUri`, and `parseStellarUri` supporting `destination`, `amount`, `asset_code`, `asset_issuer`, `memo`, `memo_type`, `msg`, `network_passphrase`, `origin_domain`, and `signature`.
- **Acceptance Criteria:**
  - Enforces 300-character `msg` limit and strict URL encoding per SEP-7.
  - Round-trip unit tests cover both `web+stellar:pay` and `web+stellar:tx`.

### 51. `[feat]: Implement SEP-7 URI signature payload generator and Ed25519 verifier`
- **Complexity:** High (200 pts)
- **Labels:** `security`, `enhancement`, `sep-7`
- **Scope:** Implement SEP-7 `stellar.sep.7 - URI Scheme` SHA-256 signature payload construction (`35 zero bytes + 0x04 + "stellar.sep.7 - URI Scheme" + uri`) and signature verification using `origin_domain`'s `SIGNING_KEY`.
- **Acceptance Criteria:**
  - Verifies signed `web+stellar:` URIs using Node `node:crypto` Ed25519 verification.
  - Unit tests cover valid signatures, tampered amounts, and missing `origin_domain`.

### 52. `[feat]: Add typed SEP-9 Standard KYC & Organization field definitions & validators`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sep-9`
- **Scope:** Add `src/sep9/fields.ts` defining strongly typed Natural Person (`first_name`, `last_name`, `email_address`, `mobile_number`, `birth_date`, `bank_account_number`, etc.) and Organization KYC fields with format validators (ISO-8601 dates, E.164 phone numbers, ISO-3166 country codes).
- **Acceptance Criteria:**
  - Exports `validateSep9Fields(fields)` returning field-level errors cleanly.
  - Covered by unit tests.

### 53. `[feat]: Implement SEP-45 Soroban Contract Web Authentication client`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `sep-45`
- **Scope:** Add `src/sep45/contract-auth.ts` supporting Stellar's Soroban Smart Wallet authentication proposal (SEP-45): `GET /auth` with `account=C...` returning `authorization_entries`, signing `SorobanAuthorizationEntry` payloads, and `POST /auth` returning a Bearer JWT.
- **Acceptance Criteria:**
  - Validates `C...` Soroban contract address format and `WEB_AUTH_FOR_CONTRACTS_ENDPOINT` from SEP-1 `stellar.toml`.
  - Unit tests verify full SEP-45 flow with mocked contract signer.

### 54. `[feat]: Add SEP-45 mock endpoint to MockAnchorServer for smart-wallet testing`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-45`, `mock-anchor`
- **Scope:** Advertise `WEB_AUTH_FOR_CONTRACTS_ENDPOINT` in `MockAnchorServer` and implement mock SEP-45 challenge/token endpoints accepting `C...` contract accounts.
- **Acceptance Criteria:**
  - E2E test authenticates a `C...` contract account against `MockAnchorServer` and calls SEP-24 with the issued JWT.

### 55. `[feat]: Add SEP-2 / Federation address resolver (alice*example.com -> G...)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sep-2`
- **Scope:** Add `src/sep2/federation.ts` resolving `name*domain.com` via `FEDERATION_SERVER` from SEP-1 `stellar.toml`, plus reverse lookup by Stellar public key.
- **Acceptance Criteria:**
  - Validates federation address syntax, enforces HTTPS, and returns `{ stellar_address, account_id, memo_type?, memo? }`.
  - Covered by unit tests.

### 56. `[feat]: Add SEP-20 / SEP-23 asset & muxed account utility helpers`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`
- **Scope:** Add helper utilities to normalize Stellar asset representations between `CODE:ISSUER`, `{ code, issuer }`, and SEP-38 `stellar:CODE:ISSUER` / `stellar:native` formats.
- **Acceptance Criteria:**
  - Handles native `XLM` / `native` conversions cleanly and rejects invalid asset codes (> 12 chars).

---

## Track 9: Mock Anchor Server & Conformance Test Harness

### 57. `[feat]: Add Chaos / Fault-Injection mode to MockAnchorServer`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `mock-anchor`, `testing`
- **Scope:** Add optional fault-injection controls to `MockAnchorServer` (`latencyMs`, `failRate`, `expireJwtImmediately`, `forceStatusCode`) so wallet developers can test timeout, retry, and error UIs reliably.
- **Acceptance Criteria:**
  - Deterministic mode (`failNextRequests(n, status)`) for repeatable automated tests.
  - Covered by unit tests.

### 58. `[feat]: Add admin control REST endpoints on MockAnchorServer (/__mock/...)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `mock-anchor`
- **Scope:** Expose local-only control endpoints (`POST /__mock/transactions/:id/status`, `POST /__mock/reset`, `GET /__mock/state`) so browser E2E frameworks (Playwright/Cypress) can transition SEP-24 transactions to `completed` or `error` during UI tests.
- **Acceptance Criteria:**
  - Only enabled when bound to loopback (`127.0.0.1`/`localhost`) or explicitly opted in.
  - Covered by HTTP integration tests.

### 59. `[feat]: Add built-in interactive HTML checkout simulator page on MockAnchorServer`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `mock-anchor`
- **Scope:** Serve a minimal, zero-dependency HTML page at `GET /sep24/interactive/:id` with buttons to simulate **Complete Deposit**, **Fail Transaction**, or **Cancel**, automatically posting SEP-24 `postMessage` events back to the opener window!
- **Acceptance Criteria:**
  - Lets frontend devs click through a real popup flow locally without needing an external Testnet anchor.
  - Properly escapes HTML inputs and serves valid HTML5.

### 60. `[feat]: Add SEP Anchor Conformance Suite CLI (stellar-sep-conformance <domain>)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `testing`
- **Scope:** Build a conformance runner checking any live or local Anchor domain against SEP-1 (`stellar.toml` headers, CORS, StrKeys), SEP-10 (challenge format & invalid-account 400 handling), SEP-24 (`/info` schema & 403 auth guard), and SEP-38 (`/info` & mutually exclusive amount validation).
- **Acceptance Criteria:**
  - Outputs pass/warn/fail conformance scorecard in table, JSON, or Markdown.
  - Passes 100% against `MockAnchorServer` in CI.

### 61. `[feat]: Add CORS preflight (OPTIONS) handling to MockAnchorServer`
- **Complexity:** Trivial (100 pts)
- **Labels:** `bug`, `good first issue`, `mock-anchor`
- **Scope:** Handle `OPTIONS` preflight requests with `Access-Control-Allow-Methods` and `Access-Control-Allow-Headers: Authorization, Content-Type` so browser dApps on `http://localhost:3000` can call `stellar-mock-anchor` without CORS errors.
- **Acceptance Criteria:**
  - Returns HTTP `204` on `OPTIONS` across all routes; covered by HTTP test.

### 62. `[feat]: Add configurable asset catalog JSON file (--config) for stellar-mock-anchor CLI`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `mock-anchor`
- **Scope:** Allow `stellar-mock-anchor --port 8080 --config anchor.json` to customize supported currencies (e.g., USDC, EURC, NGN, MXN), min/max limits, fees, and FX rates without editing code.
- **Acceptance Criteria:**
  - Validates JSON config on startup with clear error messages; covered by tests.

### 63. `[feat]: Add request/response debug logger (--verbose) to stellar-mock-anchor CLI`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `mock-anchor`
- **Scope:** Add `--verbose` flag to `src/mock/cli.ts` printing timestamped HTTP method, path, status code, and latency in ms (redacting `Authorization` Bearer tokens).
- **Acceptance Criteria:**
  - Never prints raw JWT strings or secret values to stdout.

---

## Track 10: React Hooks, Browser Storage & Wallet Adapters

### 64. `[feat]: Add framework-agnostic AnchorSession state machine for frontend UIs`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sdk`
- **Scope:** Implement an observable `AnchorSession` controller managing UI states (`idle` → `discovering` → `authenticating` → `quoting` → `interactive` → `polling` → `settled` | `error`) with `.subscribe()` compatible with React `useSyncExternalStore`, Vue, and Svelte.
- **Acceptance Criteria:**
  - Zero framework dependencies in core; deterministic state transition unit tests.

### 65. `[feat]: Add Freighter / Stellar Wallets Kit signer adapter helper`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sdk`
- **Scope:** Provide a lightweight typed adapter (`createWalletKitSigner(walletKit, address)`) adapting standard Stellar browser wallet `signTransaction(xdr, { networkPassphrase })` interfaces into `stellar-sep-kit`'s `ChallengeSigner`.
- **Acceptance Criteria:**
  - Uses structural TypeScript typing (zero runtime dependency on Freighter/WalletKit packages).
  - Unit tests verify signing delegation and user-rejection error normalization.

### 66. `[feat]: Add headless SEP-24 browser popup coordinator (openInteractivePopup)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sdk`
- **Scope:** Implement a browser helper that opens a centered popup window for a SEP-24 interactive URL, detects popup blockers cleanly, listens for window close or `postMessage`, and triggers transaction polling automatically.
- **Acceptance Criteria:**
  - SSR-safe (throws structured error if called outside browser environment).
  - Unit tested with mocked window handle.

### 67. `[feat]: Add React hooks entry point (@stellar-dove-labs/stellar-sep-kit/react)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `sdk`
- **Scope:** Add optional subpath export providing `useAnchor(domain)`, `useSep10Auth`, `useSep38Quote`, and `useSep24Transfer` hooks built on top of `AnchorSession` with `react` as an optional peer dependency.
- **Acceptance Criteria:**
  - Properly cleans up `AbortController` polling on component unmount.
  - Keeps core package 100% React-free.

### 68. `[feat]: Add SEP-24 deposit/withdrawal flow orchestrator helper (runDepositFlow)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sdk`
- **Scope:** Create a high-level orchestrator chaining SEP-1 discovery → SEP-10 auth → optional SEP-38 firm quote → SEP-24 interactive initiation → polling with lifecycle callbacks (`onQuote`, `onInteractiveUrl`, `onStatus`).
- **Acceptance Criteria:**
  - Full E2E test runs `runDepositFlow` end-to-end against `MockAnchorServer`.

### 69. `[feat]: Add browser-friendly decimal & currency amount formatting helpers`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sdk`
- **Scope:** Add pure helpers (`formatAssetAmount`, `validateAmountBounds`) checking SEP-24 `min_amount`/`max_amount` and respecting SEP-1 `display_decimals`.
- **Acceptance Criteria:**
  - Rejects NaN, negative, or out-of-bounds strings before calling Anchor endpoints.

### 70. `[feat]: Add multi-language (lang) preference propagation across all SEP clients`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `sdk`
- **Scope:** Allow passing `defaultLang` (e.g., `"en"`, `"es"`, `"fr"`) in `ClientTransportOptions` / `StellarAnchorClient` so SEP-24 `/info`, `/transactions`, and interactive URLs inherit the user's locale automatically.
- **Acceptance Criteria:**
  - Per-request `lang` overrides `defaultLang`; covered by unit tests.

---

## Track 11: Reliability, Middleware, Observability & Security Hardening

### 71. `[feat]: Add HTTP retry middleware with exponential backoff and Retry-After support`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `performance`
- **Scope:** Add optional retry configuration (`maxRetries`, `baseDelayMs`) to `src/http.ts` retrying transient network errors and HTTP `429`/`502`/`503`/`504` while honoring `Retry-After` headers.
- **Acceptance Criteria:**
  - Never retries non-idempotent `POST` requests unless explicitly opted in.
  - Covered by mocked `fetch` unit tests.

### 72. `[feat]: Add request/response interceptor hooks for custom telemetry and headers`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `sdk`
- **Scope:** Support `onRequest` / `onResponse` / `onError` lifecycle hooks in `ClientTransportOptions` so apps can inject trace IDs (`X-Request-Id`), collect latency metrics, or redact logs centrally.
- **Acceptance Criteria:**
  - Default redactor strips `Authorization` headers before passing metadata to hooks.
  - Covered by unit tests.

### 73. `[security]: Add SSRF host-guard option blocking private IP ranges in server-side SEP-1 fetches`
- **Complexity:** High (200 pts)
- **Labels:** `security`, `enhancement`, `sep-1`
- **Scope:** When `stellar-sep-kit` runs inside a backend API accepting user-supplied Anchor domains, add a `blockPrivateHosts: true` guard rejecting `localhost`, `127.0.0.0/8`, `10.0.0.0/8`, `169.254.169.254`, `192.168.0.0/16`, and `::1` unless `allowHttp: true`.
- **Acceptance Criteria:**
  - Prevents server-side SSRF against cloud metadata services; covered by comprehensive security tests.

### 74. `[security]: Validate SEP-24 interactive URL origin policy against Anchor home domain`
- **Complexity:** Medium (150 pts)
- **Labels:** `security`, `sep-24`
- **Scope:** Add an optional `strictOriginCheck` in `Sep24Client` warning or rejecting suspicious redirect/interactive URLs pointing to `javascript:`, `data:`, or unexpected third-party domains.
- **Acceptance Criteria:**
  - Always blocks `javascript:` / `data:` schemes; unit tests verify malicious URL rejection.

### 75. `[test]: Add HTTP timeout and AbortSignal cancellation test suite`
- **Complexity:** Trivial (100 pts)
- **Labels:** `testing`, `good first issue`
- **Scope:** Add dedicated tests in `tests/` verifying `timeoutMs` aborts slow mock endpoints and `pollTransaction` stops immediately when `AbortController.abort()` fires.
- **Acceptance Criteria:**
  - Cleanly clears all timers so Node exits immediately with zero hanging handles.

### 76. `[test]: Add comprehensive SEP-24 client unit test suite covering all error codes`
- **Complexity:** Trivial (100 pts)
- **Labels:** `testing`, `good first issue`, `sep-24`
- **Scope:** Create `tests/sep24-interactive.test.ts` testing `initiateWithdrawal`, `getTransaction` via `stellar_transaction_id` and `external_transaction_id`, empty-query validation, missing `transaction` key errors, and `POLL_TIMEOUT`.
- **Acceptance Criteria:**
  - Achieves >= 90% branch coverage on `src/sep24/interactive.ts`.

### 77. `[tooling]: Add Node.js built-in test coverage check and ESLint/Prettier CI gate`
- **Complexity:** Medium (150 pts)
- **Labels:** `tooling`, `devops`
- **Scope:** Add `npm run test:coverage` (`node --test --experimental-test-coverage`) and strict TypeScript linting wired into `.github/workflows/ci.yml`.
- **Acceptance Criteria:**
  - Passes cleanly on Node 20 and Node 22 in GitHub Actions.

---

## Track 12: CLI Tooling, Documentation, Schemas & Ecosystem Examples

### 78. `[feat]: Add Anchor inspector CLI command (stellar-sep inspect <domain>)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `cli`
- **Scope:** Add a CLI binary (`stellar-sep inspect <domain>`) that fetches `/.well-known/stellar.toml`, runs `validateStellarToml`, probes `/sep24/info` and `/sep38/info`, and prints a colorized capability summary table of any live Stellar Anchor!
- **Acceptance Criteria:**
  - Supports `--json`, `--allow-http`, and clean exit codes on invalid TOMLs.
  - Tested against `MockAnchorServer`.

### 79. `[docs]: Add complete SEP-1 -> SEP-10 -> SEP-38 -> SEP-24 Integration Tutorial`
- **Complexity:** Trivial (100 pts)
- **Labels:** `documentation`, `good first issue`
- **Scope:** Create `docs/TUTORIAL_ONRAMP.md` walking developers step-by-step from zero to a working USDC fiat on-ramp using `stellar-sep-kit` and `stellar-mock-anchor`.
- **Acceptance Criteria:**
  - All TypeScript code snippets compile cleanly against current `src/` exports.

### 80. `[docs]: Add Anchor Error Reference & Troubleshooting Guide (docs/ERRORS.md)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `documentation`, `good first issue`
- **Scope:** Document every `SepKitErrorCode`, common real-world Stellar Anchor HTTP 400/403 failure modes, CORS gotchas, and recovery patterns in `docs/ERRORS.md`.
- **Acceptance Criteria:**
  - Matches `SepKitErrorCode` union in `src/types.ts` verbatim.

### 81. `[docs]: Add runnable Node.js example scripts under examples/`
- **Complexity:** Trivial (100 pts)
- **Labels:** `documentation`, `good first issue`
- **Scope:** Add 3 runnable scripts under `examples/`: `01-inspect-toml.ts`, `02-mock-anchor-e2e.ts`, and `03-sep38-quote-compare.ts` with an `examples/README.md`.
- **Acceptance Criteria:**
  - Every example runs cleanly against `MockAnchorServer` or Stellar Testnet without external secrets.

### 82. `[docs]: Add SEP Compliance Matrix comparing supported fields across SEP-1/6/7/10/12/24/31/38/45`
- **Complexity:** Trivial (100 pts)
- **Labels:** `documentation`, `good first issue`
- **Scope:** Create `docs/SEP_MATRIX.md` providing an honest, up-to-date feature matrix of implemented vs. planned endpoints across Stellar Ecosystem Proposals, linked from `README.md`.
- **Acceptance Criteria:**
  - Accurately reflects current codebase capabilities with links to official `stellar/stellar-protocol` specs.

### 83. `[tooling]: Add automated GitHub Release and npm pack verification workflow`
- **Complexity:** Medium (150 pts)
- **Labels:** `tooling`, `devops`
- **Scope:** Add `.github/workflows/release.yml` triggered on `v*.*.*` tags verifying `typecheck`, `build`, `test`, `npm pack --dry-run` tarball contents, and publishing a GitHub Release.
- **Acceptance Criteria:**
  - Validates tag matches `package.json` version before creating release.

### 84. `[docs]: Add complete JSDoc documentation across all exported SDK types and methods`
- **Complexity:** Trivial (100 pts)
- **Labels:** `documentation`, `good first issue`
- **Scope:** Add thorough JSDoc comments (`@param`, `@returns`, `@throws`, `@example`) across `src/client.ts`, `src/sep1/toml.ts`, `src/sep10/auth.ts`, `src/sep24/interactive.ts`, `src/sep38/quotes.ts`, and `src/mock/anchor-server.ts`.
- **Acceptance Criteria:**
  - Builds cleanly with `npm run build` generating rich `.d.ts` hover docs.
