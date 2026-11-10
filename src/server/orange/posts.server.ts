/** Hand-written community posts for the next 10 days, three per day (UTC date → slot posts). No emoji; jobs wrap them in bold. */
const DAYS: string[][] = [
  [
    "Good morning, Orange miners\n\nA new day means a new mining session. Open the app, watch one short video and your miner runs for the next 6 hours.",
    "Tip of the day\n\nServers add speed to every session for 30 days. Even the smallest Seed Node keeps working while you sleep.",
    "Invite one friend tonight\n\nYou get 300 DOGS for every friend who joins, plus 10% of everything they mine. Share your link from the Tasks page.",
  ],
  [
    "New games are live\n\n2048, Hextris and Clumsy Bird are now inside Orange. Play a round, collect DOGS, and double your win with one video.",
    "Your daily check-in is waiting\n\nCheck in seven days in a row and the reward keeps climbing. Do not break the streak.",
    "Night shift\n\nBefore you sleep, restart your mining session so it runs until morning. Six hours of DOGS with one tap.",
  ],
  [
    "Mining is simple\n\nStart a session, let it run, claim and restart. Consistency beats everything in Orange.",
    "Boost hour\n\nWatch one video during a session and your speed doubles for a full hour. Stack it when you have a minute.",
    "Friends mine for you\n\nEvery friend you invite adds 10% of their mining to your balance, forever. Build your team today.",
  ],
  [
    "Pick your server\n\nFrom Seed Node to Sunpeak Core, each server adds extra DOGS per hour for 30 days. Payment confirms automatically.",
    "Lucky Wheel\n\nOne spin, up to 400 DOGS. Try your luck between mining sessions.",
    "Tasks pay\n\nNew tasks are added regularly. Finish them in a few taps and grow your balance faster.",
  ],
  [
    "Weekend energy\n\nThe best time to play games and invite friends. Every round and every friend adds up.",
    "Hextris challenge\n\nHow long can you last? The longer you play, the more DOGS you collect, up to 25 per round.",
    "Restart reminder\n\nIf your session ended, your miner is waiting. Open Orange and start again.",
  ],
  [
    "Withdraw to your wallet\n\nDOGS go straight to your TON wallet from the Wallet page. Mine, collect, withdraw.",
    "Small steps every day\n\nA few sessions, one game, one check-in. That is how balances grow in Orange.",
    "Share Orange\n\nPost your invite link in your groups and earn 300 DOGS for every new miner.",
  ],
  [
    "Fresh start\n\nNew week, new goals. Keep your miner running around the clock this week.",
    "2048 tip\n\nKeep your biggest tile in one corner and build around it. Play longer, earn more.",
    "Daily gift\n\nWatch the bot chat for your daily gift. One tap and it lands in your balance.",
  ],
  [
    "Speed up\n\nServers, video boosts and friends all stack together. Use all three for the fastest mining.",
    "Clumsy Bird\n\nTap, fly, survive. Every minute in the air pays DOGS.",
    "Check your team\n\nSee how many friends you invited and how much they earned you on the Tasks page.",
  ],
  [
    "Halfway through the week\n\nDo not forget your check-in streak and your mining session today.",
    "Double your wins\n\nAfter every game round you can watch one video to double the reward. Do not skip it.",
    "Grow together\n\nThe more friends mine, the more you earn. Invite your circle to Orange.",
  ],
  [
    "Ten days of Orange\n\nThank you for mining with us. Keep your sessions running and your streak alive.",
    "New tasks are coming\n\nKeep an eye on the Tasks page for fresh ways to earn DOGS.",
    "Tonight's move\n\nRestart your miner, spin the wheel and invite one friend. See you tomorrow.",
  ],
];

const START = Date.UTC(2026, 10, 11); // 11 Nov 2026

/** Returns the scheduled post for a UTC day and slot, or null outside the 10-day plan. */
const dayOf = (now: Date) => Math.floor((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - START) / 86_400_000);

/** During the 10-day plan the channel gets exactly one post per day (first slot). */
export function inPostPlan(now: Date): boolean {
  const d = dayOf(now);
  return d >= 0 && d < DAYS.length;
}

export function scheduledPost(now: Date, slotIndex: number): string | null {
  if (slotIndex !== 0) return null;
  return DAYS[dayOf(now)]?.[0] ?? null;
}
