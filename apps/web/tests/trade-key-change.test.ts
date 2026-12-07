import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const scratch = mkdtempSync(join(tmpdir(), "journal-trade-key-change-"));
vi.stubEnv("JOURNAL_DATA_DIR", scratch);
const { db, accounts, executions, trades, tradeRuleChecks } = await import("../src/db");
const { encryptJson } = await import("../src/server/crypto");
const { syncAccount } = await import("../src/server/sync");
const { POST: importRoute } = await import("../src/app/api/import/route");
const { POST: manualRoute } = await import("../src/app/api/executions/route");

const post = (route: typeof importRoute, url: string, body: object) =>
  route(new Request(url, { method: "POST", body: JSON.stringify(body) }));

// A trade's key starts with its opening time, so fills that arrive later but
// happened earlier move the trade to a new key. The review must move with it.
const review = { notes: "Waited for the retest", tagsJson: '["breakout"]', rating: 4 };
const annotateOnlyTrade = () => {
  const [trade, ...others] = db.select().from(trades).all();
  expect(others).toHaveLength(0);
  db.update(trades).set(review).run();
  db.insert(tradeRuleChecks)
    .values({
      id: JSON.stringify([trade!.key, "pb", "rule"]),
      tradeKey: trade!.key,
      playbookId: "pb",
      rule: "rule",
      followed: true,
    })
    .run();
  return trade!.key;
};
const expectReviewMoved = (oldKey: string, openedAt: string) => {
  const [trade, ...others] = db.select().from(trades).all();
  expect(others).toHaveLength(0);
  expect(trade!.key).not.toBe(oldKey);
  expect(trade).toMatchObject({ openedAt, status: "win", ...review });
  expect(
    db
      .select()
      .from(tradeRuleChecks)
      .all()
      .map((check) => check.tradeKey),
  ).toEqual([trade!.key]);
};

// Hyperliquid userFills rows; B buys, A sells.
const hlFill = (side: "A" | "B", px: string, time: string, tid: number) => ({
  coin: "ETH",
  side,
  px,
  sz: "1",
  time: Date.parse(time),
  fee: "0",
  tid,
});
let userFills: ReturnType<typeof hlFill>[] = [];

beforeEach(() => {
  vi.stubEnv("JOURNAL_PASSWORD", "");
  db.delete(tradeRuleChecks).run();
  db.delete(trades).run();
  db.delete(executions).run();
  db.delete(accounts).run();
  db.insert(accounts)
    .values([
      { id: "file", name: "File", kind: "import", createdAt: "2026-01-01" },
      { id: "manual", name: "Manual", kind: "manual", createdAt: "2026-01-01" },
      {
        id: "hl",
        name: "Hyperliquid",
        kind: "sync",
        broker: "hyperliquid",
        credentialsEnc: encryptJson({ walletAddress: `0x${"1".repeat(40)}` }),
        createdAt: "2026-01-01",
      },
    ])
    .run();
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (_input, init) => {
      const { type } = JSON.parse(String(init?.body)) as { type: string };
      if (type === "clearinghouseState")
        return Response.json({ marginSummary: { accountValue: "1000" }, assetPositions: [] });
      if (type === "spotClearinghouseState") return Response.json({ balances: [] });
      if (type === "userFills") return Response.json(userFills);
      throw new Error(`Unexpected Hyperliquid request: ${type}`);
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => {
  db.$client.close();
  vi.unstubAllEnvs();
  rmSync(scratch, { recursive: true, force: true });
});

describe("a trade's review survives fills that move its opening time", () => {
  it("file import: a fuller export adds an earlier entry", async () => {
    const file = (rows: string[]) =>
      ["Date,Time,Symbol,Quantity,Price,Side,Commission,TransFee,ECNFee", ...rows].join("\n");
    const entry = "2026-01-05,10:00:00,AAPL,1,100,Buy,0,0,0";
    const exit = "2026-01-05,11:00:00,AAPL,1,110,Sell,0,0,0";
    const commit = (content: string) =>
      post(importRoute, "http://localhost/api/import", {
        mode: "commit",
        content,
        accountId: "file",
        timeZone: "UTC",
      });
    expect(await (await commit(file([entry, exit]))).json()).toMatchObject({ inserted: 2 });
    const oldKey = annotateOnlyTrade();
    const fuller = file([
      "2026-01-05,09:30:00,AAPL,1,98,Buy,0,0,0",
      entry,
      exit,
      "2026-01-05,11:30:00,AAPL,1,112,Sell,0,0,0",
    ]);
    expect(await (await commit(fuller)).json()).toMatchObject({ inserted: 2, duplicates: 2 });
    expectReviewMoved(oldKey, "2026-01-05T09:30:00.000Z");
  });

  it("broker sync: a later sync returns an earlier entry", async () => {
    const entry = hlFill("B", "3000", "2026-10-01T10:00:00Z", 2);
    const exit = hlFill("A", "3100", "2026-10-01T11:00:00Z", 3);
    userFills = [entry, exit];
    expect(await syncAccount("hl")).toMatchObject({ inserted: 2 });
    const oldKey = annotateOnlyTrade();
    userFills = [
      hlFill("B", "2990", "2026-10-01T09:30:00Z", 1),
      entry,
      exit,
      hlFill("A", "3110", "2026-10-01T11:30:00Z", 4),
    ];
    expect(await syncAccount("hl")).toMatchObject({ inserted: 2, duplicates: 2 });
    expectReviewMoved(oldKey, "2026-10-01T09:30:00.000Z");
  });

  it("manual fills: an entry typed in after the trade was reviewed", async () => {
    const add = (fills: object[]) =>
      post(manualRoute, "http://localhost/api/executions", {
        accountId: "manual",
        executions: fills.map((fill) => ({ symbol: "ES", quantity: 1, fee: 0, ...fill })),
      });
    await add([
      { side: "buy", price: 100, executedAt: "2026-09-01T10:00:00Z" },
      { side: "sell", price: 110, executedAt: "2026-09-01T11:00:00Z" },
    ]);
    const oldKey = annotateOnlyTrade();
    await add([
      { side: "buy", price: 98, executedAt: "2026-09-01T09:30:00Z" },
      { side: "sell", price: 112, executedAt: "2026-09-01T11:30:00Z" },
    ]);
    expectReviewMoved(oldKey, "2026-09-01T09:30:00.000Z");
  });
});
