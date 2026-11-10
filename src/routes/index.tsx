import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Gift, Play, Zap } from "lucide-react";
import logo from "@/assets/orange-logo.png";
import { Button } from "@/components/ui/button";
import { Amount, Glass, Progress, SectionTitle } from "@/components/orange/bits";
import { DemoNotice } from "@/components/orange/DemoNotice";
import { fmt, fmtDuration, useLivePending, useMe, useRun } from "@/hooks/use-orange";
import { watchAd } from "@/lib/orange/ads";
import { call } from "@/lib/orange/api";
import { ORANGE } from "@/lib/orange/config";
import { openExternal } from "@/lib/orange/telegram";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Orange — mine DOGS every day" },
      { name: "description", content: "Start a mining session, boost it with a video and claim DOGS straight into your Orange balance." },
      { property: "og:title", content: "Orange — mine DOGS every day" },
      { property: "og:description", content: "Start a mining session, boost it and claim DOGS in Telegram." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MinePage,
});

const FARM = [
  { to: "/servers", title: "Servers", text: "Mine faster for 30 days", img: ORANGE.scene.cards[0] },
  { to: "/tasks", title: "Tasks & friends", text: "Big DOGS rewards", img: ORANGE.scene.cards[1] },
  { to: "/games", title: "Games", text: "Play between sessions", img: ORANGE.scene.cards[2] },
] as const;

function MinePage() {
  const { data: me, mode } = useMe();
  const live = useLivePending(me);
  const { run, busy } = useRun();
  const m = me?.mining;
  const effRate = (m?.rate ?? 0) * (live.boosted ? 2 : 1);

  const start = () => run("start", async () => call("mine.start", { adId: await watchAd("start") }), { success: () => "Mining started — see you in 6 hours!" });
  const boost = () => run("boost", async () => call("mine.boost", { adId: await watchAd("boost") }), { success: () => "Boost on: ×2 speed for 1 hour ⚡" });
  const claim = () =>
    run("claim", () => call<{ amount: number }>("mine.claim"), { success: (r) => `+${fmt(r.amount, 2)} DOGS added to your balance` });
  const claimGift = (id: string) =>
    run("gift", () => call<{ amount: number }>("gift.claim", { id }), { success: (r) => `🎁 +${fmt(r.amount)} DOGS` });

  return (
    <div>
      {mode === "demo" && <DemoNotice />}

      <section className="pt-2 text-center">
        <p className="font-display animate-rise text-[20px] leading-none text-foreground text-sky-shadow">YOUR BALANCE</p>
        <h1
          className="font-display animate-spring mt-2 text-[56px] leading-[0.95] text-foreground text-sky-shadow tabular-nums"
          style={{ animationDelay: "0.12s" }}
        >
          {me ? fmt(me.user.balance) : "—"}
        </h1>
        <p className="animate-rise mt-1 text-[15px] font-medium text-foreground text-soft-shadow" style={{ animationDelay: "0.25s" }}>
          {ORANGE.coin.symbol} · {fmt(effRate)} / hour {live.boosted && "· ⚡ ×2"}
        </p>
      </section>

      {me && me.gifts.length > 0 && (
        <Glass className="animate-rise mt-5 flex items-center gap-3 p-3 pl-4">
          <Gift className="h-6 w-6 shrink-0 text-sun" />
          <p className="flex-1 text-[15px] font-medium">A gift of {fmt(me.gifts[0]!.amount)} DOGS is waiting</p>
          <Button size="sm" onClick={() => claimGift(me.gifts[0]!.id)} disabled={!!busy}>
            Claim
          </Button>
        </Glass>
      )}

      <Glass className="animate-rise mt-5 p-5" >
        <div className="flex items-center gap-4">
          <img src={logo} alt="" width={384} height={384} className={`h-20 w-20 drop-shadow-lg ${m?.active && !live.ended ? "animate-bob" : ""}`} />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium uppercase tracking-wide text-muted-foreground">
              {!m?.active ? "Miner idle" : live.ended ? "Session complete" : "Mining now"}
            </p>
            <p className="mt-1 text-[28px] font-semibold leading-none tabular-nums">
              <Amount value={live.pending} digits={live.pending < 1000 ? 3 : 1} />
            </p>
            <p className="mt-1.5 text-[13px] text-muted-foreground">
              {m?.active && m.endsAt && !live.ended ? `${fmtDuration(m.endsAt - live.now)} left` : `${m?.sessionHours ?? 6}-hour sessions`}
            </p>
          </div>
        </div>
        <Progress value={m?.active ? live.progress : 0} className="mt-5" />

        <div className="mt-5 grid gap-2.5">
          {!m?.active && (
            <Button size="lg" onClick={start} disabled={!!busy} className="w-full">
              <Play className="fill-current" /> {busy === "start" ? "Loading video…" : "Watch & start mining"}
            </Button>
          )}
          {m?.active && live.ended && (
            <Button size="lg" variant="orange" onClick={claim} disabled={!!busy} className="w-full">
              Claim {fmt(live.pending, 2)} DOGS
            </Button>
          )}
          {m?.active && !live.ended && (
            <Button size="lg" variant="mint" onClick={boost} disabled={!!busy} className="w-full">
              <Zap className="fill-current" /> {busy === "boost" ? "Loading video…" : live.boosted ? "Add another boost hour" : "Boost ×2 for 1 hour"}
            </Button>
          )}
        </div>
      </Glass>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <MiniStat label="Base" value={`${fmt(m?.baseRate ?? 60)}/h`} />
        <MiniStat label="Servers" value={`+${fmt((me?.servers ?? []).reduce((s, x) => s + x.rate, 0))}/h`} />
        <MiniStat label="Friends" value={`${me?.user.refCount ?? 0}`} />
      </div>

      <SectionTitle
        action={
          <Link to="/tasks" className="flex items-center text-[15px] font-medium text-foreground text-soft-shadow">
            invite friends <ChevronRight className="h-4 w-4" />
          </Link>
        }
      >
        GROW YOUR FARM
      </SectionTitle>
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2">
        {FARM.map((c, i) => (
          <Link
            key={c.to}
            to={c.to}
            className="group animate-rise relative h-[168px] w-[230px] shrink-0 snap-start overflow-hidden rounded-[18px] shadow-card transition-transform hover:-translate-y-1"
            style={{ animationDelay: `${0.3 + i * 0.08}s` }}
          >
            <img src={c.img} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 to-transparent p-4 pt-10">
              <p className="font-display text-[22px] leading-none text-foreground">{c.title}</p>
              <p className="mt-1 text-[13px] text-foreground">{c.text}</p>
            </div>
            <Play className="absolute left-4 top-4 h-5 w-5 fill-current text-foreground" />
          </Link>
        ))}
      </div>

      <button
        onClick={() => openExternal(ORANGE.coin.dyorUrl)}
        className="glass-sage mt-5 flex w-full items-center justify-between rounded-full border border-border px-5 py-3 text-[15px] font-medium"
      >
        <span>DOGS on DYOR</span>
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass-sage rounded-2xl border border-border px-2 py-2.5 text-center">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-[15px] font-semibold">{value}</p>
    </div>
  );
}
