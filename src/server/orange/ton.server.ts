import { ORANGE } from "@/lib/orange/config";
import { type Db, ownerChatIds } from "./db.server";
import { tg, esc } from "./telegram.server";
import { openApp } from "./texts.server";

type Pending = { id: string; memo: string; amount_nano: number; user_id: number; kind: string };

type TonTx = {
  transaction_id?: { hash?: string };
  in_msg?: { source?: string; value?: string; message?: string };
};

async function recentTransfers(): Promise<TonTx[]> {
  const url = `https://toncenter.com/api/v2/getTransactions?address=${ORANGE.treasury}&limit=60&archival=true`;
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) {
    console.error(`[orange] toncenter failed [${res.status}]: ${await res.text()}`);
    return [];
  }
  const json = (await res.json()) as { ok: boolean; result?: TonTx[] };
  return json.result ?? [];
}

/** Matches pending payments to on-chain transfers by comment and amount; returns confirmed ids. */
export async function settlePayments(sb: Db, onlyId?: string): Promise<string[]> {
  let q = sb
    .from("orange_payments")
    .select("id, memo, amount_nano, user_id, kind")
    .eq("status", "pending")
    .gt("created_at", new Date(Date.now() - 6 * 3600_000).toISOString());
  if (onlyId) q = q.eq("id", onlyId);
  const { data: pending } = await q;
  if (!pending?.length) return [];
  const byMemo = new Map<string, Pending>(pending.map((p) => [p.memo, p as Pending]));
  const txs = await recentTransfers();
  const confirmed: string[] = [];
  for (const tx of txs) {
    const m = tx.in_msg;
    const hash = tx.transaction_id?.hash;
    if (!m?.source || !hash) continue;
    const p = byMemo.get((m.message ?? "").trim());
    if (!p || BigInt(m.value ?? "0") < BigInt(p.amount_nano)) continue;
    const { data, error } = await sb.rpc("orange_confirm_payment", { _pid: p.id, _tx: hash });
    if (error) {
      console.error("[orange] confirm failed", error.message);
      continue;
    }
    confirmed.push(p.id);
    byMemo.delete(p.memo);
    const info = data as { server?: string } | null;
    await notifyPayment(sb, p, info?.server ?? "Server");
  }
  // Expire stale intents so they never match a later transfer.
  await sb
    .from("orange_payments")
    .update({ status: "expired" })
    .eq("status", "pending")
    .lt("created_at", new Date(Date.now() - 6 * 3600_000).toISOString());
  return confirmed;
}

async function notifyPayment(sb: Db, p: Pending, server: string) {
  const amount = Number(p.amount_nano) / 1e9;
  const { data: u } = await sb.from("orange_users").select("username, first_name").eq("tg_id", p.user_id).maybeSingle();
  const who = u?.username ? `@${esc(u.username)}` : esc(u?.first_name ?? String(p.user_id));
  await tg("sendMessage", {
    chat_id: p.user_id,
    parse_mode: "HTML",
    text: p.kind === "wallet"
      ? `<b>Wallet confirmation payment received</b>\n\nYour ${amount} TON service fee was confirmed. You can now submit a withdrawal for this wallet. Withdrawals are reviewed; this payment does not guarantee approval or immediate payout.`
      : `🖥 <b>${esc(server)} is live!</b>\n\n<b>Your payment of ${amount} ${ORANGE.payCurrency} was confirmed and your mining speed just went up.</b>`,
    reply_markup: { inline_keyboard: [[openApp(p.kind === "wallet" ? "Open wallet" : "⛏ Open my miner", p.kind === "wallet" ? "/wallet" : "")]] },
  });
  for (const chat of await ownerChatIds(sb)) {
    await tg("sendMessage", {
      chat_id: chat,
      parse_mode: "HTML",
      text: `💰 <b>New payment received</b>\n\n<b>${amount} ${ORANGE.payCurrency}</b> from ${who} (<code>${p.user_id}</code>)\nFor: <b>${p.kind === "wallet" ? "Wallet confirmation" : esc(server)}</b>`,
      reply_markup: { inline_keyboard: [[openApp("📊 Admin panel", "/101")]] },
    });
  }
}
