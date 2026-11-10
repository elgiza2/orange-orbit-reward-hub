// Telegram Bot API helpers for the Orange bot. Server-only.
export type TgResult<T = unknown> = {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
};

function botToken(): string {
  const token = process.env["TELEGRAM_BOT_TOKEN"];
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  return token;
}

export async function tg<T = unknown>(method: string, body: Record<string, unknown> = {}): Promise<TgResult<T>> {
  const res = await fetch(`https://api.telegram.org/bot${botToken()}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }))) as TgResult<T>;
  if (!json.ok) console.error(`[orange] telegram ${method} failed [${json.error_code}]: ${json.description}`);
  return json;
}

const enc = new TextEncoder();

async function hmac(key: Uint8Array, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}

const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function sha256Hex(text: string) {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text))));
}

/** Secret Telegram sends back in X-Telegram-Bot-Api-Secret-Token for our webhook. */
export async function webhookSecret() {
  return (await sha256Hex(`orange-webhook:${botToken()}`)).slice(0, 64);
}

export type TgWebUser = {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
};

/** Verifies Telegram Mini App initData; returns the signed user or null. */
export async function verifyInitData(initData: string): Promise<{ user: TgWebUser; startParam: string | null } | null> {
  if (!initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secret = await hmac(enc.encode("WebAppData"), botToken());
  const expected = toHex(await hmac(secret, dataCheck));
  if (!safeEqual(expected, hash)) return null;
  const authDate = Number(params.get("auth_date") ?? 0);
  if (!authDate || Date.now() / 1000 - authDate > 7 * 24 * 3600) return null;
  try {
    const user = JSON.parse(params.get("user") ?? "null") as TgWebUser | null;
    if (!user?.id) return null;
    return { user, startParam: params.get("start_param") };
  } catch {
    return null;
  }
}

export type InlineButton = {
  text: string;
  url?: string;
  callback_data?: string;
  web_app?: { url: string };
  style?: "primary" | "success" | "danger";
  icon_custom_emoji_id?: string;
};

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
