import { ORANGE } from "./config";
import { getInitData } from "./telegram";

export class OrangeError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

const MESSAGES: Record<string, string> = {
  unauthorized: "Open Orange from the Telegram bot to continue.",
  ad_required: "Please watch the full video first.",
  ad_cooldown: "Hold on a few seconds before the next video.",
  ad_daily_limit: "You've watched today's maximum videos. Come back tomorrow!",
  already_mining: "Your miner is already running.",
  session_running: "Your session is still running.",
  session_ended: "This session has ended — claim it first.",
  not_mining: "Start a mining session first.",
  already_claimed: "Already claimed.",
  not_completed: "Not completed yet — keep going!",
  not_joined: "Join the channel first, then tap Check.",
  task_not_found: "This task is no longer available.",
  gift_unavailable: "This gift was already claimed or expired.",
  game_daily_limit: "You've hit today's game limit. Back tomorrow!",
  session_invalid: "This round has expired. Start a new one.",
  too_fast: "Play at least 45 seconds to collect.",
  below_minimum: `Minimum withdrawal is ${ORANGE.minWithdraw.toLocaleString("en-US")} ${ORANGE.coin.symbol}.`,
  insufficient_balance: "Not enough balance.",
  pending_exists: "You already have a withdrawal in review.",
  invalid_address: "That TON wallet address doesn't look right.",
  wallet_confirmation_required: "Confirm this wallet with a one-time 0.05 TON service fee before withdrawing. Network fees are separate; requests still require review.",
  wallet_already_confirmed: "This wallet is already confirmed.",
  invalid_input: "Please check the details and try again.",
  forbidden: "You don't have access to this.",
  ad_unavailable: "No video available right now — try again in a moment.",
  demo: "Open Orange inside Telegram to play.",
};

export const errorMessage = (e: unknown) => {
  const code = e instanceof OrangeError ? e.code : "server_error";
  return MESSAGES[code] ?? "Something went wrong. Please try again.";
};

function apiBase() {
  if (typeof window === "undefined") return ORANGE.backendUrl;
  const h = window.location.hostname;
  const sameOrigin = h === "localhost" || h.endsWith(".lovable.app") || h.endsWith(".lovableproject.com");
  return sameOrigin ? "" : ORANGE.backendUrl;
}

export async function call<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  const initData = getInitData();
  if (!initData) throw new OrangeError("demo");
  const res = await fetch(`${apiBase()}/api/public/orange/app`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-telegram-init-data": initData },
    body: JSON.stringify({ action, params }),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: string };
  if (!res.ok || json.error) throw new OrangeError(json.error ?? `http_${res.status}`);
  return json.data as T;
}
