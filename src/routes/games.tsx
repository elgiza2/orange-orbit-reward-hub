import { createFileRoute } from "@tanstack/react-router";
import { Play, X } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Glass, PageHeading } from "@/components/orange/bits";
import { CatchGame } from "@/components/orange/CatchGame";
import { DemoNotice } from "@/components/orange/DemoNotice";
import { LuckyWheel } from "@/components/orange/LuckyWheel";
import { fmt, useMe, useRun } from "@/hooks/use-orange";
import { watchAd } from "@/lib/orange/ads";
import { call, errorMessage } from "@/lib/orange/api";
import { CATCH_GAME, ORANGE, WHEEL_PRIZES } from "@/lib/orange/config";
import { haptic } from "@/lib/orange/telegram";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/games")({
  head: () => ({
    meta: [
      { title: "Games — Orange" },
      { name: "description", content: "Play Orange Catch and the Lucky Wheel to win extra DOGS between mining sessions." },
      { property: "og:title", content: "Games — Orange" },
      { property: "og:description", content: "Catch oranges and spin the wheel for DOGS." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GamesPage,
});

type Game = "catch" | "wheel";
type Stage = { game: Game; sessionId: string } | { game: Game; result: number } | null;

const GAMES = [
  {
    id: "catch" as const,
    title: "Orange Catch",
    text: `Tap falling oranges for ${CATCH_GAME.seconds}s — ${CATCH_GAME.perOrange} DOGS each.`,
    img: ORANGE.scene.cards[0],
  },
  {
    id: "wheel" as const,
    title: "Lucky Wheel",
    text: `One spin, up to ${WHEEL_PRIZES[WHEEL_PRIZES.length - 1]} DOGS.`,
    img: ORANGE.scene.cards[2],
  },
];

function GamesPage() {
  const { data: me, mode } = useMe();
  const { run, busy } = useRun();
  const qc = useQueryClient();
  const [stage, setStage] = useState<Stage>(null);

  const play = (game: Game) =>
    run(`play-${game}`, async () => {
      const adId = await watchAd("game");
      return call<{ sessionId: string }>("game.start", { game, adId });
    }, { refresh: false }).then((r) => r && setStage({ game, sessionId: r.sessionId }));

  const finishCatch = useCallback(
    async (score: number) => {
      if (!stage || !("sessionId" in stage)) return;
      try {
        const r = await call<{ reward: number }>("game.finish", { sessionId: stage.sessionId, score });
        haptic("success");
        setStage({ game: "catch", result: r.reward });
        qc.invalidateQueries({ queryKey: ["orange"] });
      } catch (e) {
        toast.error(errorMessage(e));
        setStage(null);
      }
    },
    [stage, qc],
  );

  const spin = async () => {
    if (!stage || !("sessionId" in stage)) return null;
    try {
      return await call<{ index: number; reward: number }>("game.spin", { sessionId: stage.sessionId });
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    }
  };

  return (
    <div>
      {mode === "demo" && <DemoNotice />}
      <PageHeading kicker="PLAY & EARN" title="GAMES" sub="Every round starts with a short video." />

      <div className="grid gap-4">
        {GAMES.map((g, i) => (
          <div key={g.id} className="animate-rise relative h-[210px] overflow-hidden rounded-[22px] shadow-card" style={{ animationDelay: `${i * 0.1}s` }}>
            <img src={g.img} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/75 via-ink/10 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
              <div>
                <p className="font-display text-[28px] leading-none text-foreground">{g.title}</p>
                <p className="mt-1.5 max-w-[200px] text-[13px] leading-snug text-foreground">{g.text}</p>
              </div>
              <Button onClick={() => play(g.id)} disabled={!!busy}>
                <Play className="fill-current" /> {busy === `play-${g.id}` ? "Video…" : "Play"}
              </Button>
            </div>
          </div>
        ))}
      </div>
      <Glass className="mt-4 px-4 py-3 text-center text-[14px]">
        Played today: <b>{me?.user.gamesToday ?? 0}</b> / 30
      </Glass>

      {stage && (
        <div className="fixed inset-0 z-50 flex flex-col">
          <div className="absolute inset-0 bg-ink/35 backdrop-blur-sm" />
          <div className="relative flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),16px)]">
            <p className="font-display text-[26px] text-foreground text-sky-shadow">{stage.game === "catch" ? "Orange Catch" : "Lucky Wheel"}</p>
            {"result" in stage && (
              <button onClick={() => setStage(null)} className="glass-sage flex h-10 w-10 items-center justify-center rounded-full" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
          <div className="relative flex flex-1 items-center justify-center">
            {"result" in stage ? (
              <Glass strong className="animate-spring mx-6 w-full max-w-sm p-7 text-center">
                <p className="font-display text-[22px]">YOU WON</p>
                <p className="font-display mt-2 text-[56px] leading-none text-sun text-sky-shadow">+{fmt(stage.result)}</p>
                <p className="mt-1 font-medium">DOGS</p>
                <div className="mt-6 grid gap-2">
                  <Button size="lg" onClick={() => play(stage.game)} disabled={!!busy}>
                    <Play className="fill-current" /> Play again
                  </Button>
                  <Button variant="sage" onClick={() => setStage(null)}>
                    Back to games
                  </Button>
                </div>
              </Glass>
            ) : stage.game === "catch" ? (
              <CatchGame onDone={finishCatch} />
            ) : (
              <LuckyWheel
                spin={spin}
                onDone={(reward) => {
                  haptic("success");
                  setStage({ game: "wheel", result: reward });
                  qc.invalidateQueries({ queryKey: ["orange"] });
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
