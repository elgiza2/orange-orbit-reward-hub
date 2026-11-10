import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Play, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Glass, PageHeading } from "@/components/orange/bits";
import { DemoNotice } from "@/components/orange/DemoNotice";
import { LuckyWheel } from "@/components/orange/LuckyWheel";
import { fmt, useMe, useRun } from "@/hooks/use-orange";
import { watchAd } from "@/lib/orange/ads";
import { call, errorMessage } from "@/lib/orange/api";
import { ARCADE, ORANGE, WHEEL_PRIZES } from "@/lib/orange/config";
import { haptic } from "@/lib/orange/telegram";

export const Route = createFileRoute("/games")({
  head: () => ({
    meta: [
      { title: "Games — Orange" },
      { name: "description", content: "Play 2048, Hextris, Clumsy Bird and the Lucky Wheel to earn extra DOGS in Orange." },
      { property: "og:title", content: "Games — Orange" },
      { property: "og:description", content: "Play classic open-source games and earn DOGS." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GamesPage,
});

type GameId = "2048" | "hextris" | "clumsy" | "wheel";
type Stage =
  | { game: GameId; sessionId: string; startedAt: number }
  | { game: GameId; sessionId: string; result: number; doubled: boolean }
  | null;

const GAMES: { id: GameId; title: string; text: string; img: string }[] = [
  { id: "2048", title: "2048", text: "Slide tiles, merge numbers, reach 2048.", img: ORANGE.scene.cards[0] },
  { id: "hextris", title: "Hextris", text: "Fast hexagon puzzle — match the colors.", img: ORANGE.scene.cards[1] },
  { id: "clumsy", title: "Clumsy Bird", text: "Tap to fly through the pipes.", img: ORANGE.scene.cards[2] },
  { id: "wheel", title: "Lucky Wheel", text: `One spin, up to ${WHEEL_PRIZES[WHEEL_PRIZES.length - 1]} DOGS.`, img: ORANGE.scene.plate },
];
const titleOf = (id: GameId) => GAMES.find((g) => g.id === id)?.title ?? "";

function GamesPage() {
  const { data: me, mode } = useMe();
  const { run, busy } = useRun();
  const qc = useQueryClient();
  const [stage, setStage] = useState<Stage>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!stage || !("startedAt" in stage)) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [stage]);

  const play = (game: GameId) =>
    run(`play-${game}`, async () => {
      const adId = await watchAd("game");
      return call<{ sessionId: string }>("game.start", { game, adId });
    }, { refresh: false }).then((r) => {
      if (r) {
        setNow(Date.now());
        setStage({ game, sessionId: r.sessionId, startedAt: Date.now() });
      }
    });

  const collect = () =>
    stage && "startedAt" in stage &&
    run("collect", () => call<{ reward: number }>("game.finish", { sessionId: stage.sessionId })).then(
      (r) => r && setStage({ game: stage.game, sessionId: stage.sessionId, result: r.reward, doubled: false }),
    );

  const double = () =>
    stage && "result" in stage &&
    run("double", async () => call<{ extra: number }>("game.double", { sessionId: stage.sessionId, adId: await watchAd("game") }), {
      success: (r) => `Doubled! +${fmt(r.extra)} DOGS`,
    }).then((r) => r && setStage({ ...stage, result: stage.result * 2, doubled: true }));

  const spin = async () => {
    if (!stage) return null;
    try {
      return await call<{ index: number; reward: number }>("game.spin", { sessionId: stage.sessionId });
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    }
  };

  const elapsed = stage && "startedAt" in stage ? Math.max(0, (now - stage.startedAt) / 1000) : 0;
  const earned = Math.min(ARCADE.maxReward, Math.floor((elapsed / 60) * ARCADE.perMinute));

  return (
    <div>
      {mode === "demo" && <DemoNotice />}
      <PageHeading kicker="PLAY & EARN" title="GAMES" sub="Every round starts with a short video. Double any win with one more." />

      <div className="grid grid-cols-2 gap-3">
        {GAMES.map((g, i) => (
          <button
            key={g.id}
            onClick={() => play(g.id)}
            disabled={!!busy}
            className="animate-rise relative h-[200px] overflow-hidden rounded-[22px] text-left shadow-card transition-transform active:scale-[0.98]"
            style={{ animationDelay: `${i * 0.08}s` }}
          >
            <img src={g.img} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/15 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-3">
              <p className="font-display text-[22px] leading-none text-foreground">{g.title}</p>
              <p className="mt-1 text-[12px] leading-snug text-foreground">{g.text}</p>
              <span className="mt-2 inline-flex h-8 items-center gap-1 rounded-full bg-primary px-3 text-[13px] font-semibold text-primary-foreground">
                <Play className="h-3.5 w-3.5 fill-current" /> {busy === `play-${g.id}` ? "Video…" : "Play"}
              </span>
            </div>
          </button>
        ))}
      </div>
      <Glass className="mt-4 px-4 py-3 text-center text-[14px]">
        Arcade pays <b>{ARCADE.perMinute} DOGS/min</b> (up to {ARCADE.maxReward} per round) · Played today: <b>{me?.user.gamesToday ?? 0}</b>/30
      </Glass>
      <p className="mt-3 px-2 text-center text-[11px] text-foreground text-soft-shadow">
        2048 (MIT) by Gabriele Cirulli · Hextris (GPLv3) · Clumsy Bird (GPLv3) by Ellison Leão
      </p>

      {stage && (
        <div className="fixed inset-0 z-50 flex flex-col">
          <div className="absolute inset-0 bg-ink/45 backdrop-blur-md" />
          <div className="relative flex items-center justify-between gap-2 px-3 pb-2 pt-[max(env(safe-area-inset-top),12px)]">
            <p className="font-display text-[22px] text-foreground text-sky-shadow">{titleOf(stage.game)}</p>
            {"startedAt" in stage && stage.game !== "wheel" ? (
              <Button size="sm" variant="orange" onClick={collect} disabled={elapsed < ARCADE.minSeconds || !!busy}>
                {elapsed < ARCADE.minSeconds ? `${Math.ceil(ARCADE.minSeconds - elapsed)}s` : `Collect ${earned} DOGS`}
              </Button>
            ) : "result" in stage ? (
              <button onClick={() => setStage(null)} className="glass-sage flex h-10 w-10 items-center justify-center rounded-full" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            ) : null}
          </div>
          <div className="relative flex flex-1 items-center justify-center overflow-hidden">
            {"result" in stage ? (
              <Glass strong className="animate-spring mx-6 w-full max-w-sm p-7 text-center">
                <p className="font-display text-[22px]">YOU WON</p>
                <p className="font-display mt-2 text-[56px] leading-none text-sun text-sky-shadow">+{fmt(stage.result)}</p>
                <p className="mt-1 font-medium">DOGS</p>
                <div className="mt-6 grid gap-2">
                  {!stage.doubled && stage.result > 0 && (
                    <Button size="lg" variant="orange" onClick={double} disabled={!!busy}>
                      <Play className="fill-current" /> Watch video · double it
                    </Button>
                  )}
                  <Button size="lg" onClick={() => play(stage.game)} disabled={!!busy}>
                    <Play className="fill-current" /> Play again
                  </Button>
                  <Button variant="sage" onClick={() => setStage(null)}>Back to games</Button>
                </div>
              </Glass>
            ) : stage.game === "wheel" ? (
              <LuckyWheel
                spin={spin}
                onDone={(reward) => {
                  haptic("success");
                  setStage({ game: "wheel", sessionId: stage.sessionId, result: reward, doubled: false });
                  qc.invalidateQueries({ queryKey: ["orange"] });
                }}
              />
            ) : (
              <iframe
                title={titleOf(stage.game)}
                src={`/games/${stage.game}/index.html`}
                className="h-full w-full border-0 bg-background"
                allow="autoplay; fullscreen"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
