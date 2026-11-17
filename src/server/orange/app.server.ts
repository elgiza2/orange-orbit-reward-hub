import { z } from "zod";
import { ARCADE, ARCADE_GAMES, MINING, ORANGE, WHEEL_PRIZES, WHEEL_WEIGHTS, refLink } from "@/lib/orange/config";
import { adminRole, db, errCode, ownerChatIds, type Db, type Role } from "./db.server";
import { esc, tg, verifyInitData, type TgWebUser } from "./telegram.server";
import { settlePayments } from "./ton.server";
import { openApp } from "./texts.server";

class ApiError extends Error {
  constructor(public code: string, public status = 400) {
    super(code);
  }
}

type Ctx = { sb: Db; uid: number; user: TgWebUser; role: Role };

const num = (v: unknown) => Number(v ?? 0);
const TON_ADDRESS = /^(?:[UEk0][Qf][A-Za-z0-9_-]{46}|-?[01]:[0-9a-fA-F]{64})$/;

async function rpc<T>(sb: Db, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await (sb.rpc as unknown as (f: string, a: Record<string, unknown>) => Promise<{ data: T; error: { message: string } | null }>)(fn, args);
  if (error) throw new ApiError(errCode(error));
  return data;
}

async function me(ctx: Ctx) {
  const { sb, uid } = ctx;
  await rpc(sb, "orange_tick", { _uid: uid });
  const nowIso = new Date().toISOString();
  const [{ data: u }, { data: owned }, { data: gifts }, { data: wallets }] = await Promise.all([
    sb.from("orange_users").select("*").eq("tg_id", uid).single(),
    sb.from("orange_user_servers").select("server_id, rate_per_hour, expires_at").eq("user_id", uid).gt("expires_at", nowIso),
    sb.from("orange_gifts").select("id, amount, expires_at").eq("user_id", uid).eq("claimed", false).gt("expires_at", nowIso).limit(5),
    sb.from("orange_wallet_confirmations").select("address").eq("user_id", uid),
  ]);
  if (!u) throw new ApiError("user_missing", 500);
  const startedAt = u.mining_started_at ? new Date(u.mining_started_at).getTime() : null;
  const endsAt = startedAt ? startedAt + MINING.sessionHours * 3600_000 : null;
  const today = new Date().toISOString().slice(0, 10);
  return {
    serverNow: Date.now(),
    user: {
      id: uid,
      firstName: u.first_name,
      username: u.username,
      photoUrl: u.photo_url,
      balance: num(u.balance),
      totalMined: num(u.total_mined),
      refCount: u.ref_count,
      refEarned: num(u.ref_earned),
      adsTotal: u.ads_total,
      adsToday: u.ads_date === today ? u.ads_today : 0,
      dailyStreak: u.daily_last && (u.daily_last === today || isYesterday(u.daily_last)) ? u.daily_streak : 0,
      dailyClaimedToday: u.daily_last === today,
      gamesToday: u.games_date === today ? u.games_today : 0,
      confirmedWallets: (wallets ?? []).map((w) => w.address),
    },
    mining: {
      active: !!startedAt,
      startedAt,
      endsAt,
      lastTick: u.mining_last_tick ? new Date(u.mining_last_tick).getTime() : null,
      pending: num(u.mining_pending),
      rate: startedAt ? num(u.mining_rate) : MINING.baseRate + (owned ?? []).reduce((s, o) => s + num(o.rate_per_hour), 0),
      boostUntil: u.boost_until ? new Date(u.boost_until).getTime() : null,
      sessionHours: MINING.sessionHours,
      baseRate: MINING.baseRate,
    },
    servers: (owned ?? []).map((o) => ({ id: o.server_id, rate: num(o.rate_per_hour), expiresAt: o.expires_at })),
    gifts: (gifts ?? []).map((g) => ({ id: g.id, amount: num(g.amount), expiresAt: g.expires_at })),
    role: ctx.role,
    refLink: refLink(uid),
  };
}

function isYesterday(d: string) {
  const y = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  return d === y;
}

async function isChannelMember(chatId: string, uid: number) {
  const r = await tg<{ status: string; is_member?: boolean }>("getChatMember", { chat_id: chatId, user_id: uid });
  const s = r.result?.status;
  return s === "member" || s === "administrator" || s === "creator" || (s === "restricted" && r.result?.is_member === true);
}

async function notifyOwners(sb: Db, html: string) {
  for (const chat of await ownerChatIds(sb)) {
    await tg("sendMessage", {
      chat_id: chat,
      parse_mode: "HTML",
      text: html,
      reply_markup: { inline_keyboard: [[openApp("📊 Admin panel", "/101")]] },
    });
  }
}

const TaskInput = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(2).max(80),
  description: z.string().trim().max(200).optional().nullable(),
  kind: z.enum(["link", "channel", "invite", "ads"]),
  url: z.string().trim().url().max(300).optional().nullable().or(z.literal("")),
  chat_id: z.string().trim().max(40).optional().nullable().or(z.literal("")),
  target: z.number().int().min(1).max(100000),
  reward: z.number().min(0).max(10_000_000),
  icon: z.string().trim().max(30).default("sparkles"),
  active: z.boolean().default(true),
  sort: z.number().int().min(0).max(100000).default(0),
});

function requireRole(ctx: Ctx, allowed: Role[]) {
  if (!ctx.role || !allowed.includes(ctx.role)) throw new ApiError("forbidden", 403);
}

type Handler = (ctx: Ctx, p: Record<string, unknown>) => Promise<unknown>;

const handlers: Record<string, Handler> = {
  me,

  "ad.record": async ({ sb, uid }, p) => {
    const purpose = z.enum(["start", "boost", "game", "task"]).parse(p["purpose"]);
    const id = await rpc<number>(sb, "orange_record_ad", { _uid: uid, _purpose: purpose });
    return { adId: id };
  },

  "mine.start": async (ctx, p) => {
    const adId = z.number().int().parse(p["adId"]);
    await rpc(ctx.sb, "orange_mining_start", { _uid: ctx.uid, _ad_id: adId });
    return me(ctx);
  },
  "mine.boost": async (ctx, p) => {
    const adId = z.number().int().parse(p["adId"]);
    await rpc(ctx.sb, "orange_mining_boost", { _uid: ctx.uid, _ad_id: adId });
    return me(ctx);
  },
  "mine.claim": async (ctx) => {
    const amount = await rpc<number>(ctx.sb, "orange_mining_claim", { _uid: ctx.uid });
    return { amount: num(amount), me: await me(ctx) };
  },

  "gift.claim": async (ctx, p) => {
    const id = z.string().uuid().parse(p["id"]);
    const amount = await rpc<number>(ctx.sb, "orange_claim_gift", { _uid: ctx.uid, _gid: id });
    return { amount: num(amount) };
  },

  "daily.claim": async ({ sb, uid }) => rpc(sb, "orange_daily_checkin", { _uid: uid }),

  "servers.list": async ({ sb }) => {
    const { data } = await sb.from("orange_servers").select("*").eq("active", true).order("sort");
    return (data ?? []).map((s) => ({ ...s, price_ton: num(s.price_ton), rate_per_hour: num(s.rate_per_hour) }));
  },

  "pay.create": async ({ sb, uid }, p) => {
    const serverId = z.string().min(1).max(40).parse(p["serverId"]);
    const { data: s } = await sb.from("orange_servers").select("*").eq("id", serverId).eq("active", true).maybeSingle();
    if (!s) throw new ApiError("server_not_found");
    const memo = `orange-${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
    const amountNano = Math.round(num(s.price_ton) * 1e9);
    const { data, error } = await sb
      .from("orange_payments")
      .insert({ user_id: uid, kind: "server", ref_id: s.id, amount_nano: amountNano, memo })
      .select("id")
      .single();
    if (error || !data) throw new ApiError("payment_failed", 500);
    return { paymentId: data.id, address: ORANGE.treasury, amountNano: String(amountNano), memo, server: s.name };
  },

  "wallet.confirm.create": async ({ sb, uid }, p) => {
    const address = z.string().trim().regex(TON_ADDRESS, "invalid_address").parse(p["address"]);
    const payment = await rpc<{ id: string; memo: string; amount_nano: number }>(sb, "orange_wallet_payment", { _uid: uid, _address: address });
    return { paymentId: payment.id, address: ORANGE.treasury, amountNano: String(payment.amount_nano), memo: payment.memo };
  },

  "pay.check": async ({ sb, uid }, p) => {
    const id = z.string().uuid().parse(p["paymentId"]);
    const { data: pay } = await sb.from("orange_payments").select("status, user_id").eq("id", id).maybeSingle();
    if (!pay || Number(pay.user_id) !== uid) throw new ApiError("payment_not_found", 404);
    if (pay.status === "pending") await settlePayments(sb, id);
    const { data: after } = await sb.from("orange_payments").select("status").eq("id", id).single();
    return { status: after?.status ?? "pending" };
  },

  "tasks.list": async ({ sb, uid }) => {
    const [{ data: tasks }, { data: claims }, { data: u }] = await Promise.all([
      sb.from("orange_tasks").select("*").eq("active", true).order("sort"),
      sb.from("orange_task_claims").select("task_id").eq("user_id", uid),
      sb.from("orange_users").select("ref_count, ads_total").eq("tg_id", uid).single(),
    ]);
    const done = new Set((claims ?? []).map((c) => c.task_id));
    return (tasks ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      kind: t.kind,
      url: t.url,
      target: t.target,
      reward: num(t.reward),
      icon: t.icon,
      claimed: done.has(t.id),
      progress: t.kind === "invite" ? (u?.ref_count ?? 0) : t.kind === "ads" ? (u?.ads_total ?? 0) : null,
    }));
  },

  "tasks.claim": async ({ sb, uid }, p) => {
    const id = z.string().uuid().parse(p["taskId"]);
    const { data: t } = await sb.from("orange_tasks").select("kind, chat_id").eq("id", id).maybeSingle();
    if (!t) throw new ApiError("task_not_found");
    if (t.kind === "channel" && t.chat_id && !(await isChannelMember(t.chat_id, uid))) throw new ApiError("not_joined");
    const reward = await rpc<number>(sb, "orange_claim_task", { _uid: uid, _task_id: id });
    return { reward: num(reward) };
  },

  "friends.list": async ({ sb, uid }) => {
    const { data } = await sb
      .from("orange_users")
      .select("first_name, username, total_mined, created_at")
      .eq("referrer_id", uid)
      .order("created_at", { ascending: false })
      .limit(50);
    return (data ?? []).map((f) => ({ name: f.first_name ?? f.username ?? "Friend", mined: num(f.total_mined), joinedAt: f.created_at }));
  },

  "game.start": async ({ sb, uid }, p) => {
    const game = z.enum(["wheel", ...ARCADE_GAMES]).parse(p["game"]);
    const adId = z.number().int().parse(p["adId"]);
    const sessionId = await rpc<string>(sb, "orange_game_start", { _uid: uid, _game: game, _ad_id: adId });
    return { sessionId };
  },
  "game.finish": async ({ sb, uid }, p) => {
    const sessionId = z.string().uuid().parse(p["sessionId"]);
    const { data: s } = await sb.from("orange_game_sessions").select("game, started_at, finished").eq("id", sessionId).eq("user_id", uid).maybeSingle();
    if (!s || s.finished || !(ARCADE_GAMES as readonly string[]).includes(s.game)) throw new ApiError("session_invalid");
    const elapsed = (Date.now() - new Date(s.started_at).getTime()) / 1000;
    if (elapsed < ARCADE.minSeconds) throw new ApiError("too_fast");
    const reward = Math.min(ARCADE.maxReward, Math.floor((elapsed / 60) * ARCADE.perMinute));
    await rpc(sb, "orange_game_finish", { _uid: uid, _sid: sessionId, _score: Math.round(elapsed), _reward: reward });
    return { reward };
  },
  "game.double": async ({ sb, uid }, p) => {
    const sessionId = z.string().uuid().parse(p["sessionId"]);
    const adId = z.number().int().parse(p["adId"]);
    const extra = await rpc<number>(sb, "orange_game_double", { _uid: uid, _sid: sessionId, _ad_id: adId });
    return { extra: num(extra) };
  },
  "game.spin": async ({ sb, uid }, p) => {
    const sessionId = z.string().uuid().parse(p["sessionId"]);
    const { data: s } = await sb.from("orange_game_sessions").select("game, finished").eq("id", sessionId).eq("user_id", uid).maybeSingle();
    if (!s || s.finished || s.game !== "wheel") throw new ApiError("session_invalid");
    const total = WHEEL_WEIGHTS.reduce((a, b) => a + b, 0);
    let roll = Math.random() * total;
    let index = 0;
    for (; index < WHEEL_WEIGHTS.length - 1; index++) {
      roll -= WHEEL_WEIGHTS[index] ?? 0;
      if (roll < 0) break;
    }
    const reward = WHEEL_PRIZES[index] ?? WHEEL_PRIZES[0];
    await rpc(sb, "orange_game_finish", { _uid: uid, _sid: sessionId, _score: index, _reward: reward });
    return { index, reward };
  },

  "withdraw.create": async ({ sb, uid, user }, p) => {
    const amount = z.number().positive().max(1e12).parse(p["amount"]);
    const address = z.string().trim().regex(TON_ADDRESS, "invalid_address").parse(p["address"]);
    await rpc(sb, "orange_withdraw", { _uid: uid, _amount: amount, _address: address });
    const who = user.username ? `@${esc(user.username)}` : esc(user.first_name ?? String(uid));
    await notifyOwners(
      sb,
      `💸 <b>New withdrawal request</b>\n\n<b>${amount.toLocaleString("en-US")} ${ORANGE.coin.symbol}</b> by ${who} (<code>${uid}</code>)\nTo: <code>${esc(address)}</code>`,
    );
    return { ok: true };
  },
  "withdraw.list": async ({ sb, uid }) => {
    const { data } = await sb.from("orange_withdrawals").select("id, amount, address, status, created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(20);
    return (data ?? []).map((w) => ({ ...w, amount: num(w.amount) }));
  },

  // ===== Admin =====
  "admin.stats": async (ctx) => {
    requireRole(ctx, ["owner"]);
    const { sb } = ctx;
    const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
    const head = { count: "exact" as const, head: true };
    const [users, newToday, activeToday, botUsers, pendingW, payments, adsToday, games] = await Promise.all([
      sb.from("orange_users").select("tg_id", head),
      sb.from("orange_users").select("tg_id", head).gt("created_at", dayAgo),
      sb.from("orange_users").select("tg_id", head).gt("last_seen", dayAgo),
      sb.from("orange_users").select("tg_id", head).eq("started_bot", true).eq("bot_blocked", false),
      sb.from("orange_withdrawals").select("amount").eq("status", "pending"),
      sb.from("orange_payments").select("amount_nano, confirmed_at").eq("status", "confirmed"),
      sb.from("orange_ad_views").select("id", head).gt("created_at", dayAgo),
      sb.from("orange_game_sessions").select("id", head).gt("started_at", dayAgo),
    ]);
    const pay = payments.data ?? [];
    const sumTon = (rows: typeof pay) => rows.reduce((s, r) => s + num(r.amount_nano), 0) / 1e9;
    return {
      users: users.count ?? 0,
      newToday: newToday.count ?? 0,
      activeToday: activeToday.count ?? 0,
      reachable: botUsers.count ?? 0,
      pendingWithdrawals: pendingW.data?.length ?? 0,
      pendingWithdrawAmount: (pendingW.data ?? []).reduce((s, w) => s + num(w.amount), 0),
      paymentsCount: pay.length,
      revenueTotal: sumTon(pay),
      revenueToday: sumTon(pay.filter((r) => r.confirmed_at && r.confirmed_at > dayAgo)),
      adsToday: adsToday.count ?? 0,
      gamesToday: games.count ?? 0,
    };
  },
  "admin.payments": async (ctx) => {
    requireRole(ctx, ["owner"]);
    const { data } = await ctx.sb.from("orange_payments").select("id, user_id, ref_id, amount_nano, status, created_at, confirmed_at").eq("status", "confirmed").order("confirmed_at", { ascending: false }).limit(50);
    return (data ?? []).map((p) => ({ ...p, amount: num(p["amount_nano"]) / 1e9 }));
  },
  "admin.withdrawals": async (ctx) => {
    requireRole(ctx, ["owner"]);
    const { data } = await ctx.sb.from("orange_withdrawals").select("id, user_id, amount, address, status, note, created_at").order("created_at", { ascending: false }).limit(100);
    return (data ?? []).map((w) => ({ ...w, amount: num(w.amount) }));
  },
  "admin.withdrawals.process": async (ctx, p) => {
    requireRole(ctx, ["owner"]);
    const id = z.string().uuid().parse(p["id"]);
    const status = z.enum(["paid", "rejected"]).parse(p["status"]);
    const note = z.string().max(200).optional().nullable().parse(p["note"]) ?? null;
    const { data: w } = await ctx.sb.from("orange_withdrawals").select("user_id, amount").eq("id", id).maybeSingle();
    await rpc(ctx.sb, "orange_withdraw_process", { _wid: id, _status: status, _note: note });
    if (w) {
      await tg("sendMessage", {
        chat_id: w.user_id,
        parse_mode: "HTML",
        text:
          status === "paid"
            ? `✅ <b>Withdrawal sent!</b>\n\n<b>${num(w.amount).toLocaleString("en-US")} ${ORANGE.coin.symbol}</b> is on its way to your wallet.`
            : `↩️ <b>Withdrawal returned</b>\n\n<b>${num(w.amount).toLocaleString("en-US")} ${ORANGE.coin.symbol}</b> was added back to your balance.${note ? `\n<i>${esc(note)}</i>` : ""}`,
      });
    }
    return { ok: true };
  },
  "admin.tasks.list": async (ctx) => {
    requireRole(ctx, ["owner", "tasks"]);
    const { data } = await ctx.sb.from("orange_tasks").select("*").order("sort");
    return (data ?? []).map((t) => ({ ...t, reward: num(t.reward) }));
  },
  "admin.tasks.save": async (ctx, p) => {
    requireRole(ctx, ["owner", "tasks"]);
    const t = TaskInput.parse(p["task"]);
    const row = {
      title: t.title,
      description: t.description || null,
      kind: t.kind,
      url: t.url || null,
      chat_id: t.chat_id || null,
      target: t.target,
      reward: t.reward,
      icon: t.icon,
      active: t.active,
      sort: t.sort,
    };
    const q = t.id
      ? ctx.sb.from("orange_tasks").update(row).eq("id", t.id)
      : ctx.sb.from("orange_tasks").insert({ ...row, created_by: ctx.user.username ?? String(ctx.uid) });
    const { error } = await q;
    if (error) throw new ApiError("save_failed", 500);
    return { ok: true };
  },
  "admin.tasks.delete": async (ctx, p) => {
    requireRole(ctx, ["owner", "tasks"]);
    const id = z.string().uuid().parse(p["id"]);
    const { error } = await ctx.sb.from("orange_tasks").delete().eq("id", id);
    if (error) throw new ApiError("delete_failed", 500);
    return { ok: true };
  },
  "admin.admins.list": async (ctx) => {
    requireRole(ctx, ["owner"]);
    const { data } = await ctx.sb.from("orange_admins").select("*").order("created_at");
    return { owners: ORANGE.owners, admins: data ?? [] };
  },
  "admin.admins.add": async (ctx, p) => {
    requireRole(ctx, ["owner"]);
    const username = z
      .string()
      .trim()
      .transform((s) => s.replace(/^@/, "").toLowerCase())
      .pipe(z.string().regex(/^[a-z0-9_]{4,32}$/))
      .parse(p["username"]);
    const { error } = await ctx.sb.from("orange_admins").upsert({ username, role: "tasks", added_by: ctx.user.username ?? null });
    if (error) throw new ApiError("save_failed", 500);
    return { ok: true };
  },
  "admin.admins.remove": async (ctx, p) => {
    requireRole(ctx, ["owner"]);
    const username = z.string().trim().min(1).max(40).parse(p["username"]);
    await ctx.sb.from("orange_admins").delete().eq("username", username.toLowerCase());
    return { ok: true };
  },
};

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-telegram-init-data",
  "Access-Control-Max-Age": "86400",
};

const Body = z.object({ action: z.string().min(1).max(60), params: z.record(z.unknown()).default({}) });

export async function handleApp(request: Request): Promise<Response> {
  const json = (data: unknown, status = 200) => Response.json(data, { status, headers: CORS });
  try {
    const auth = await verifyInitData(request.headers.get("x-telegram-init-data") ?? "");
    if (!auth) return json({ error: "unauthorized" }, 401);
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json({ error: "bad_request" }, 400);
    const handler = handlers[parsed.data.action];
    if (!handler) return json({ error: "unknown_action" }, 404);

    const sb = await db();
    const { user, startParam } = auth;
    const ref = startParam?.match(/^ref_(\d+)$/)?.[1];
    await rpc(sb, "orange_register", {
      _uid: user.id,
      _username: user.username ?? null,
      _first: user.first_name ?? null,
      _photo: user.photo_url ?? null,
      _ref: ref ? Number(ref) : null,
      _from_bot: false,
    });
    const role = await adminRole(sb, user.username);
    const data = await handler({ sb, uid: user.id, user, role }, parsed.data.params);
    return json({ data });
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.code }, e.status);
    if (e instanceof z.ZodError) return json({ error: "invalid_input", issues: e.issues.map((i) => i.message) }, 400);
    console.error("[orange] app error", e);
    return json({ error: "server_error" }, 500);
  }
}
