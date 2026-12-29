import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  isValidStellarAccount,
  isValidStellarContractId,
  isValidStellarMuxedAccount,
  isValidStellarPublicKey,
  parseStellarToml,
  Sep10Client,
  validateStellarToml,
} from "../src/index.js";

// Known valid Mainnet, Testnet, and official SEP-23 StrKey test vectors
const VALID_G_KEYS = [
  "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN", // Mainnet Circle USDC issuer
  "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5", // Testnet USDC issuer
  "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ", // SEP-23 test vector
  "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO", // MockAnchor default signing key
];

const VALID_M_KEYS = [
  "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAACJUQ", // SEP-23 muxed (id=0)
  "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVAAAAAAAAAAAAAJLK", // SEP-23 muxed (id=2^63)
];

const VALID_C_KEYS = [
  "CDAHKYZJN6N62JRA44V3ARI3CUL4236QM2HRHISOFS5QBLRWMHW3WYST", // Testnet Soroban contract
  "CATBD6YESL3R2RS2M35B7O5MHN2BNARR3WU2XNXXJNE2FMVRC25F6ZPZ", // Testnet Soroban contract
  "CA3D5KRYM6CB7OWQ6TWYRR3Z4T7GNZLKERYNZGGA5SOAOPIFY6YQGAXE", // SEP-23 contract vector
];

function flipChar(str: string, index: number): string {
  const ch = str[index]!;
  const replacement = ch === "A" ? "B" : "A";
  return str.slice(0, index) + replacement + str.slice(index + 1);
}

describe("Stellar StrKey CRC16-XModem validation", () => {
  it("accepts valid Ed25519 G..., muxed M..., and Soroban C... test vectors", () => {
    for (const key of VALID_G_KEYS) {
      assert.equal(isValidStellarPublicKey(key), true, `Expected valid G-key: ${key}`);
      assert.equal(isValidStellarAccount(key), true, `Expected valid account: ${key}`);
      assert.equal(isValidStellarMuxedAccount(key), false);
      assert.equal(isValidStellarContractId(key), false);
    }

    for (const key of VALID_M_KEYS) {
      assert.equal(isValidStellarMuxedAccount(key), true, `Expected valid M-key: ${key}`);
      assert.equal(isValidStellarAccount(key), true, `Expected valid account: ${key}`);
      assert.equal(isValidStellarPublicKey(key), false);
      assert.equal(isValidStellarContractId(key), false);
    }

    for (const key of VALID_C_KEYS) {
      assert.equal(isValidStellarContractId(key), true, `Expected valid C-key: ${key}`);
      assert.equal(isValidStellarAccount(key), true, `Expected valid account: ${key}`);
      assert.equal(isValidStellarPublicKey(key), false);
      assert.equal(isValidStellarMuxedAccount(key), false);
    }
  });

  it("rejects regex-valid G..., M..., and C... keys with flipped characters or bad checksums", () => {
    const validG = VALID_G_KEYS[0]!;
    for (const idx of [1, 10, 28, 54, 55]) {
      const corrupted = flipChar(validG, idx);
      assert.equal(isValidStellarPublicKey(corrupted), false, `Must reject G-key flipped at ${idx}`);
      assert.equal(isValidStellarAccount(corrupted), false, `Must reject account flipped at ${idx}`);
    }

    const validM = VALID_M_KEYS[0]!;
    for (const idx of [1, 20, 50, 67, 68]) {
      const corrupted = flipChar(validM, idx);
      assert.equal(isValidStellarMuxedAccount(corrupted), false, `Must reject M-key flipped at ${idx}`);
      assert.equal(isValidStellarAccount(corrupted), false);
    }

    const validC = VALID_C_KEYS[0]!;
    for (const idx of [1, 15, 40, 54, 55]) {
      const corrupted = flipChar(validC, idx);
      assert.equal(isValidStellarContractId(corrupted), false, `Must reject C-key flipped at ${idx}`);
      assert.equal(isValidStellarAccount(corrupted), false);
    }

    // 56-character all-A regex-matching strings have invalid CRC16 checksums
    const fakeG = "G" + "A".repeat(55);
    const fakeC = "C" + "A".repeat(55);
    const fakeM = "M" + "A".repeat(68);
    assert.equal(isValidStellarPublicKey(fakeG), false);
    assert.equal(isValidStellarAccount(fakeG), false);
    assert.equal(isValidStellarContractId(fakeC), false);
    assert.equal(isValidStellarAccount(fakeC), false);
    assert.equal(isValidStellarMuxedAccount(fakeM), false);
    assert.equal(isValidStellarAccount(fakeM), false);
  });

  it("rejects non-canonical trailing unused bits on 69-char SEP-23 muxed accounts", () => {
    // VALID_M_KEYS[0] ends in 'Q' (Base32 index 16 = 0b10000); changing to 'R' (17 = 0b10001)
    // leaves the 43 decoded bytes and CRC16 identical while setting the unused trailing bit to 1.
    const validM = VALID_M_KEYS[0]!;
    assert.equal(validM.endsWith("Q"), true);
    const nonCanonicalM = validM.slice(0, -1) + "R";
    assert.equal(isValidStellarMuxedAccount(nonCanonicalM), false);
    assert.equal(isValidStellarAccount(nonCanonicalM), false);
  });

  it("rejects wrong version bytes, secret seeds, lowercase, padding, whitespace, and bad lengths", () => {
    const validG = VALID_G_KEYS[0]!;
    // Valid CRC16 Stellar Ed25519 secret seed (version byte 0x90) must be rejected
    const validSecretSeed = "SAAACAQDAQCQMBYIBEFAWDANBYHRAEISCMKBKFQXDAMRUGY4DUPB6NKI";
    // Starts with 'G' and has a valid CRC16 checksum, but version byte is 0x31 instead of 0x30
    const badVersionGWithValidCrc = "GEAACAQDAQCQMBYIBEFAWDANBYHRAEISCMKBKFQXDAMRUGY4DUPB6652";

    const invalidInputs = [
      "",
      "   ",
      validG.toLowerCase(),
      ` ${validG}`,
      `${validG} `,
      validG.slice(0, -1),
      `${validG}A`,
      `${validG}==`,
      validSecretSeed,
      badVersionGWithValidCrc,
      "G" + "0".repeat(55), // '0' and '1' are not in RFC 4648 Base32
      "G" + "8".repeat(55), // '8' and '9' are not in RFC 4648 Base32
      "G" + "É".repeat(55), // non-ASCII
    ];

    for (const sample of invalidInputs) {
      assert.equal(isValidStellarPublicKey(sample), false, `Must reject public key: ${JSON.stringify(sample)}`);
      assert.equal(isValidStellarAccount(sample), false, `Must reject account: ${JSON.stringify(sample)}`);
    }
  });

  it("enforces checksum validation in SEP-1 stellar.toml validation and SEP-10 fetchChallenge", async () => {
    const corruptedG = flipChar(VALID_G_KEYS[0]!, 55);
    const toml = parseStellarToml(`
      NETWORK_PASSPHRASE = "Test SDF Network ; September 2015"
      SIGNING_KEY = "${corruptedG}"
      [[CURRENCIES]]
      code = "USDC"
      issuer = "${corruptedG}"
    `);

    const validation = validateStellarToml(toml);
    assert.equal(validation.valid, false);
    assert.equal(validation.errors.length, 2);

    const sep10 = new Sep10Client("https://anchor.example.com/auth");
    await assert.rejects(
      () => sep10.fetchChallenge({ account: corruptedG }),
      /Invalid Stellar account/
    );
  });
});
