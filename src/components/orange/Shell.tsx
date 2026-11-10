import { Link, useRouterState } from "@tanstack/react-router";
import { Gamepad2, ListChecks, Pickaxe, Server, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import logo from "@/assets/orange-logo.png";
import { ORANGE } from "@/lib/orange/config";
import { useMe } from "@/hooks/use-orange";
import { Amount } from "./bits";
import { cn } from "@/lib/utils";

const TABS = [
  { to: "/", label: "Mine", icon: Pickaxe },
  { to: "/servers", label: "Servers", icon: Server },
  { to: "/tasks", label: "Tasks", icon: ListChecks },
  { to: "/games", label: "Games", icon: Gamepad2 },
  { to: "/wallet", label: "Wallet", icon: Wallet },
] as const;

function Header() {
  const { data, mode } = useMe();
  return (
    <div className="animate-drop flex items-center justify-between px-4 pt-[max(var(--tg-top,0px),env(safe-area-inset-top),14px)]">
      <Link to="/" className="flex items-center gap-2">
        <img src={logo} alt="" width={384} height={384} className="h-9 w-9 drop-shadow" />
        <span className="font-display text-[26px] leading-none text-foreground text-sky-shadow">{ORANGE.appName}</span>
      </Link>
      <Link
        to="/wallet"
        className="flex h-10 items-center rounded-full bg-primary px-4 text-[15px] font-semibold text-primary-foreground shadow-pill"
      >
        {data ? <Amount value={data.user.balance} /> : <span className="opacity-60">···</span>}
        {mode === "demo" && <span className="ml-2 text-[11px] font-medium opacity-70">demo</span>}
      </Link>
    </div>
  );
}

function TabBar() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(env(safe-area-inset-bottom),12px)]">
      <div className="glass-frost backdrop-blur-[40px] backdrop-saturate-150 flex w-full max-w-md items-center justify-between rounded-full border border-border p-1.5 shadow-card">
        {TABS.map(({ to, label, icon: Icon }) => {
          const active = to === "/" ? path === "/" : path.startsWith(to);
          return (
            <Link
              key={to}
              to={to}
              className={cn(
                "flex flex-1 flex-col items-center gap-0.5 rounded-full py-2 text-[11px] font-medium transition-all",
                active ? "bg-primary text-primary-foreground shadow-pill" : "text-foreground",
              )}
            >
              <Icon className="h-[19px] w-[19px]" strokeWidth={2.2} />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const admin = path.startsWith("/101");
  return (
    <div className="relative z-10 mx-auto min-h-dvh w-full max-w-md">
      <Header />
      <main className={cn("px-4 pt-4", admin ? "pb-10" : "pb-32")}>{children}</main>
      {!admin && <TabBar />}
    </div>
  );
}
