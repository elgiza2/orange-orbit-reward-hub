// Thin, browser-only wrappers around Telegram's Mini App SDK. Call from effects/handlers only.
type HapticStyle = "light" | "medium" | "heavy" | "rigid" | "soft";

type WebApp = {
  initData: string;
  initDataUnsafe?: { user?: { id: number; first_name?: string; username?: string; photo_url?: string } };
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  disableVerticalSwipes?: () => void;
  requestFullscreen?: () => void;
  isVersionAtLeast?: (v: string) => boolean;
  contentSafeAreaInset?: { top: number };
  safeAreaInset?: { top: number };
  openLink: (url: string) => void;
  openTelegramLink: (url: string) => void;
  HapticFeedback?: {
    impactOccurred: (s: HapticStyle) => void;
    notificationOccurred: (t: "success" | "error" | "warning") => void;
  };
};

export function webApp(): WebApp | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { Telegram?: { WebApp?: WebApp } }).Telegram?.WebApp ?? null;
}

export function getInitData(): string {
  return webApp()?.initData ?? "";
}

export function bootTelegram() {
  const app = webApp();
  if (!app) return;
  app.ready();
  app.expand();
  app.disableVerticalSwipes?.();
  try {
    if (app.isVersionAtLeast?.("8.0")) app.requestFullscreen?.();
  } catch {
    /* desktop clients may refuse fullscreen */
  }
  const setTop = () =>
    document.documentElement.style.setProperty("--tg-top", `${(app.safeAreaInset?.top ?? 0) + (app.contentSafeAreaInset?.top ?? 0)}px`);
  setTop();
  setTimeout(setTop, 600);
  try {
    app.setHeaderColor?.("#5f9ad6");
    app.setBackgroundColor?.("#5f9ad6");
  } catch {
    /* older clients */
  }
}

export function haptic(kind: HapticStyle | "success" | "error" = "light") {
  const h = webApp()?.HapticFeedback;
  if (!h) return;
  if (kind === "success" || kind === "error") h.notificationOccurred(kind);
  else h.impactOccurred(kind);
}

export function openExternal(url: string) {
  const app = webApp();
  if (url.startsWith("https://t.me/")) {
    if (app) return app.openTelegramLink(url);
  } else if (app) return app.openLink(url);
  window.open(url, "_blank", "noopener");
}
