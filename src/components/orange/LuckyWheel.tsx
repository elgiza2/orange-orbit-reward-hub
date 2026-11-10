import { useState } from "react";
import { Button } from "@/components/ui/button";
import { WHEEL_PRIZES } from "@/lib/orange/config";

const SEG = 360 / WHEEL_PRIZES.length;
const FILLS = ["var(--color-orange)", "var(--color-primary)", "var(--color-meadow)", "var(--color-sun)"];

function slicePath(i: number) {
  const a0 = ((i * SEG - 90 - SEG / 2) * Math.PI) / 180;
  const a1 = (((i + 1) * SEG - 90 - SEG / 2) * Math.PI) / 180;
  const r = 100;
  return `M100,100 L${100 + r * Math.cos(a0)},${100 + r * Math.sin(a0)} A${r},${r} 0 0 1 ${100 + r * Math.cos(a1)},${100 + r * Math.sin(a1)} Z`;
}

/** A wheel whose result comes from the server; `spin` resolves with the winning index. */
export function LuckyWheel({ spin, onDone }: { spin: () => Promise<{ index: number; reward: number } | null>; onDone: (reward: number) => void }) {
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);

  const go = async () => {
    if (spinning) return;
    setSpinning(true);
    const r = await spin();
    if (!r) {
      setSpinning(false);
      return;
    }
    const target = 360 * 6 + (360 - r.index * SEG);
    setAngle((a) => a - (a % 360) + target);
    setTimeout(() => onDone(r.reward), 4300);
  };

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-[300px] w-[300px]">
        <div className="absolute left-1/2 top-[-6px] z-10 h-0 w-0 -translate-x-1/2 border-x-[14px] border-t-[24px] border-x-transparent border-t-primary drop-shadow" />
        <svg
          viewBox="0 0 200 200"
          className="h-full w-full rounded-full shadow-card"
          style={{ transform: `rotate(${angle}deg)`, transition: spinning ? "transform 4.2s cubic-bezier(0.17, 0.67, 0.12, 1)" : "none" }}
        >
          {WHEEL_PRIZES.map((p, i) => (
            <g key={i}>
              <path d={slicePath(i)} fill={FILLS[i % FILLS.length]} stroke="var(--color-primary)" strokeWidth="1.5" />
              <text
                x="100"
                y="30"
                transform={`rotate(${i * SEG} 100 100)`}
                textAnchor="middle"
                className="font-display"
                fontSize="15"
                fill={i % FILLS.length === 1 ? "var(--color-meadow)" : "var(--color-primary)"}
              >
                {p}
              </text>
            </g>
          ))}
          <circle cx="100" cy="100" r="18" fill="var(--color-primary)" />
          <text x="100" y="106" textAnchor="middle" fontSize="16">🍊</text>
        </svg>
      </div>
      <Button size="lg" variant="orange" className="mt-6 w-56" onClick={go} disabled={spinning}>
        {spinning ? "Spinning…" : "SPIN"}
      </Button>
    </div>
  );
}
