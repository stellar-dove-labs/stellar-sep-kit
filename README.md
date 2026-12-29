# Stellar SEP Kit

[![CI](https://github.com/stellar-dove-labs/stellar-sep-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/stellar-dove-labs/stellar-sep-kit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A lightweight, **zero-runtime-dependency** TypeScript SDK + runnable local **Mock Stellar Anchor Server** for integrating **Stellar Ecosystem Proposals (SEPs)**—built by [Stellar Dove Labs](https://github.com/stellar-dove-labs).

Designed for Stellar wallets, fiat on/off-ramps, Real-World Asset (RWA) apps, and cross-border payment integrators.

---

## Supported SEPs (v0.1 Core)

| Standard | Module | Capabilities |
|---|---|---|
| **SEP-1** | [`src/sep1/toml.ts`](src/sep1/toml.ts) | Pure-TS `stellar.toml` parser, `/.well-known/stellar.toml` domain fetcher, StrKey & HTTPS endpoint validation. |
| **SEP-10** | [`src/sep10/auth.ts`](src/sep10/auth.ts) | Web Authentication challenge fetch, signed challenge submission, 1-call `authenticate()` helper, JWT payload decode & expiry checks. |
| **SEP-24** | [`src/sep24/interactive.ts`](src/sep24/interactive.ts) | Hosted deposit & withdrawal initiation, `/info` asset inspection, transaction queries, and `AbortSignal`-aware terminal status polling. |
| **SEP-38** | [`src/sep38/quotes.ts`](src/sep38/quotes.ts) | Indicative `/info`, `/prices`, `/price`, firm `/quote` creation (with strict `sell_amount` vs `buy_amount` validation), and quote lookup. |
| **Local Mock Anchor** | [`src/mock/anchor-server.ts`](src/mock/anchor-server.ts) | Zero-dependency Node HTTP server implementing SEP-1, SEP-10, SEP-24, and SEP-38 locally for rapid frontend/CI testing. |

---

## Quickstart

```bash
npm install
npm run build
npm test
```

### Auto-Discover & Interact with Any Stellar Anchor
```ts
import { StellarAnchorClient } from "@stellar-dove-labs/stellar-sep-kit";

// 1. Discover endpoints from /.well-known/stellar.toml (SEP-1)
const anchor = await StellarAnchorClient.fromDomain("testanchor.stellar.org");

// 2. Authenticate with your wallet/signer (SEP-10)
const { token } = await anchor.requireSep10().authenticate(
  { account: "G..." },
  async (challengeXdr, networkPassphrase) => signWithWallet(challengeXdr, networkPassphrase)
);

// 3. Lock a firm exchange quote (SEP-38)
const quote = await anchor.requireSep38().createQuote(token, {
  context: "sep24",
  sell_asset: "iso4217:USD",
  buy_asset: "stellar:USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  sell_amount: "100.00",
});

// 4. Launch hosted deposit & poll until settlement (SEP-24)
const interactive = await anchor.requireSep24().initiateDeposit(token, {
  asset_code: "USDC",
  amount: "100.00",
  quote_id: quote.id,
});

const settled = await anchor.requireSep24().pollTransaction(
  token,
  { id: interactive.id },
  { intervalMs: 2_000, timeoutMs: 120_000 }
);
```

### Spin Up a Local Mock Stellar Anchor
```bash
npm run mock-anchor -- --port 8080
# add --verbose for a timestamped request log (method, path, status, latency; Authorization is redacted)
npm run mock-anchor -- --port 8080 --verbose
```
Exposes `/.well-known/stellar.toml`, `/auth`, `/sep24/*`, and `/sep38/*` on `http://127.0.0.1:8080` so your frontend or CI suite can run full SEP workflows completely offline.

---

## Contributing & Drips Wave

We welcome open-source contributors, including participants in the **Stellar Wave Program on Drips Wave** ([drips.network/wave](https://www.drips.network/wave))!

- Read [`CONTRIBUTING.md`](CONTRIBUTING.md), [`SECURITY.md`](SECURITY.md), and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
- Browse open issues labeled by complexity (**Trivial**, **Medium**, **High**) across SEP-1, SEP-6, SEP-7, SEP-10, SEP-12, SEP-24, SEP-31, SEP-38, SEP-45, React hooks, and conformance tooling.

---

## License

Licensed under the [MIT License](LICENSE).
