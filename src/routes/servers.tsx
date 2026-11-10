import { createFileRoute } from "@tanstack/react-router";
import { Copy, Cpu, Loader2, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Glass, PageHeading, Sheet } from "@/components/orange/bits";
import { fmt, useMe, useOrangeQuery, useRun } from "@/hooks/use-orange";
import { call, errorMessage } from "@/lib/orange/api";
import { ORANGE } from "@/lib/orange/config";
import { haptic, openExternal } from "@/lib/orange/telegram";
import { cn } from "@/lib/utils";
import seedImg from "@/assets/servers/seed.jpg";
import sproutImg from "@/assets/servers/sprout.jpg";
import groveImg from "@/assets/servers/grove.jpg";
import orchardImg from "@/assets/servers/orchard.jpg";
import valleyImg from "@/assets/servers/valley.jpg";
import sunpeakImg from "@/assets/servers/sunpeak.jpg";

const ART: Record<string, string> = { seed: seedImg, sprout: sproutImg, grove: groveImg, orchard: orchardImg, valley: valleyImg, sunpeak: sunpeakImg };

export const Route = createFileRoute("/servers")({
  head: () => ({
    meta: [
      { title: "Servers — Orange" },
      { name: "description", content: "Add mining servers paid in GRAM to speed up every Orange session for 30 days." },
      { property: "og:title", content: "Servers — Orange" },
      { property: "og:description", content: "Speed up your DOGS mining with servers paid in GRAM." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ServersPage,
});

type ServerRow = { id: string; name: string; tier: number; price_ton: number; rate_per_hour: number; duration_days: number; color: string };
type Intent = { paymentId: string; address: string; amountNano: string; memo: string; server: string };

const DEMO_SERVERS: ServerRow[] = [
  { id: "seed", name: "Seed Node", tier: 1, price_ton: 0.5, rate_per_hour: 50, duration_days: 30, color: "sage" },
  { id: "sprout", name: "Sprout Rig", tier: 2, price_ton: 1, rate_per_hour: 100, duration_days: 30, color: "mint" },
  { id: "grove", name: "Grove Cluster", tier: 3, price_ton: 3, rate_per_hour: 320, duration_days: 30, color: "sky" },
  { id: "orchard", name: "Orchard Farm", tier: 4, price_ton: 5, rate_per_hour: 560, duration_days: 30, color: "sun" },
  { id: "valley", name: "Valley Forge", tier: 5, price_ton: 10, rate_per_hour: 1200, duration_days: 30, color: "peach" },
  { id: "sunpeak", name: "Sunpeak Core", tier: 6, price_ton: 25, rate_per_hour: 3200, duration_days: 30, color: "gold" },
];

const TILE: Record<string, string> = {
  sage: "glass-sage",
  mint: "glass-mint",
  sky: "bg-sky",
  sun: "bg-sun/80",
  peach: "bg-orange-soft/80",
  gold: "bg-gradient-orange",
};

function ServersPage() {
  const { data: me, mode } = useMe();
  const { data: servers = [] } = useOrangeQuery<ServerRow[]>("servers.list", () => DEMO_SERVERS);
  const { run, busy } = useRun();
  const [intent, setIntent] = useState<Intent | null>(null);

  const buy = (s: ServerRow) =>
    run(`buy-${s.id}`, () => call<Intent>("pay.create", { serverId: s.id }), { refresh: false }).then((r) => r && setIntent(r));

  const owned = me?.servers ?? [];
  const boost = owned.reduce((s, x) => s + x.rate, 0);

  return (
    <div>
      <PageHeading title="SERVERS" />

      <div className="mb-4 flex justify-center">
        <span className="glass-sage rounded-full border border-border px-4 py-2 text-[14px] font-medium">
          {owned.length} active · <b>+{fmt(boost)} DOGS/h</b>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {servers.map((s, i) => {
          const count = owned.filter((o) => o.id === s.id).length;
          return (
            <button
              key={s.id}
              onClick={() => buy(s)}
              disabled={!!busy}
              className="animate-rise relative h-[230px] overflow-hidden rounded-[22px] text-left shadow-card transition-transform active:scale-[0.98]"
              style={{ animationDelay: `${i * 0.06}s` }}
            >
              {ART[s.id] ? (
                <img src={ART[s.id]} alt={s.name} width={400} height={400} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <div className={cn("absolute inset-0 flex items-center justify-center", TILE[s.color] ?? "glass-sage")}>
                  <Cpu className="h-10 w-10" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/10 to-transparent" />
              {count > 0 && (
                <span className="absolute right-2.5 top-2.5 rounded-full bg-primary px-2.5 py-1 text-[12px] font-semibold text-primary-foreground">
                  ×{count}
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 p-3">
                <p className="font-display text-[20px] leading-none text-foreground">{s.name}</p>
                <p className="mt-1 text-[13px] font-semibold text-foreground">+{fmt(s.rate_per_hour)} DOGS/h</p>
                <span className="mt-2 inline-flex h-8 items-center rounded-full bg-primary px-3 text-[13px] font-semibold text-primary-foreground">
                  {busy === `buy-${s.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : `${s.price_ton} ${ORANGE.payCurrency}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-center text-[12px] text-foreground text-soft-shadow">Every server runs for 30 days.</p>

      <PaySheet intent={intent} onClose={() => setIntent(null)} />
    </div>
  );
}

function PaySheet({ intent, onClose }: { intent: Intent | null; onClose: () => void }) {
  const { run, busy } = useRun();
  const [checking, setChecking] = useState(true);
  const amount = intent ? Number(intent.amountNano) / 1e9 : 0;

  useEffect(() => {
    if (!intent || !checking) return;
    let stop = false;
    let tries = 0;
    const tick = async () => {
      if (stop) return;
      try {
        const r = await call<{ status: string }>("pay.check", { paymentId: intent.paymentId });
        if (r.status === "confirmed") {
          haptic("success");
          toast.success(`${intent.server} is live! Your speed went up.`);
          onClose();
          location.reload();
          return;
        }
      } catch (e) {
        toast.error(errorMessage(e));
      }
      if (++tries < 120) setTimeout(tick, 5000);
      else {
        setChecking(false);
        toast("Still waiting for the network — we'll activate it automatically once it arrives.");
      }
    };
    tick();
    return () => {
      stop = true;
    };
  }, [intent, checking, onClose]);

  if (!intent) return null;
  const copy = (v: string, label: string) => {
    navigator.clipboard?.writeText(v);
    haptic("light");
    toast.success(`${label} copied`);
  };

  return (
    <Sheet open onClose={onClose} title={intent.server}>
      <p className="text-center text-[15px]">
        Pay <b>{amount} {ORANGE.payCurrency}</b> — your server turns on automatically.
      </p>
      <div className="mt-5 grid gap-2.5">
        <Button
          size="lg"
          variant="orange"
          disabled={!!busy}
          onClick={() =>
            run("wallet", async () => {
              const { payWithWallet } = await import("@/lib/orange/ton-pay");
              await payWithWallet(intent);
              setChecking(true);
            }, { refresh: false, success: () => "Payment sent — confirming…" })
          }
        >
          <Wallet /> Pay with wallet
        </Button>
        <Button
          size="lg"
          variant="mint"
          onClick={async () => {
            const { tonkeeperLink } = await import("@/lib/orange/ton-pay");
            openExternal(tonkeeperLink(intent));
            setChecking(true);
          }}
        >
          Open in Tonkeeper
        </Button>
        {checking && (
          <p className="flex items-center justify-center gap-2 text-[13px]">
            <Loader2 className="h-4 w-4 animate-spin" /> Waiting for payment…
          </p>
        )}
      </div>
    </Sheet>
  );
}

function CopyRow({ label, value, onCopy }: { label: string; value: string; onCopy: () => void }) {
  return (
    <button onClick={onCopy} className="flex items-center gap-3 rounded-2xl bg-muted px-4 py-3 text-left">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="truncate font-mono text-[13px]">{value}</p>
      </div>
      <Copy className="h-4 w-4 shrink-0" />
    </button>
  );
}
