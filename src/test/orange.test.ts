import { createHmac } from "crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ORANGE, MINING } from "@/lib/orange/config";
import { commentPayload } from "@/lib/orange/ton-pay";
import { verifyInitData } from "@/server/orange/telegram.server";

const TOKEN = "123456:TEST-token";

function sign(user: object, authDate = Math.floor(Date.now() / 1000)) {
  const params = new URLSearchParams({ auth_date: String(authDate), user: JSON.stringify(user) });
  const dcs = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(TOKEN).digest();
  params.set("hash", createHmac("sha256", secret).update(dcs).digest("hex"));
  return params.toString();
}

describe("Orange rules", () => {
  const prev = process.env["TELEGRAM_BOT_TOKEN"];
  beforeAll(() => {
    process.env["TELEGRAM_BOT_TOKEN"] = TOKEN;
  });
  afterAll(() => {
    process.env["TELEGRAM_BOT_TOKEN"] = prev;
  });

  it("accepts Telegram data signed with the bot token", async () => {
    const r = await verifyInitData(sign({ id: 42, username: "eigiza" }));
    expect(r?.user.id).toBe(42);
  });

  it("rejects tampered Telegram data", async () => {
    const data = sign({ id: 42 }).replace("42", "43");
    expect(await verifyInitData(data)).toBeNull();
  });

  it("rejects Telegram data older than 7 days", async () => {
    const old = Math.floor(Date.now() / 1000) - 8 * 86400;
    expect(await verifyInitData(sign({ id: 42 }, old))).toBeNull();
  });

  it("only @eigiza and @torker are owners", () => {
    expect([...ORANGE.owners]).toEqual(["eigiza", "torker"]);
  });

  it("mines DOGS in 6-hour sessions and pays to the treasury wallet", () => {
    expect(ORANGE.coin.symbol).toBe("DOGS");
    expect(MINING.sessionHours).toBe(6);
    expect(MINING.baseRate).toBe(10);
    expect(ORANGE.treasury).toBe("UQAp1QxnLJ2z44IooUovvtVShw7hJBEdxCRV3RlbCYC3D8qj");
  });

  it("builds the same payment comment wallets expect", () => {
    expect(commentPayload("orange-abc123")).toBe("te6cckEBAQEAEwAAIgAAAABvcmFuZ2UtYWJjMTIzmuidaw==");
  });

  it("charges exactly 0.05 native TON for wallet confirmation", () => {
    expect(ORANGE.walletConfirmationTon).toBe(0.05);
    expect(Math.round(ORANGE.walletConfirmationTon * 1e9)).toBe(50_000_000);
  });

  it("opens the application on Lovable rather than Vercel", () => {
    expect(ORANGE.appUrl).toBe("https://orange-orbit-reward-hub.lovable.app");
  });
});
