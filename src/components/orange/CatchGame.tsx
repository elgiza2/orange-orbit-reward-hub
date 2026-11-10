import { useEffect, useRef, useState } from "react";
import logo from "@/assets/orange-logo.png";
import { CATCH_GAME } from "@/lib/orange/config";
import { haptic } from "@/lib/orange/telegram";

type Fruit = { id: number; x: number; y: number; speed: number; size: number; rot: number };

/** Oranges fall for a fixed time; tap to catch. Calls onDone(score) when time is up. */
export function CatchGame({ onDone }: { onDone: (score: number) => void }) {
  const [fruits, setFruits] = useState<Fruit[]>([]);
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState<number>(CATCH_GAME.seconds);
  const scoreRef = useRef(0);
  const idRef = useRef(0);
  const doneRef = useRef(false);

  useEffect(() => {
    const started = performance.now();
    let last = started;
    let spawnAcc = 0;
    let raf = 0;
    const loop = (t: number) => {
      const dt = (t - last) / 1000;
      last = t;
      const elapsed = (t - started) / 1000;
      const remaining = Math.max(0, CATCH_GAME.seconds - elapsed);
      setLeft(Math.ceil(remaining));
      if (remaining <= 0) {
        if (!doneRef.current) {
          doneRef.current = true;
          onDone(scoreRef.current);
        }
        return;
      }
      spawnAcc += dt;
      const interval = Math.max(0.28, 0.75 - elapsed * 0.018);
      setFruits((prev) => {
        let next = prev
          .map((f) => ({ ...f, y: f.y + f.speed * dt, rot: f.rot + 90 * dt }))
          .filter((f) => f.y < 110);
        if (spawnAcc >= interval) {
          spawnAcc = 0;
          next = [
            ...next,
            { id: idRef.current++, x: 8 + Math.random() * 78, y: -12, speed: 26 + Math.random() * 22 + elapsed * 0.9, size: 52 + Math.random() * 18, rot: 0 },
          ];
        }
        return next;
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [onDone]);

  const catchIt = (id: number) => {
    setFruits((prev) => prev.filter((f) => f.id !== id));
    scoreRef.current += 1;
    setScore(scoreRef.current);
    haptic("light");
  };

  return (
    <div className="relative h-full w-full touch-none select-none overflow-hidden">
      <div className="absolute inset-x-0 top-3 z-10 flex justify-center gap-2">
        <span className="glass-sage rounded-full border border-border px-4 py-1.5 text-[15px] font-semibold">🍊 {score}</span>
        <span className="rounded-full bg-primary px-4 py-1.5 text-[15px] font-semibold text-primary-foreground">{left}s</span>
      </div>
      {fruits.map((f) => (
        <button
          key={f.id}
          onPointerDown={() => catchIt(f.id)}
          className="absolute -translate-x-1/2"
          style={{ left: `${f.x}%`, top: `${f.y}%`, width: f.size, height: f.size, transform: `translateX(-50%) rotate(${f.rot}deg)` }}
          aria-label="Catch orange"
        >
          <img src={logo} alt="" width={384} height={384} className="pointer-events-none h-full w-full drop-shadow-lg" draggable={false} />
        </button>
      ))}
    </div>
  );
}
