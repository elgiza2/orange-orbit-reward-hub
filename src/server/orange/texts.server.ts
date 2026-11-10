import { ORANGE, refLink, MINING } from "@/lib/orange/config";
import { esc, type InlineButton } from "./telegram.server";

const coin = ORANGE.coin.symbol;
export const openApp = (text = "🍊 Open Orange", path = "/"): InlineButton => ({
  text,
  web_app: { url: `${ORANGE.appUrl}${path}` },
  style: "success",
});

const em = (id: string, fallback: string) => `<tg-emoji emoji-id="${id}">${fallback}</tg-emoji>`;

export function welcomeText(name: string) {
  return [
    `${em("6008118472066732010", "🔥")} <b>Welcome to Orange, ${esc(name)}</b>`,
    ``,
    `<b>Mine real ${coin} every day — right here in Telegram.</b>`,
    ``,
    `${em("5992430854909989581", "🪙")} <b>Mine</b> — one tap, ${MINING.sessionHours} hours of mining`,
    `${em("5843553939672274145", "⚡️")} <b>Boost</b> — servers, videos, tasks and games`,
    `${em("5942877472163892475", "👥")} <b>Invite</b> — 10% of what friends mine`,
    `${em("5769403330761593044", "👛")} <b>Withdraw</b> — straight to your TON wallet`,
  ].join("\n");
}

export function welcomeKeyboard(tgId: number): InlineButton[][] {
  const share = `https://t.me/share/url?url=${encodeURIComponent(refLink(tgId))}&text=${encodeURIComponent(`Mine ${coin} with me on Orange!`)}`;
  return [
    [{ ...openApp("Start mining"), icon_custom_emoji_id: "5843553939672274145" }],
    [
      { text: "Invite friends", url: share, style: "primary", icon_custom_emoji_id: "5942877472163892475" },
      { text: "Community", url: ORANGE.communityUrl, style: "primary", icon_custom_emoji_id: "5771695636411847302" },
    ],
    [{ text: "Daily gift & tasks", web_app: { url: `${ORANGE.appUrl}/tasks` }, style: "danger", icon_custom_emoji_id: "6032937473162614352" }],
  ];
}

type Push = { text: (name: string) => string; buttons: InlineButton[][] };

const MINE_PUSHES: Push[] = [
  {
    text: (n) => `⛏ <b>${esc(n)}, your miner is waiting!</b>\n\n<b>Start a new session now and keep the ${coin} flowing.</b>`,
    buttons: [[openApp("⛏ Restart mining")]],
  },
  {
    text: (n) => `⚡ <b>Double speed is one video away, ${esc(n)}.</b>\n\n<b>Boost your session ×2 for a full hour.</b>`,
    buttons: [[openApp("⚡ Boost now")]],
  },
  {
    text: () => `🌤 <b>Fresh day, fresh ${coin}.</b>\n\n<b>Claim what you mined and start the next round.</b>`,
    buttons: [[openApp("🍊 Claim & mine")]],
  },
];

const PLAY_PUSHES: Push[] = [
  {
    text: () => `🎮 <b>2048, Hextris & Clumsy Bird are live!</b>\n\n<b>Play a round and collect ${coin} — double it with one video.</b>`,
    buttons: [[openApp("🎮 Play now", "/games")]],
  },
  {
    text: () => `🎡 <b>The Lucky Wheel is spinning.</b>\n\n<b>Up to 400 ${coin} on a single spin. Feeling lucky?</b>`,
    buttons: [[openApp("🎡 Spin the wheel", "/games")]],
  },
  {
    text: (n) => `✅ <b>New tasks just landed, ${esc(n)}.</b>\n\n<b>Finish them and stack bonus ${coin}.</b>`,
    buttons: [[openApp("✅ Open tasks", "/tasks")]],
  },
  {
    text: () => `👥 <b>Bring a friend, earn forever.</b>\n\n<b>You get 300 ${coin} per friend plus 10% of their mining.</b>`,
    buttons: [[openApp("👥 Invite friends", "/tasks")]],
  },
];

export function pushFor(kind: "mine" | "play", dayIndex: number): Push {
  const list = kind === "mine" ? MINE_PUSHES : PLAY_PUSHES;
  return list[dayIndex % list.length] as Push;
}

export function giftText(name: string, amount: number) {
  return [
    `🎁 <b>A gift just arrived, ${esc(name)}!</b>`,
    ``,
    `<b>${amount.toLocaleString("en-US")} ${coin}</b> is waiting for you.`,
    `<b>Tap the button to drop it straight into your balance.</b>`,
    ``,
    `<i>Expires in 24 hours.</i>`,
  ].join("\n");
}

export const FALLBACK_NEWS: string[] = [
  `🍊 <b>Orange tip of the day</b>\n\nStart every session with a quick video and keep your miner running around the clock. Six hours on, one tap to restart — consistency beats everything.\n\n<b>Open Orange and keep mining ${coin} 👇</b>`,
  `⚡ <b>Boost hour</b>\n\nWatch one short video during a session and your speed doubles for a full hour. Stack them through the day and watch your balance climb.\n\n<b>Boost your miner now 👇</b>`,
  `🎮 <b>Game time</b>\n\n2048, Hextris, Clumsy Bird and the Lucky Wheel are live. A few rounds between sessions add up fast.\n\n<b>Play and earn ${coin} 👇</b>`,
  `👥 <b>Your squad pays you</b>\n\nEvery friend you invite brings 300 ${coin} instantly and 10% of everything they mine — forever.\n\n<b>Grab your invite link in the app 👇</b>`,
  `🖥 <b>Servers = speed</b>\n\nAdd a server to your farm and every session mines faster for 30 days. Pick the size that fits you.\n\n<b>See all servers 👇</b>`,
  `✅ <b>Tasks refreshed</b>\n\nNew video and invite milestones are waiting with big ${coin} rewards. Check what you can claim today.\n\n<b>Open tasks 👇</b>`,
];
