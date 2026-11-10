import { createFileRoute } from "@tanstack/react-router";
import { Copy, Cpu, Loader2, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Glass, PageHeading, SectionTitle, Sheet } from "@/components/orange/bits";
import { DemoNotice } from "@/components/orange/DemoNotice";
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
  { id: "seed", name: "Seed Node", tier: 1, price_ton: 0.5, rate_per_hour: 12, duration_days: 30, color: "sage" },
  { id: "sprout", name: "Sprout Rig", tier: 2, price_ton: 1, rate_per_hour: 25, duration_days: 30, color: "mint" },
  { id: "grove", name: "Grove Cluster", tier: 3, price_ton: 3, rate_per_hour: 80, duration_days: 30, color: "sky" },
  { id: "orchard", name: "Orchard Farm", tier: 4, price_ton: 5, rate_per_hour: 140, duration_days: 30, color: "sun" },
  { id: "valley", name: "Valley Forge", tier: 5, price_ton: 10, rate_per_hour: 300, duration_days: 30, color: "peach" },
  { id: "sunpeak", name: "Sunpeak Core", tier: 6, price_ton: 25, rate_per_hour: 800, duration_days: 30, color: "gold" },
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
      {mode === "demo" && <DemoNotice />}
      <PageHeading kicker="ORANGE" title="SERVERS" sub={`Add servers to mine faster. Paid in ${ORANGE.payCurrency}, active for 30 days.`} />

      <Glass className="grid grid-cols-2 gap-2 p-3">
        <div className="rounded-2xl bg-muted px-3 py-3 text-center">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Active servers</p>
          <p className="font-display mt-1 text-[28px] leading-none">{owned.length}</p>
        </div>
        <div className="rounded-2xl bg-muted px-3 py-3 text-center">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Extra speed</p>
          <p className="font-display mt-1 text-[28px] leading-none">+{fmt(boost)}/h</p>
        </div>
      </Glass>

      <SectionTitle>CHOOSE A SERVER</SectionTitle>
      <div className="grid gap-3">
        {servers.map((s, i) => {
          const count = owned.filter((o) => o.id === s.id).length;
          return (
            <Glass key={s.id} className="animate-rise flex items-center gap-3 p-3" >
              {ART[s.id] ? (
                <img src={ART[s.id]} alt={s.name} width={400} height={400} loading="lazy" className="h-16 w-16 shrink-0 rounded-2xl border border-border object-cover" style={{ animationDelay: `${i * 0.05}s` }} />
              ) : (
                <div className={cn("flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-border", TILE[s.color] ?? "glass-sage")}>
                  <Cpu className="h-7 w-7 text-foreground" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-[16px] font-semibold">
                  {s.name}
                  {count > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] text-primary-foreground">×{count}</span>}
                </p>
                <p className="text-[13px] text-muted-foreground">
                  +{fmt(s.rate_per_hour)} DOGS/h · {s.duration_days} days
                </p>
              </div>
              <Button size="sm" onClick={() => buy(s)} disabled={!!busy}>
                {busy === `buy-${s.id}` ? <Loader2 className="animate-spin" /> : `${s.price_ton} ${ORANGE.payCurrency}`}
              </Button>
            </Glass>
          );
        })}
      </div>
      <p className="mt-4 px-2 text-center text-[13px] text-foreground text-soft-shadow">
        Servers add speed to every mining session while they're active.
      </p>

      <PaySheet intent={intent} onClose={() => setIntent(null)} />
    </div>
  );
}

function PaySheet({ intent, onClose }: { intent: Intent | null; onClose: () => void }) {
  const { run, busy } = useRun();
  const [checking, setChecking] = useState(false);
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
      if (++tries < 24) setTimeout(tick, 5000);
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
      <p className="text-[15px]">
        Send exactly <b>{amount} {ORANGE.payCurrency}</b> with the comment below. Your server switches on as soon as the payment lands.
      </p>
      <div className="mt-4 grid gap-2">
        <CopyRow label="Address" value={intent.address} onCopy={() => copy(intent.address, "Address")} />
        <CopyRow label="Comment" value={intent.memo} onCopy={() => copy(intent.memo, "Comment")} />
      </div>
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
        <Button variant="sage" onClick={() => setChecking(true)} disabled={checking}>
          {checking ? (
            <>
              <Loader2 className="animate-spin" /> Checking the network…
            </>
          ) : (
            "I've paid — check now"
          )}
        </Button>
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
