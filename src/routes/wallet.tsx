import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Glass, PageHeading, SectionTitle } from "@/components/orange/bits";
import { fmt, useMe, useOrangeQuery, useRun } from "@/hooks/use-orange";
import { call } from "@/lib/orange/api";
import { ORANGE } from "@/lib/orange/config";
import { openExternal } from "@/lib/orange/telegram";
import { cn } from "@/lib/utils";
import { WalletConfirmation } from "@/components/orange/WalletConfirmation";

export const Route = createFileRoute("/wallet")({
  head: () => ({
    meta: [
      { title: "Wallet — Orange" },
      { name: "description", content: "Request DOGS withdrawals with a one-time 0.05 TON wallet confirmation service fee. Requests are reviewed." },
      { property: "og:title", content: "Wallet — Orange" },
      { property: "og:description", content: "Request DOGS withdrawals. Wallet confirmation costs 0.05 TON; approval is subject to review." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WalletPage,
});

type W = { id: string; amount: number; address: string; status: "pending" | "paid" | "rejected"; created_at: string };

const STATUS: Record<W["status"], string> = { pending: "In review", paid: "Sent", rejected: "Returned" };

function WalletPage() {
  const { data: me, mode } = useMe();
  const { data: history = [] } = useOrangeQuery<W[]>("withdraw.list", () => []);
  const { run, busy } = useRun();
  const [amount, setAmount] = useState("");
  const [address, setAddress] = useState("");
  const balance = me?.user.balance ?? 0;
  const n = Number(amount);
  const addressValid = /^(?:[UEk0][Qf][A-Za-z0-9_-]{46}|-?[01]:[0-9a-fA-F]{64})$/.test(address.trim());
  const confirmed = me?.user.confirmedWallets.includes(address.trim()) ?? false;
  const valid = n >= ORANGE.minWithdraw && n <= balance && addressValid && confirmed;

  const submit = () =>
    run("withdraw", () => call("withdraw.create", { amount: n, address: address.trim() }), {
      success: () => "Withdrawal requested — we'll notify you when it's sent.",
    }).then((r) => r && setAmount(""));

  return (
    <div>
      <PageHeading kicker="WITHDRAW" title="WALLET" sub="Send your DOGS to any TON wallet." />

      <Glass className="p-5 text-center">
        <p className="text-[12px] font-medium uppercase tracking-wide text-muted-foreground">Available</p>
        <p className="font-display mt-1 text-[44px] leading-none text-sky-shadow tabular-nums">{fmt(balance)}</p>
        <p className="mt-1 font-medium">{ORANGE.coin.symbol}</p>
      </Glass>

      <SectionTitle>NEW WITHDRAWAL</SectionTitle>
      <Glass className="grid gap-3 p-4">
        <label className="grid gap-1.5">
          <span className="text-[13px] font-medium">Amount (min {fmt(ORANGE.minWithdraw)})</span>
          <div className="flex gap-2">
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="10000"
              className="h-12 min-w-0 flex-1 rounded-2xl border border-border bg-input px-4 text-[16px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <Button variant="sage" className="h-12" onClick={() => setAmount(String(Math.floor(balance)))}>
              Max
            </Button>
          </div>
        </label>
        <label className="grid gap-1.5">
          <span className="text-[13px] font-medium">TON wallet address</span>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="UQ…"
            className="h-12 rounded-2xl border border-border bg-input px-4 font-mono text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
        <WalletConfirmation address={address.trim()} confirmed={confirmed} disabled={!addressValid || mode !== "live"} />
        <Button size="lg" onClick={submit} disabled={!valid || !!busy || mode !== "live"}>
          <ArrowUpRight /> {busy ? "Sending…" : "Withdraw DOGS"}
        </Button>
        <p className="text-center text-[12px] text-muted-foreground">Requests are reviewed and sent manually, usually within 24–48 hours.</p>
      </Glass>

      {history.length > 0 && (
        <>
          <SectionTitle>HISTORY</SectionTitle>
          <div className="grid gap-2">
            {history.map((w) => (
              <Glass key={w.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-[15px] font-semibold">{fmt(w.amount)} DOGS</p>
                  <p className="text-[12px] text-muted-foreground">{new Date(w.created_at).toLocaleDateString()}</p>
                </div>
                <span
                  className={cn(
                    "rounded-full px-3 py-1 text-[12px] font-semibold",
                    w.status === "paid" ? "bg-primary text-primary-foreground" : w.status === "rejected" ? "bg-destructive text-destructive-foreground" : "glass-mint",
                  )}
                >
                  {STATUS[w.status]}
                </span>
              </Glass>
            ))}
          </div>
        </>
      )}

      <Button variant="sage"
        onClick={() => openExternal(ORANGE.coin.dyorUrl)}
        className="glass-sage mt-6 flex w-full items-center justify-between rounded-full border border-border px-5 py-3 text-[15px] font-medium"
      >
        <span>See DOGS on DYOR</span>
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}
