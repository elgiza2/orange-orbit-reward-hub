import { ORANGE } from "@/lib/orange/config";
import { type Db } from "./db.server";
import { tg, type InlineButton } from "./telegram.server";
import { FALLBACK_NEWS, giftText, pushFor } from "./texts.server";
import { settlePayments } from "./ton.server";
import { inPostPlan, scheduledPost } from "./posts.server";

/** Daily slots (UTC): each sends one push to every user and one community post. */
const SLOTS = [
  { id: "s1", hour: 7, push: "gift" as const, topic: "a practical tip for mining more DOGS in the Orange app (sessions, video boosts, servers)" },
  { id: "s2", hour: 13, push: "mine" as const, topic: "a feature spotlight on Orange games (2048, Hextris, Clumsy Bird, Lucky Wheel) or tasks" },
  { id: "s3", hour: 19, push: "play" as const, topic: "community motivation: inviting friends, daily check-in streaks and gifts" },
];

const BATCH = 24;
const START_APP = `https://t.me/${ORANGE.botUsername}?startapp`;
const OPEN_BUTTON: InlineButton[][] = [[{ text: "Open Orange", url: START_APP, style: "success" }]];

/** Daily posts: no emoji, everything bold. */
function plainBold(html: string): string {
  const text = html
    .replace(/<\/?b>/g, "")
    .replace(/\p{Extended_Pictographic}|\u{FE0F}|\u{200D}/gu, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .trim();
  return `<b>${text}</b>`;
}

async function pool<T>(items: T[], size: number, fn: (t: T) => Promise<void>) {
  let i = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) {
      const item = items[i++] as T;
      await fn(item).catch((e) => console.error("[orange] job item failed", e));
    }
  });
  await Promise.all(workers);
}

async function claimKey(sb: Db, key: string, kind: string): Promise<boolean> {
  const { error } = await sb.from("orange_jobs").insert({ key, kind });
  return !error;
}

/** Collects the final text from a streamed Responses API reply. */
async function readOutputText(body: ReadableStream<Uint8Array>): Promise<string> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const ev = JSON.parse(payload) as { type?: string; delta?: string };
        if (ev.type === "response.output_text.delta" && ev.delta) text += ev.delta;
      } catch {
        /* ignore partial lines */
      }
    }
  }
  return text;
}

async function generateNews(topic: string, fallbackIndex: number): Promise<string> {
  const key = process.env["LOVABLE_API_KEY"];
  if (key) {
    try {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
        method: "POST",
        headers: { "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "fetch", "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai/gpt-6-astra",
          stream: true,
          store: false,
          reasoning: { effort: "low", summary: "auto" },
          include: ["reasoning.encrypted_content"],
          input: [
            {
              role: "developer",
              content:
                "You write short Telegram channel posts for Orange, a Telegram mini app where users mine DOGS (a TON token) in 6-hour sessions at a small base speed, boost with short videos, buy mining servers with GRAM, complete tasks, play games (2048, Hextris, Clumsy Bird, Lucky Wheel) and invite friends (300 DOGS per friend + 10% of their mining). Use Telegram HTML with only <b> and <i>. Never use emoji. Start with a short title line. 45-90 words. Friendly and clean. End with a bold call to action pointing to the button below. Never invent prices, market data, listings, partnerships, dates, airdrops or promises of profit. Output only the post.",
            },
            { role: "user", content: `Write today's post about ${topic}. Make it different from a generic post.` },
          ],
        }),
      });
      if (res.ok && res.body) {
        const raw = (await readOutputText(res.body)).trim();
        const clean = raw
          .replace(/<(?!\/?(b|i)>)[^>]*>/g, "")
          .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
          .slice(0, 1500);
        if (clean.length > 40) return clean;
      } else {
        console.error(`[orange] AI news failed [${res.status}]: ${await res.text()}`);
      }
    } catch (e) {
      console.error("[orange] AI news error", e);
    }
  }
  return FALLBACK_NEWS[fallbackIndex % FALLBACK_NEWS.length] as string;
}

async function postNews(sb: Db, slot: (typeof SLOTS)[number], dayIndex: number, slotIndex: number) {
  const body = plainBold(scheduledPost(new Date(), slotIndex) ?? (await generateNews(slot.topic, dayIndex * 3 + slotIndex)));
  await tg("sendPhoto", {
    chat_id: ORANGE.communityId,
    photo: `${ORANGE.appUrl}/images/orange-welcome.jpg`,
    caption: body,
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: OPEN_BUTTON },
  }).then(async (r) => {
    if (!r.ok) {
      await tg("sendMessage", { chat_id: ORANGE.communityId, text: body, parse_mode: "HTML", reply_markup: { inline_keyboard: OPEN_BUTTON } });
    }
  });
  await sb.from("orange_news").insert({ body });
}

async function sendPushBatch(sb: Db, key: string, slot: (typeof SLOTS)[number], dayIndex: number): Promise<"done" | "more" | "busy"> {
  const { data: job } = await sb.from("orange_jobs").select("*").eq("key", key).maybeSingle();
  if (!job || job.done) return "done";
  const { data: users } = await sb
    .from("orange_users")
    .select("tg_id, first_name")
    .gt("tg_id", job.cursor_id)
    .eq("started_bot", true)
    .eq("bot_blocked", false)
    .order("tg_id")
    .limit(BATCH);
  if (!users?.length) {
    await sb.from("orange_jobs").update({ done: true }).eq("key", key);
    return "done";
  }
  const last = Number(users[users.length - 1]!.tg_id);
  const { data: claimed } = await sb
    .from("orange_jobs")
    .update({ cursor_id: last, sent: job.sent + users.length })
    .eq("key", key)
    .eq("cursor_id", job.cursor_id)
    .select("key");
  if (!claimed?.length) return "busy";

  let giftIds = new Map<number, { id: string; amount: number }>();
  if (slot.push === "gift") {
    const rows = users.map((u) => ({ user_id: Number(u.tg_id), amount: 30 + Math.floor(Math.random() * 91) }));
    const { data: gifts } = await sb.from("orange_gifts").insert(rows).select("id, user_id, amount");
    giftIds = new Map((gifts ?? []).map((g) => [Number(g.user_id), { id: g.id, amount: Number(g.amount) }]));
  }

  await pool(users, 6, async (u) => {
    const uid = Number(u.tg_id);
    const name = u.first_name ?? "friend";
    let text: string;
    let buttons: InlineButton[][];
    if (slot.push === "gift") {
      const g = giftIds.get(uid);
      if (!g) return;
      text = giftText(name, g.amount);
      buttons = [[{ text: `🎁 Claim ${g.amount} ${ORANGE.coin.symbol}`, callback_data: `gift:${g.id}`, style: "success" }]];
    } else {
      const p = pushFor(slot.push, dayIndex);
      text = plainBold(p.text(name));
      buttons = OPEN_BUTTON;
    }
    const r = await tg("sendMessage", { chat_id: uid, text, parse_mode: "HTML", reply_markup: { inline_keyboard: buttons } });
    if (!r.ok && (r.error_code === 403 || r.error_code === 400)) {
      await sb.from("orange_users").update({ bot_blocked: true }).eq("tg_id", uid);
    }
  });
  return "more";
}

/** Runs whatever scheduled work is due, within a time budget. Safe to call often and concurrently. */
export async function runDueJobs(sb: Db, budgetMs: number): Promise<{ done: boolean }> {
  const start = Date.now();
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const dayIndex = Math.floor(now.getTime() / 86_400_000);
  const due = SLOTS.map((s, i) => ({ s, i })).filter(({ s }) => now.getUTCHours() >= s.hour);

  for (const { s, i } of due) {
    if (inPostPlan(now) && i !== 0) continue;
    if (await claimKey(sb, `news:${day}:${s.id}`, "news")) await postNews(sb, s, dayIndex, i);
  }

  let allDone = true;
  for (const { s } of due) {
    const key = `push:${day}:${s.id}`;
    await claimKey(sb, key, `push-${s.push}`);
    while (Date.now() - start < budgetMs) {
      const r = await sendPushBatch(sb, key, s, dayIndex);
      if (r === "done") break;
    }
    const { data: job } = await sb.from("orange_jobs").select("done").eq("key", key).maybeSingle();
    if (!job?.done) allDone = false;
    if (Date.now() - start >= budgetMs) break;
  }

  await settlePayments(sb).catch((e) => console.error("[orange] settle failed", e));
  return { done: allDone };
}

let lastLazyRun = 0;
/** Opportunistic trigger from live traffic, throttled per server instance. */
export async function maybeRunJobs(sb: Db) {
  if (Date.now() - lastLazyRun < 60_000) return;
  lastLazyRun = Date.now();
  await runDueJobs(sb, 2500).catch((e) => console.error("[orange] lazy jobs failed", e));
}
