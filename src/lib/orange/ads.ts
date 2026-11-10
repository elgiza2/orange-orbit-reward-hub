import { call, OrangeError } from "./api";
import { ORANGE } from "./config";

type AdPurpose = "start" | "boost" | "game" | "task";

/** Plays a Monetag rewarded video, then records it on the server. Resolves with the ad id. */
export async function watchAd(purpose: AdPurpose): Promise<number> {
  const fnName = `show_${ORANGE.monetagZone}`;
  const show = (window as unknown as Record<string, undefined | (() => Promise<unknown>)>)[fnName];
  if (typeof show === "function") {
    try {
      await show();
    } catch {
      throw new OrangeError("ad_unavailable");
    }
  } else if (!import.meta.env.DEV) {
    throw new OrangeError("ad_unavailable");
  }
  const { adId } = await call<{ adId: number }>("ad.record", { purpose });
  return adId;
}

let inAppStarted = false;
/** Turns on Monetag's automatic in-app interstitials (capped so they never flood the user). */
export function startInAppAds() {
  if (inAppStarted || typeof window === "undefined") return;
  const fn = (window as unknown as Record<string, undefined | ((o: unknown) => Promise<unknown>)>)[`show_${ORANGE.monetagZone}`];
  if (typeof fn !== "function") {
    setTimeout(startInAppAds, 3000);
    return;
  }
  inAppStarted = true;
  fn({ type: "inApp", inAppSettings: { frequency: 3, capping: 0.15, interval: 60, timeout: 8, everyPage: false } }).catch(() => {});
}
