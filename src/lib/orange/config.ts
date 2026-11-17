// Public, non-secret configuration shared by the mini app and the Orange server.
export const ORANGE = {
  appName: "Orange",
  botUsername: "sramaibot",
  appUrl: "https://orange-orbit-reward-hub.lovable.app",
  backendUrl: "https://project--3bdc468e-2d4b-45d1-8084-c70126a93fb6.lovable.app",
  communityId: "-1002616088306",
  communityUrl: "https://t.me/oraien",
  treasury: "UQAp1QxnLJ2z44IooUovvtVShw7hJBEdxCRV3RlbCYC3D8qj",
  payCurrency: "GRAM",
  coin: {
    symbol: "DOGS",
    name: "Dogs",
    jetton: "EQCvxJy4eG8hyHBFsZ7eePxrRsUQSFE_jpptRAYBmcG_DOGS",
    dyorUrl: "https://dyor.io/token/EQCvxJy4eG8hyHBFsZ7eePxrRsUQSFE_jpptRAYBmcG_DOGS",
  },
  minWithdraw: 10000,
  walletConfirmationTon: 0.05,
  monetagZone: "11951290",
  owners: ["eigiza", "torker"],
  scene: {
    plate:
      "https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/3ca5d10d-ea2f-4907-876f-33bde169469e.jpg",
    video:
      "https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/d2cb5bef-f92b-4e91-ae93-8dc6555e56ac.mp4",
    cards: [
      "https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/cd2d844f-ae3f-4fa9-8067-b077530b6e71.webp",
      "https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/48f5b97e-c27c-4afd-9427-eb35aebd1751.webp",
      "https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/cde5384e-ce4d-423f-925a-451b779066e0.webp",
    ],
  },
} as const;

export const refLink = (tgId: number | string) =>
  `https://t.me/${ORANGE.botUsername}?startapp=ref_${tgId}`;

/** Mirrors orange_session_hours() / orange_base_rate() in the database. */
export const MINING = { sessionHours: 6, baseRate: 10, boostMinutes: 60 } as const;

/** Open-source arcade games: DOGS per minute played, capped per round. */
export const ARCADE = { perMinute: 5, maxReward: 25, minSeconds: 45 } as const;
export const ARCADE_GAMES = ["2048", "hextris", "clumsy"] as const;
/** Lucky wheel prizes in DOGS, the server picks one by weight. */
export const WHEEL_PRIZES = [10, 20, 30, 50, 80, 120, 200, 400] as const;
export const WHEEL_WEIGHTS = [22, 22, 18, 14, 10, 7, 5, 2] as const;
