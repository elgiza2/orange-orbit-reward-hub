import type { ReactNode } from "react";
import { X } from "lucide-react";
import dogsCoin from "@/assets/dogs-coin.png";
import { cn } from "@/lib/utils";
import { fmt } from "@/hooks/use-orange";

export function Glass({ className, children, strong }: { className?: string; children: ReactNode; strong?: boolean }) {
  return <div className={cn(strong ? "glass-strong" : "glass", "rounded-3xl", className)}>{children}</div>;
}

export function Coin({ className }: { className?: string }) {
  return (
    <img
      src={dogsCoin}
      alt="DOGS"
      width={256}
      height={256}
      className={cn("inline-block h-5 w-5 shrink-0 rounded-full bg-primary object-cover ring-2 ring-border", className)}
    />
  );
}

export function Amount({ value, digits = 0, className, coin = true }: { value: number; digits?: number; className?: string; coin?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 tabular-nums", className)}>
      {coin && <Coin className="h-[1.1em] w-[1.1em]" />}
      {fmt(value, digits)}
    </span>
  );
}

export function PageHeading({ kicker, title, sub }: { kicker: string; title: string; sub?: string }) {
  return (
    <header className="px-1 pb-5 pt-2 text-center">
      <p className="font-display animate-rise text-[22px] leading-none text-foreground text-sky-shadow">{kicker}</p>
      <h1
        className="font-display animate-spring mt-2 text-[46px] leading-[0.95] text-foreground text-sky-shadow"
        style={{ animationDelay: "0.1s" }}
      >
        {title}
      </h1>
      {sub && (
        <p
          className="animate-rise mx-auto mt-3 max-w-[300px] text-[15px] leading-snug text-foreground text-soft-shadow"
          style={{ animationDelay: "0.25s" }}
        >
          {sub}
        </p>
      )}
    </header>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-7 flex items-end justify-between px-1">
      <h2 className="font-display text-[22px] leading-none text-foreground text-sky-shadow">{children}</h2>
      {action}
    </div>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-2.5 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div
        className="bg-gradient-progress h-full rounded-full transition-[width] duration-700"
        style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }}
      />
    </div>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button aria-label="Close" className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="glass-strong animate-rise relative w-full max-w-md rounded-t-[32px] px-5 pb-[max(env(safe-area-inset-bottom),24px)] pt-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-[24px] leading-none text-foreground">{title}</h3>
          <button onClick={onClose} className="glass-sage flex h-9 w-9 items-center justify-center rounded-full" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function StatPill({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="glass-sage rounded-2xl border border-border px-3 py-2.5 text-center">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-[15px] font-semibold text-foreground">{value}</p>
    </div>
  );
}
