import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { rampServer, type RampServerOptions } from "./server.ts";
import { type RampOrder } from "./store.ts";
import { testRamp } from "./testing.ts";

/**
 * `POST /v1/sandbox/anchor/confirm` stands in for the half a signed anchor
 * would report, so a testnet sandbox can run a payout through to `completed`
 * without one. It is the only route that advances an order with no anchor
 * behind it, so the gate matters more than the body: a deployment pointed at
 * a real anchor must never expose it.
 */
async function sandbox(opts: RampServerOptions = {}) {
  const t = await testRamp();
  const app = await t.ramp.createTenant({ name: "Judge", plan: "sandbox" });
  const server = rampServer(t.ramp, opts);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const confirm = (body: unknown, key = app.secretKey) =>
    fetch(`${base}/v1/sandbox/anchor/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
  return {
    ...t,
    app,
    confirm,
    close: async () => {
      await new Promise<void>((r) => server.close(() => r()));
      await t.close();
    },
  };
}

describe("the sandbox anchor", () => {
  it("refuses where it is not configured, which is every deployment with a real anchor", async () => {
    const s = await sandbox();
    try {
      const res = await s.confirm({ orderId: "wd_1" });
      expect(res.status).toBe(403);
      expect((await res.json()).error.code).toBe("forbidden");
    } finally {
      await s.close();
    }
  });

  it("confirms the order and answers with it, without Corridor's own bookkeeping", async () => {
    const seen: Array<{ tenantId: string; orderId: string }> = [];
    const s = await sandbox({
      sandboxAnchor: async (caller, orderId) => {
        seen.push({ tenantId: caller.tenant.id, orderId });
        return { id: orderId, status: "completed", tenantId: caller.tenant.id, keyId: "key_1", sagaId: "saga_1" } as unknown as RampOrder;
      },
    });
    try {
      const res = await s.confirm({ orderId: "wd_1" });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(seen).toEqual([{ tenantId: s.app.tenant.id, orderId: "wd_1" }]);
      expect(body).toMatchObject({ id: "wd_1", status: "completed" });
      expect(body).not.toHaveProperty("tenantId");
      expect(body).not.toHaveProperty("sagaId");
      expect(body).not.toHaveProperty("keyId");
    } finally {
      await s.close();
    }
  });

  it("needs an order id, and an API key", async () => {
    const s = await sandbox({ sandboxAnchor: async () => ({}) as RampOrder });
    try {
      expect((await s.confirm({})).status).toBe(400);
      expect((await s.confirm({ orderId: "wd_1" }, "rk_test_nonsense")).status).toBe(401);
    } finally {
      await s.close();
    }
  });
});
