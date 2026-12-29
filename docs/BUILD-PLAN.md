# Corridor build status

As of 11 December 2026. This file says what Corridor is, where the code lives, what runs today and what is still missing. It is written so that an engineer or an agent who has never seen this repository can read this one file and know where things stand.

Read in this order if you are new: this file → [`README.md`](../README.md) → [`docs/ARCHITECTURE.md`](ARCHITECTURE.md).

---

## 1. What Corridor is, in one page

Corridor is the **payment ledger and router** that licensed payment companies run **in their own environment, on their own keys**, for cross-border stablecoin payouts. It does not hold funds, provide liquidity or carry licences — anchors and licensed operators do that. Corridor runs payouts across them exactly once and keeps one set of books that matches the chain.

**Stellar is the settlement hub.** Two properties of Stellar decide the shape of everything:

1. **`MEMO_HASH` is exactly 32 bytes**, which is exactly a Corridor Reference. The reference travels whole, inside the signed transaction, so reconciliation is a join rather than an inference.
2. **Anchors settle on Stellar itself.** The fiat spoke touches the hub directly, so the common payout path is `ledger.reserve → partner.payout` with no bridge in it.

Every flow is one of two shapes:

- **Collection** — local currency comes in through an anchor and is credited to the customer's USDC balance on the hub.
- **Payout** — the customer's balance on Stellar goes out to a spoke, where an anchor pays local currency.

A cross-border payment is a collection followed by a payout, with the customer's hub balance sitting between them. Because every anchor speaks the same SEPs, adding a region is a home domain and an asset rather than an integration: **N integrations instead of N×N corridors**.

Adoption is two-stage: **read-only** first (watch the Stellar accounts a company already runs, match its own payout records, no keys, nothing moves), then **routing** (payouts on the company's own signer).

Corridor order: **KES → XOF → TZS → NGN** (through a licensed partner until a naira anchor exists) → Ghana, South Africa.

---

## 2. Repo map

```text
packages/
  core/            Venues, 32 fiat currencies, assets at 7 dp, Money, the Corridor Reference codec, Observation
  chain-stellar/   The hub: Horizon client, asset registry by issuer, payments with MEMO_HASH, observer, trustlines
  routing/         Route graph and planner; the hub is enforced here
  saga/            Durable saga engine: leases, fencing tokens, reverse-order compensation
  ledger/          Double-entry ledger with invariants (PGlite locally / Postgres in production)
  partners/        RampPartner interface, SepAnchor (SEP-1/10/12/38/31), Paj adapter, MockPartner
  legs/            The leg implementations the saga executes
  recon/           Reconciliation, read-only matching, vault accounting
  signer/          Signer interfaces: local, AWS KMS (secp256k1), Turnkey (both curves)
  webhooks/        Partner event store, webhook verification, a webhook server
  ramp/            The hosted API, its OpenAPI spec and the MCP server
  ramp-sdk/        The client for the hosted API
  bridge-cctp/     USDC in over Circle's CCTP, both directions
  swap-intents/    NEAR Intents 1Click client, for the Tron lane
  chain-solana/    The one spoke off the hub (naira), until a Stellar naira anchor exists
  chain-evm/       Base, for USDC inflows
apps/
  site/            The public landing page (React + three.js)
  docs-site/       The documentation site (53 Astro Starlight pages, live at docs.corridorfinance.tech)
  console/         The Stellar treasury console: six read-only panels over the ledger and sagas
scripts/           stellar-wallets · stellar-smoke · stellar-payout · watch-report · ramp-serve · console-serve
examples/          Recorded runs, a local Anchor Platform, sample read-only configs
docs/              ARCHITECTURE.md (authoritative) · this file
```

**Commands**

```bash
pnpm install
pnpm test                 # 298 tests, 31 files, no network
pnpm typecheck            # tsc -b
pnpm docs:check           # every sidebar slug, link and image in the docs site
pnpm stellar:wallets      # create and fund two testnet vaults (Friendbot)
pnpm stellar:smoke        # a real payment, reference read back off Horizon
pnpm stellar:payout       # the whole saga: route, reserve, fund the anchor, book it
pnpm ramp:serve           # the hosted API
pnpm console:serve        # the treasury console
CORRIDOR_WATCH=G…,G… pnpm watch:report
```

---

## 3. What is built

"Run" means a script exercised it against Stellar testnet; "tested" means unit tests only.

### Run on Stellar testnet

| Capability | Where | Evidence |
|---|---|---|
| Payment carrying the reference in `MEMO_HASH`, read back off Horizon and decoded | `chain-stellar` · `scripts/stellar-smoke.ts` | [`175ad420…`](https://stellar.expert/explorer/testnet/tx/175ad4206f85b279831178a5ad896da123105005f265fb5c798ae3d09254781c), 17 Oct 2026 |
| A whole payout through the saga: route planned, balance reserved, order opened, funded exactly once with a real payment, booked double-entry, invariants clean | `routing` + `saga` + `legs` + `ledger` · `scripts/stellar-payout.ts` | [`88074bfa…`](https://stellar.expert/explorer/testnet/tx/88074bfac3cead1adeb75209cd9aa685bfda44589397b6990dbc92deccbdc10e), 17 Oct 2026 |
| Funding an anchor order with the anchor's own assigned memo, which a real SEP-31 payout requires | `legs` · `stellarAnchorFunder` | [`ac025984…`](https://stellar.expert/explorer/testnet/tx/ac025984a302d98edbb771bcf7f39f21fa83134938e10510e76d71ccba33bf89), `memo_type: text` |
| The SEP path end to end against Stellar's own Anchor Platform, over the network rather than an in-process stub | `partners` · `examples/anchor/up.sh` | Reproducible with Docker |
| Account creation and funding, balance reporting | `scripts/stellar-wallets.ts` | Friendbot |
| Horizon observation of watched accounts, reconciled against the ledger | `recon` · `scripts/watch-report.ts` | Runs; see the caveat in §4 |

### Built and unit-tested

298 tests across 31 files, with one file and one test skipped. CI runs typecheck, the suite on both PGlite and Postgres, the docs check and the OpenAPI check on every pull request.

| Capability | Package |
|---|---|
| Corridor Reference codec — encode, decode, checksum, version rejection, currency pairs | `core` |
| Stellar venue — reference on a real transaction shape, issuer identity, held-key signer, Horizon `join=transactions` quirks | `chain-stellar` |
| Route planner — hub enforcement, every route shape, the shielded refusal, the off-Stellar list | `routing` |
| Double-entry ledger — balance per asset, no-overdraft, exactly-once external refs, append-only triggers, global invariants | `ledger` |
| Saga engine — compensation order, `manual_review`, lease fencing under a deterministic sequence | `saga` |
| Legs — payout funding, anchor rounding, slow fills, crash recovery, collect and credit, FX and path payment | `legs` |
| SEP anchor adapter — discovery, the challenge check before signing, quote, order, status mapping | `partners` |
| Partner adapters and registry | `partners` |
| The hosted API and its SDK — keys, rate limits, rotation, webhook dead letters, the OpenAPI spec | `ramp`, `ramp-sdk` |
| CCTP in both directions, including the Soroban and Solana burns | `bridge-cctp` |
| The Tron lane — swap through 1Click, burn from the user's own key, carry to the hub | `swap-intents`, `legs` |
| Signers — local, AWS KMS DER/low-s/recovery, Turnkey | `signer` |
| Webhooks — HMAC, replay window, exactly-once order status | `webhooks` |
| Read-only matching — reference and heuristic, short, missing, unexpected, CSV | `recon` |
| Vault accounting — fees, funding, the on-chain-vs-ledger check | `recon` |
| Treasury console — six read-only panels over the ledger and sagas | `console` |
| Solana and Base registries and watchers | `chain-solana`, `chain-evm` |

### Documentation and surfaces

| | State |
|---|---|
| `README.md`, `docs/ARCHITECTURE.md` | Authoritative, rewritten for Stellar |
| `apps/docs-site` — 53 pages, 15 ADRs, 8 diagram pairs | Live at docs.corridorfinance.tech |
| `apps/site` — landing page | Rewritten for Stellar |
| `apps/console` | The Stellar treasury console. The Tempo replay is kept beside it at `public/prototype.html`, labelled. |

---

## 4. What is left

Everything below is a real gap, and each is stated in the README, the architecture doc and the docs site rather than hidden.

| Gap | Why it is open | What it would take |
|---|---|---|
| **No signed anchor.** No real local currency has moved on Stellar. | A third party. The SEP path itself is no longer the gap — it has run end to end against Stellar's own Anchor Platform. What is missing is a licensed counterparty. | Weeks, and they are not ours |
| **No mainnet payout.** The reference itself ran on Stellar mainnet on 29 Dec 2026 (ledger 66246348); no payout, anchor or local currency has. | Needs an anchor to mean anything beyond the reference. | — |
| **SEP-6 collections are unimplemented.** `openCollection` checks the anchor publishes a `TRANSFER_SERVER` and then raises. | Deliberate: no signed anchor has exercised the flow, and guessing it would be worse than refusing. | 2–3 days once an anchor exists |
| **The read-only reconciler has no entry point.** `reconcileReadOnly`, `exceptions` and `readOnlyCsv` are written and tested, but no command runs them; `watch:report` reconciles against the ledger, never against a company's own payout records. | Nothing. ADR 0011 calls read-only the first product, so this is the widest gap between what is promised and what can be run. | 1–2 days |
| **MGUSD, PYUSD and USDT issuers are unset** in `STELLAR_ISSUERS`. Asking for one raises an error naming the missing issuer. | Each must be verified against that issuer's own published `stellar.toml` first. | 1–2 hours |
| **The Tron lane has moved no real money.** Built as two hops, with the user's own key owning the USDC in between. | No run has been made with real funds. | — |
| **Both testnet runs move XLM**, not USDC. | No USDC trustline has been opened for the smoke and payout vaults. | Hours |
| **The confidential lane.** `SHIELDED_VENUES` is empty and `privacy: "shielded"` is refused with that reason. | Deliberate — deferred to Stellar confidential tokens (ADR 0005). | Out of scope |

---

## 5. Anchor targets

The anchors that would close the first gap, in corridor order: **Minisend** (KES), **lomi.** (XOF), **ClickPesa** (TZS). Then naira through a licensed partner (Paj or Azza, cross-chain until a Stellar naira anchor exists).

The ask that converts is small: **testnet SEP-31 credentials and a sandbox `stellar.toml`** — not a contract and not a mainnet integration. The docs site's ten-minute review and evidence pages were written for exactly that reader.

---

## 6. Conventions

**Commits.** Short, imperative, describing the change in the project's own voice ("Add the SEP anchor adapter", "Run payouts on Stellar testnet from scripts"). Udoka's authorship only — **no `Co-Authored-By` and no "Generated with" lines**. Commit every meaningful step rather than batching.

**Honesty.** Never claim what is not built. This is the repository's single most valuable property with a technical reader: every gap in §4 is stated in the README, the architecture doc and the docs site. If you build something, move it between §3 and §4 in the same PR. If you cannot finish something, say so in the PR rather than softening the claim. The phrase to reach for is "declared and not built", not "coming soon".

**ADR numbers are load-bearing.** Six are cited from source: 0002 (`partners/src/sep.ts`), 0003 (`core/reference.ts`, `chain-stellar/observer.ts`, `chain-stellar/index.ts`), 0005 (`core/model.ts`, `routing/index.ts`), 0008 (`core/model.ts`, `chain-stellar/observer.ts`), 0011 (`scripts/watch-report.ts`), 0012 (`chain-stellar/assets.ts`). Do not renumber or move those slugs. New decisions get 0016 onward.

**Precision.** Amounts are integer minor units at 7 decimal places — Stellar's own precision. No floats in monetary code. Conversions to a 6 dp spoke go through `rescale`, which throws rather than rounding. Never add a tolerance to a balance comparison.

**Secrets.** `.env.local` and `.keys/` are gitignored and stay that way. Nothing committed, printed or sent.

**Assumptions.** Every pricing, revenue or volume figure is a proposal, and must be labelled as one wherever it appears.
