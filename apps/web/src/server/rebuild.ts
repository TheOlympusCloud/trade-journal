import { and, eq, inArray } from "drizzle-orm";
import { buildRoundTrips, type Execution, type ProfitCalcMethod } from "@luxalgo/journal-core";
import { db, executions, trades, accounts } from "@/db";
import { getMultipliers, getJournalDefaults } from "./settings";
import { defaultRisk } from "@/lib/journal-defaults";
import { deleteTradeReferences, rekeyTradeReferences } from "./trade-references";

/** The columns a trader fills in on a trade; a rebuild computes all the others. */
export const ANNOTATIONS = [
  "notes",
  "tagsJson",
  "mistakesJson",
  "playbookId",
  "rating",
  "stopLoss",
  "profitTarget",
  "reviewedAt",
] as const;

/**
 * Rebuild the materialized round trips for an account from its executions.
 * Computed columns are overwritten; annotation columns stay. A trade's key starts with
 * its opening time, so a fill that happened before its first one (a fuller import, a
 * later sync, a typed-in entry) gives it a new key. The old trade then continues as the
 * trade now holding its fills: its annotations and everything pointing at it (see
 * trade-references) move there. A trade with none of its fills left is removed, and what
 * pointed at it with it. Returns the keys that moved (old → new) and those removed.
 */
export const rebuildAccount = (
  accountId: string,
): { moved: Map<string, string>; gone: string[] } => {
  const moved = new Map<string, string>();
  const gone: string[] = [];
  const account = db.select().from(accounts).where(eq(accounts.id, accountId)).get();
  if (!account) return { moved, gone };

  const rows = db.select().from(executions).where(eq(executions.accountId, accountId)).all();
  const executionInputs: Execution[] = rows.map((row) => ({
    id: row.id,
    accountId: row.accountId,
    symbol: row.symbol,
    side: row.side,
    quantity: row.quantity,
    price: row.price,
    fee: row.fee,
    executedAt: row.executedAt,
    assetClass: (row.assetClass ?? undefined) as Execution["assetClass"],
    source: row.source,
    importMetadata: row.importMetadataJson ? JSON.parse(row.importMetadataJson) : undefined,
  }));

  const trips = buildRoundTrips(executionInputs, {
    method: account.profitCalcMethod as ProfitCalcMethod,
    multipliers: getMultipliers(),
  });
  const before = db.select().from(trades).where(eq(trades.accountId, accountId)).all();
  const obsolete = new Set(before.map((row) => row.key));
  const defaults = getJournalDefaults();

  db.transaction((tx) => {
    for (const trip of trips) {
      obsolete.delete(trip.key);
      const computed = {
        accountId: trip.accountId,
        symbol: trip.symbol,
        assetClass: trip.assetClass ?? null,
        direction: trip.direction,
        status: trip.status,
        openedAt: trip.openedAt,
        closedAt: trip.closedAt ?? null,
        quantity: trip.quantity,
        openQuantity: trip.openQuantity,
        avgEntry: trip.avgEntry,
        avgExit: trip.avgExit ?? null,
        grossPnl: trip.grossPnl,
        fees: trip.fees,
        netPnl: trip.netPnl,
        executionCount: trip.executionCount,
        executionIdsJson: JSON.stringify(trip.executionIds),
        exitsJson: JSON.stringify(trip.exits),
        durationMs: trip.durationMs ?? null,
      };
      tx.insert(trades)
        .values({
          key: trip.key,
          ...computed,
          ...defaultRisk(trip.avgEntry, trip.direction, accountId, trip.symbol, defaults),
        })
        .onConflictDoUpdate({ target: trades.key, set: computed })
        .run();
    }

    const keyOfFill = new Map<string, string>();
    for (const trip of trips) for (const id of trip.executionIds) keyOfFill.set(id, trip.key);
    // Trades that already have their own review: they existed before, or took one here.
    const reviewed = new Set(before.map((row) => row.key));
    for (const old of before) {
      if (!obsolete.has(old.key)) continue;
      const next = (JSON.parse(old.executionIdsJson) as string[])
        .map((id) => keyOfFill.get(id))
        .find((key) => key !== undefined);
      if (!next) {
        gone.push(old.key);
        continue;
      }
      moved.set(old.key, next);
      // A trade made by this rebuild takes the annotations whole (its stops would otherwise
      // be the journal's defaults); any other keeps its own and gains only what it had not set.
      const whole = !reviewed.has(next);
      reviewed.add(next);
      const target = whole ? undefined : tx.select().from(trades).where(eq(trades.key, next)).get();
      const annotations: Partial<typeof trades.$inferInsert> = {};
      for (const field of ANNOTATIONS)
        if (
          old[field] !== null &&
          old[field] !== "" &&
          (whole || target?.[field] === null || target?.[field] === "")
        )
          Object.assign(annotations, { [field]: old[field] });
      if (Object.keys(annotations).length)
        tx.update(trades).set(annotations).where(eq(trades.key, next)).run();
    }
    rekeyTradeReferences(moved);
    deleteTradeReferences(gone);

    const vanished = [...obsolete];
    // Keep each statement below SQLite's bind-parameter limit, even for long histories.
    for (let i = 0; i < vanished.length; i += 500) {
      tx.delete(trades)
        .where(
          and(eq(trades.accountId, accountId), inArray(trades.key, vanished.slice(i, i + 500))),
        )
        .run();
    }
  });
  return { moved, gone };
};
