/**
 * Run a payout against the public Corridor Ramp sandbox, from your machine,
 * with a key you generate here and never send anywhere.
 *
 *   pnpm sandbox:payout
 *   pnpm sandbox:payout http://localhost:8788     # or your own `pnpm ramp:serve`
 *
 * It signs up an app, funds a fresh Stellar testnet account from Friendbot,
 * pays out to a bank account, stands in for the anchor confirming the funding,
 * and waits for the order to complete. Every transaction hash it prints is a
 * real one on Stellar testnet.
 *
 * Nothing here needs a key, an account or money from Corridor. The sandbox
 * settles in XLM so Friendbot is enough; a deployment settles in USDC, which
 * is the same code path and one environment variable.
 */
import { Keypair } from "@stellar/stellar-sdk";
import { explorerTx, fundFromFriendbot, stellarReader } from "@corridor/chain-stellar";
import { decodeRef } from "@corridor/core";
import { keypairSigner } from "@corridor/ramp/testing";
import { Ramp } from "@corridor/ramp-sdk";

const baseUrl = (process.argv[2] ?? process.env.CORRIDOR_SANDBOX_URL ?? "https://sandbox.corridorfinance.tech").replace(/\/$/, "");
const currency = process.env.CORRIDOR_PAYOUT_CURRENCY ?? "KES";
const bank = { bankCode: "01", accountNumber: "0123456789" };

const health = await fetch(`${baseUrl}/v1/health`).then((r) => r.json() as Promise<{ network: string; asset: string }>);
console.log(`sandbox ${baseUrl} — Stellar ${health.network}, settling in ${health.asset}\n`);

const { app, secretKey } = await Ramp.signup({ name: `sandbox payout ${new Date().toISOString().slice(0, 10)}`, baseUrl });
console.log(`1. app ${app.id} on the ${app.plan} plan`);

const user = Keypair.random();
await fundFromFriendbot(stellarReader({ network: "testnet" }), user.publicKey());
console.log(`2. ${user.publicKey()} funded by Friendbot — the secret stays on this machine`);

const ramp = new Ramp({ apiKey: secretKey, baseUrl, signXdr: keypairSigner(user) });
const order = await ramp.withdrawals.send({
  currency,
  amount: 50_000_000n,
  account: user.publicKey(),
  beneficiary: bank,
  idempotencyKey: `sandbox-${Date.now()}`,
});
console.log(`3. payout ${order.id}: ${order.status}, ${order.fiatAmount} ${order.currency} minor units`);
console.log(`   reference ${order.reference}`);
console.log(`              ${JSON.stringify(decodeRef(order.reference))}`);
console.log(`   funding tx, signed by you and fee-bumped by Ramp: ${explorerTx("testnet", order.txHash!)}`);

// The order settles from what Horizon shows, never the anchor's word (ADR
// 0008), so the sandbox waits for the chain before it will play the anchor.
console.log(`4. waiting for the chain, then confirming as a signed anchor would…`);
const confirm = async () =>
  fetch(`${baseUrl}/v1/sandbox/anchor/confirm`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${secretKey}` },
    body: JSON.stringify({ orderId: order.id }),
  });
const deadline = Date.now() + 3 * 60_000;
for (let res = await confirm(); res.status !== 200; res = await confirm()) {
  if (res.status !== 409) throw new Error(`sandbox anchor answered ${res.status}: ${await res.text()}`);
  if (Date.now() > deadline) throw new Error("the chain never showed the funding payment");
  await new Promise((r) => setTimeout(r, 5_000));
}

const done = await ramp.orders.wait(order.id, { intervalMs: 2_000, timeoutMs: 2 * 60_000 });
console.log(`5. payout ${done.status}`);
console.log(`\nusage ${JSON.stringify(await ramp.usage(), null, 2)}`);
