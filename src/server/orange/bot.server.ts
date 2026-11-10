import { ORANGE, refLink } from "@/lib/orange/config";
import { adminRole, db, errCode, type Db } from "./db.server";
import { maybeRunJobs } from "./jobs.server";
import { esc, tg, webhookSecret } from "./telegram.server";
import { openApp, welcomeKeyboard, welcomeText } from "./texts.server";

type TgUser = { id: number; first_name?: string; username?: string; language_code?: string };
type Update = {
  update_id: number;
  message?: { chat: { id: number; type: string }; from?: TgUser; text?: string };
  callback_query?: { id: string; from: TgUser; data?: string; message?: { chat: { id: number }; message_id: number } };
  my_chat_member?: { chat: { id: number; type: string }; from: TgUser; new_chat_member: { status: string } };
};

async function register(sb: Db, from: TgUser, ref: number | null) {
  await sb.rpc("orange_register", {
    _uid: from.id,
    _username: from.username ?? undefined,
    _first: from.first_name ?? undefined,
    _photo: undefined,
    _ref: ref ?? undefined,
    _from_bot: true,
  } as never);
}

async function onMessage(sb: Db, msg: NonNullable<Update["message"]>) {
  const from = msg.from;
  if (!from || msg.chat.type !== "private" || !msg.text) return;
  const [cmd, payload] = msg.text.trim().split(/\s+/, 2);
  const name = from.first_name ?? "friend";

  if (cmd === "/start") {
    const ref = payload?.match(/^ref_(\d+)$/)?.[1];
    await register(sb, from, ref ? Number(ref) : null);
    const r = await tg("sendPhoto", {
      chat_id: from.id,
      photo: `${ORANGE.backendUrl}/images/orange-welcome.jpg`,
      caption: welcomeText(name),
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: welcomeKeyboard(from.id) },
    });
    if (!r.ok) {
      await tg("sendMessage", {
        chat_id: from.id,
        text: welcomeText(name),
        parse_mode: "HTML",
        reply_markup: { inline_keyboard: welcomeKeyboard(from.id) },
      });
    }
    return;
  }

  await register(sb, from, null);

  if (cmd === "/balance") {
    const { data: u } = await sb.from("orange_users").select("balance, total_mined, ref_count").eq("tg_id", from.id).single();
    await tg("sendMessage", {
      chat_id: from.id,
      parse_mode: "HTML",
      text: `🍊 <b>Your Orange balance</b>\n\n<b>${Number(u?.balance ?? 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${ORANGE.coin.symbol}</b>\nMined so far: <b>${Number(u?.total_mined ?? 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}</b>\nFriends: <b>${u?.ref_count ?? 0}</b>`,
      reply_markup: { inline_keyboard: [[openApp("⛏ Open my miner")]] },
    });
    return;
  }

  if (cmd === "/invite") {
    const link = refLink(from.id);
    await tg("sendMessage", {
      chat_id: from.id,
      parse_mode: "HTML",
      text: `👥 <b>Invite friends, earn forever</b>\n\n<b>300 ${ORANGE.coin.symbol}</b> for every friend + <b>10%</b> of everything they mine.\n\nYour link:\n<code>${esc(link)}</code>`,
      reply_markup: {
        inline_keyboard: [
          [{ text: "📤 Share my link", url: `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(`🍊 Mine ${ORANGE.coin.symbol} with me on Orange!`)}`, style: "primary" }],
        ],
      },
    });
    return;
  }

  if (cmd === "/101") {
    const role = await adminRole(sb, from.username);
    if (!role) return;
    await tg("sendMessage", {
      chat_id: from.id,
      parse_mode: "HTML",
      text: role === "owner" ? `📊 <b>Orange admin</b>\n\n<b>Stats, payments, withdrawals, tasks and admins.</b>` : `🛠 <b>Orange tasks admin</b>\n\n<b>Add, edit and remove tasks.</b>`,
      reply_markup: { inline_keyboard: [[openApp("📊 Open admin panel", "/101")]] },
    });
    return;
  }

  await tg("sendMessage", {
    chat_id: from.id,
    parse_mode: "HTML",
    text: `🍊 <b>Tap below to open Orange.</b>`,
    reply_markup: { inline_keyboard: [[openApp()]] },
  });
}

async function onCallback(sb: Db, cq: NonNullable<Update["callback_query"]>) {
  const data = cq.data ?? "";
  const giftId = data.match(/^gift:([0-9a-f-]{36})$/)?.[1];
  if (!giftId) {
    await tg("answerCallbackQuery", { callback_query_id: cq.id });
    return;
  }
  const { data: amount, error } = await sb.rpc("orange_claim_gift", { _uid: cq.from.id, _gid: giftId });
  if (error) {
    const code = errCode(error);
    await tg("answerCallbackQuery", {
      callback_query_id: cq.id,
      text: code === "gift_unavailable" ? "This gift was already claimed or has expired." : "Couldn't claim right now — try again.",
      show_alert: true,
    });
    return;
  }
  await tg("answerCallbackQuery", {
    callback_query_id: cq.id,
    text: `🎉 +${Number(amount)} ${ORANGE.coin.symbol} added to your balance!`,
    show_alert: true,
  });
  if (cq.message) {
    await tg("editMessageReplyMarkup", {
      chat_id: cq.message.chat.id,
      message_id: cq.message.message_id,
      reply_markup: {
        inline_keyboard: [[{ ...openApp(`✅ Claimed ${Number(amount)} ${ORANGE.coin.symbol} — open Orange`) }]],
      },
    });
  }
}

export async function handleBot(request: Request): Promise<Response> {
  const secret = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (secret !== (await webhookSecret())) return new Response("Unauthorized", { status: 401 });
  const update = (await request.json().catch(() => null)) as Update | null;
  if (!update) return Response.json({ ok: true });
  const sb = await db();
  try {
    if (update.message) await onMessage(sb, update.message);
    else if (update.callback_query) await onCallback(sb, update.callback_query);
    else if (update.my_chat_member && update.my_chat_member.chat.type === "private") {
      const status = update.my_chat_member.new_chat_member.status;
      await sb
        .from("orange_users")
        .update({ bot_blocked: status === "kicked" })
        .eq("tg_id", update.my_chat_member.from.id);
    }
  } catch (e) {
    console.error("[orange] bot update failed", e);
  }
  await maybeRunJobs(sb);
  return Response.json({ ok: true });
}
