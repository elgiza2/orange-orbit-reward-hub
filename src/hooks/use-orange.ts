import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { call, errorMessage } from "@/lib/orange/api";
import { MINING, refLink } from "@/lib/orange/config";
import { getInitData, haptic, webApp } from "@/lib/orange/telegram";

export type Me = {
  serverNow: number;
  user: {
    id: number;
    firstName: string | null;
    username: string | null;
    photoUrl: string | null;
    balance: number;
    totalMined: number;
    refCount: number;
    refEarned: number;
    adsTotal: number;
    adsToday: number;
    dailyStreak: number;
    dailyClaimedToday: boolean;
    gamesToday: number;
    confirmedWallets: string[];
  };
  mining: {
    active: boolean;
    startedAt: number | null;
    endsAt: number | null;
    lastTick: number | null;
    pending: number;
    rate: number;
    boostUntil: number | null;
    sessionHours: number;
    baseRate: number;
  };
  servers: { id: string; rate: number; expiresAt: string }[];
  gifts: { id: string; amount: number; expiresAt: string }[];
  role: "owner" | "tasks" | null;
  refLink: string;
};

function demoMe(): Me {
  const now = Date.now();
  const startedAt = now - 2.4 * 3600_000;
  return {
    serverNow: now,
    user: {
      id: 0,
      firstName: "Friend",
      username: null,
      photoUrl: null,
      balance: 12840,
      totalMined: 15420,
      refCount: 3,
      refEarned: 1260,
      adsTotal: 7,
      adsToday: 2,
      dailyStreak: 2,
      dailyClaimedToday: false,
      gamesToday: 1,
      confirmedWallets: [],
    },
    mining: {
      active: true,
      startedAt,
      endsAt: startedAt + MINING.sessionHours * 3600_000,
      lastTick: startedAt,
      pending: 0,
      rate: 110,
      boostUntil: null,
      sessionHours: MINING.sessionHours,
      baseRate: MINING.baseRate,
    },
    servers: [{ id: "sprout", rate: 100, expiresAt: new Date(now + 20 * 86_400_000).toISOString() }],
    gifts: [],
    role: null,
    refLink: refLink(0),
  };
}

/** Waits briefly for the Telegram SDK script, then reports whether we run inside Telegram. */
export function useTelegramMode(): "loading" | "live" | "demo" {
  const hydrated = useHydrated();
  const [mode, setMode] = useState<"loading" | "live" | "demo">("loading");
  useEffect(() => {
    if (!hydrated) return;
    let tries = 0;
    const check = () => {
      if (getInitData()) return setMode("live");
      if (webApp() || tries++ > 15) return setMode(getInitData() ? "live" : "demo");
      setTimeout(check, 100);
    };
    check();
  }, [hydrated]);
  return mode;
}

export function useMe() {
  const mode = useTelegramMode();
  const query = useQuery({
    queryKey: ["orange", "me", mode],
    queryFn: async () => (mode === "live" ? call<Me>("me") : demoMe()),
    enabled: mode !== "loading",
    refetchInterval: mode === "live" ? 60_000 : false,
    staleTime: 15_000,
  });
  return { ...query, mode };
}

export function useOrangeQuery<T>(action: string, demo: () => T, params: Record<string, unknown> = {}) {
  const mode = useTelegramMode();
  return useQuery({
    queryKey: ["orange", action, mode, params],
    queryFn: async () => (mode === "live" ? call<T>(action, params) : demo()),
    enabled: mode !== "loading",
    staleTime: 20_000,
  });
}

/** Runs an action with haptics, friendly error toasts and a refresh of the user's state. */
export function useRun() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(
    async <T,>(key: string, fn: () => Promise<T>, opts: { success?: (r: T) => string | null; refresh?: boolean } = {}) => {
      if (busy) return null;
      setBusy(key);
      haptic("medium");
      try {
        const r = await fn();
        haptic("success");
        const msg = opts.success?.(r);
        if (msg) toast.success(msg);
        if (opts.refresh !== false) await qc.invalidateQueries({ queryKey: ["orange"] });
        return r;
      } catch (e) {
        haptic("error");
        toast.error(errorMessage(e));
        return null;
      } finally {
        setBusy(null);
      }
    },
    [busy, qc],
  );
  return { run, busy };
}

/** Client-side estimate of the session's mined amount, ticking every second. */
export function useLivePending(me: Me | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!me?.mining.active || !me.mining.endsAt || !me.mining.lastTick) {
    return { pending: me?.mining.pending ?? 0, now, ended: false, progress: 0, boosted: false };
  }
  const offset = me.serverNow - Date.now();
  const n = now + offset;
  const { lastTick, endsAt, startedAt, rate, boostUntil, pending } = me.mining;
  const tEnd = Math.min(n, endsAt);
  const secs = Math.max(0, (tEnd - lastTick) / 1000);
  const bsecs = boostUntil ? Math.max(0, (Math.min(tEnd, boostUntil) - lastTick) / 1000) : 0;
  return {
    pending: pending + (rate * (secs + bsecs)) / 3600,
    now: n,
    ended: n >= endsAt,
    progress: startedAt ? Math.min(1, (n - startedAt) / (endsAt - startedAt)) : 0,
    boosted: !!boostUntil && boostUntil > n,
  };
}

export const fmt = (n: number, digits = 0) =>
  n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });

export function fmtDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}
