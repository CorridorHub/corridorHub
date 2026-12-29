# Stellar Hacks: Full Orbit — Corridor Hub and Corridor Ramp

**Never lose a cross-border payout.** Corridor is a payment ledger and router that licensed
payment companies run on their own keys. It moves stablecoin payouts across the anchors and
payout partners a company already uses, exactly once, and keeps one set of books that matches
the chain.

This repository is the **Stellar-native** half: **Corridor Hub**, which reaches anchors over
SEP-10/12/31/38, and **Corridor Ramp**, a hosted multi-tenant payout API and TypeScript SDK on
the same core.

The Corridor Reference is proven on Stellar mainnet — one real pubnet transaction,
`memo_type: hash`, 32 bytes, verifiable against Horizon by anyone
([ledger 66246348](https://stellar.expert/explorer/public/tx/d397555f34e994af79375502714a18b16b389ab4b45a227fd55c4df58ce9fd10)).
The payout engine runs end to end on testnet, because no anchor is signed yet.

**Submission:** [dorahacks.io/build/57401](https://dorahacks.io/build/57401) · [public testnet sandbox](https://sandbox.corridorfinance.tech/v1/health) · [docs](https://docs.corridorfinance.tech)

---

## Read this part first: what is new, and what is not

Corridor is not a hackathon project. The engine predates Full Orbit, and the judging rules say
only work done during the hackathon is scored. So here is the honest split, and nothing in this
submission asks you to score the rest.

**Built during the hackathon window (29 December 2026):**

| Change | Commit |
|---|---|
| A sandbox anchor confirmation, so anyone can run a payout to `completed` on testnet without a signed anchor, with three tests covering the gate that keeps it off any deployment with a real anchor | `253a763` |
| PGlite loaded only when it is used, so a deployment on a real Postgres no longer carries an embedded WASM Postgres in memory | `8a22222` |
| Three stale "not built" rows corrected in the docs — `stellar.pathPayment`, `cctp.transfer` and the treasury console are all built, and two pages disagreed with each other | `83275c9` |
| A public testnet sandbox anyone can run a payout against, and `pnpm sandbox:payout`, the one command that does it from your own machine with a key you generate | `d716c00`, `4f0fa7a` |
| The first Corridor Reference on **Stellar mainnet**, read back off Horizon and decoded whole, with the docs narrowed to say only the reference ran there — not a payout | `358a94f` |

**Everything else predates it** — the saga engine, the 32-byte reference, the double-entry
ledger, the SEP anchor adapter, the route planner, Ramp, the SDK and 301 tests. `git log` is the
record, and the whole history is public. Judge the three changes above; the rest is the system
they plug into, and it is here so the new work means something.

The single honest sentence for the scorecard: **the engine was already here; what we built in the
window is the part that lets you verify it without us.**

## Verify it yourself

Nothing below needs an account, a key from us, or money.

### The fastest path: run a payout against the public sandbox

```bash
git clone https://github.com/CorridorHub/corridorHub && cd corridorHub
pnpm install
pnpm sandbox:payout
```

That points at a Corridor Ramp sandbox we host on Stellar testnet. It signs up an app, funds a
fresh account from Friendbot, pays out to a bank account, stands in for the anchor confirming the
funding, and waits for the order to complete. **The signing key is generated on your machine and
never leaves it.** A run looks like this:

```
sandbox https://sandbox.corridorfinance.tech — Stellar testnet, settling in XLM

1. app app_01a2c00626917f2c95d57a634f3d6c9a on the sandbox plan
2. GAUWKXK4FWP7DTZPW3KM36MA4PU26FTXT57YQUSBUFZ4DCFVAMSSDQSI funded by Friendbot
3. payout wd_01a2c006502c7f5cb27b52a60e3a0b2d: submitted, 64450 KES minor units
   reference 0x020101290001a2c006502c7f5cb27b52a60e3a0b2d375f6efe858306748725de
   funding tx, signed by you and fee-bumped by Ramp
   7ce897c44648f2bd251082e17c38726219d23c098bf9cc9b1a965841ef59fb00
4. waiting for the chain, then confirming as a signed anchor would…
5. payout completed
```

The sandbox settles in **XLM**, so Friendbot is all you need. A deployment settles in USDC, which
is the same code path and one environment variable. The anchor is a mock, which is exactly why
step 4 exists — see [what is mocked](#what-is-mocked-and-what-is-not-done).

If our sandbox is down, do not take our word for any of it — run the same thing against your own,
which the script tells you how to do:

```bash
RAMP_ASSET=XLM pnpm ramp:serve               # in one terminal
pnpm sandbox:payout http://localhost:8787    # in another
```

### Or run the whole thing yourself

```bash
git clone https://github.com/CorridorHub/corridorHub && cd corridorHub
pnpm install
pnpm ramp:demo
```

That signs up an app, onboards an end user with sponsored reserves, funds them on the testnet
DEX, pays out to a bank account, and prints a Stellar testnet transaction hash at every step.
It needs no configuration: the sponsor key is generated on first run and funded from Friendbot.

For the reference itself, end to end on chain:

```bash
pnpm stellar:wallets && pnpm stellar:smoke
```

That writes a 32-byte Corridor Reference into a real `MEMO_HASH`, reads the payment back off the
network, and decodes the reference out of it.

To see the full saga rather than the Ramp API, `pnpm stellar:payout`. To run against a SEP server
Corridor does not control, `./examples/anchor/up.sh` brings up Stellar's own Anchor Platform as a
receiving SEP-31 anchor and the same payout runs against it.

```bash
pnpm test     # 301 tests
```

## A run from today

Stellar **testnet**, 29 December 2026:

```
1. app app_01a2bfbfe6957863bd5b2e119c1ab27e on the sandbox plan
2. user GAWSBHQ4ZNQKTIDWH77KN66TWRFE6JEOCIUYPRMYG2RKHES2YSOLYDCC onboarded, reserves sponsored
   43c3af5f6239a0f05309e93850c178de92ea68c22da695945f539885872d9567
   user now holds 10 USDC, bought on the testnet DEX through the sponsored trustline
   8e61bd67d81a6616c7405da67bda462242c584141aac4355f35f7ac533ab7e53
3. payout wd_01a2bfc0083c7e5bbe328a09c694babf: 64450 KES minor units
   reference 0x020101290001a2bfc0083c7e5bbe328a09c694babf698ba6251a1873de0bb268
   funding tx, user-signed and fee-sponsored
   c86e3b329a96c6ab9f30565677eed7e76d79552a37cfa62bc4234c9cd2700d95
4. payout completed
```

Each hash resolves at `https://stellar.expert/explorer/testnet/tx/<hash>`.

## What is mocked, and what is not done

The judging rules ask us to say so, and this is the part that matters most.

- **No anchor is signed.** No real local currency has ever moved on Stellar through Corridor.
  The anchor in the sandbox is a mock, and the new sandbox confirmation route exists precisely
  because there is no anchor to confirm funding for real. This is the gap, not a detail.
- **Only the reference has run on Stellar mainnet.** On 29 December 2026 a Corridor Reference
  made one real pubnet transaction and decoded back out of it intact
  ([ledger 66246348](https://stellar.expert/explorer/public/tx/d397555f34e994af79375502714a18b16b389ab4b45a227fd55c4df58ce9fd10),
  `memo_type: hash`, 32 bytes, fee 0.00001 XLM). That proves the reference on mainnet and nothing
  more: no payout, no anchor and no local currency has run there. Everywhere else in this
  submission, testnet means testnet.
- **Corridor has delivered real money on Tempo, not on Stellar.** On 11 October 2026 it paid
  ₦3,891.48 into a Nigerian bank 74 seconds after 2.90 USDC.e left a vault, on Tempo mainnet.
  That is a different repository (`github.com/Udoka-AM/corridor`) and is not part of this
  submission. Corridor did not move to Stellar; this Stellar-native build was made alongside it.
- **SEP-6 collections are not built.** `openCollection` raises rather than guessing at a flow no
  signed anchor has exercised.
- **MGUSD, PYUSD and USDT issuers are unset on purpose**, each until it is verified against the
  issuer's own `stellar.toml`.
- **The Tron USDT lane is built and not yet run with real money.**
- **No Soroban contract.** Corridor uses classic Stellar — payments, path payments, memos, the
  DEX and the SEPs. There is no Rust in this repository and nothing here pretends otherwise.

## Why this is worth your time

| | |
|---|---|
| **One reference end to end** | A 32-byte Corridor Reference is exactly the size of Stellar's `MEMO_HASH`, so it travels whole and reconciliation is a join on the watched account's own payment stream. No indexer. |
| **Exactly-once payouts** | Every payout is a durable saga. Each external step is recorded before Corridor waits on it, so a retry never pays twice; failures before money leaves unwind in reverse, failures after it stop for a person. |
| **Books that match the chain** | A double-entry ledger books every movement, fee, reserve and rounding difference from the transaction that caused it, at Stellar's own 7 decimal places, so a booked balance can equal an on-chain balance exactly. |
| **Settles from the chain, never the anchor's word** | An anchor reporting `completed` never completes an order. Only a payment Horizon shows, carrying the right memo, does ([ADR 0008](apps/docs-site/src/content/docs/decisions/0008-book-from-the-chain.mdx)). |
| **Never custodial** | Corridor holds no funds, provides no liquidity and carries no licences. Anchors and licensed operators do that, and Corridor runs payouts across them. |

## Where to look in the code

- `packages/core/src/reference.ts` — the 32-byte reference: layout, checksum, decode
- `packages/saga/src/engine.ts` — the saga engine; `packages/legs/` — the legs it runs
- `packages/ledger/src/ledger.ts` — double-entry books at 7 decimal places
- `packages/ramp/src/server.ts` — the hosted payout API, and the new sandbox route
- `packages/partners/src/sep.ts` — the SEP-10/12/31/38 anchor adapter
- `apps/docs-site/` — the docs site, including every architecture decision record

Built by Udoka A.M. with David Pere, Etinosa and Onyela.
