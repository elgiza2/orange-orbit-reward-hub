import { useEffect, useState } from "react";
import { Loader2, Wallet } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useRun } from "@/hooks/use-orange";
import { call } from "@/lib/orange/api";
import { ORANGE } from "@/lib/orange/config";

type Intent = { paymentId: string; address: string; amountNano: string; memo: string };

export function WalletConfirmation({ address, confirmed, disabled }: { address: string; confirmed: boolean; disabled: boolean }) {
  const [intent, setIntent] = useState<Intent | null>(null);
  const [status, setStatus] = useState("pending");
  const { run, busy } = useRun();
  const qc = useQueryClient();

  useEffect(() => { setIntent(null); setStatus("pending"); }, [address]);
  useEffect(() => {
    if (!intent || status !== "pending") return;
    const timer = setInterval(() => {
      call<{ status: string }>("pay.check", { paymentId: intent.paymentId }).then(async (r) => {
        setStatus(r.status);
        if (r.status === "confirmed") await qc.invalidateQueries({ queryKey: ["orange"] });
      }).catch(() => { /* The check button provides a visible retry. */ });
    }, 5000);
    return () => clearInterval(timer);
  }, [intent, status, qc]);

  if (confirmed) return <p className="text-center text-[13px] font-semibold">Wallet confirmed · no further confirmation fee for this address</p>;

  const pay = () => run("confirm-wallet", async () => {
    const payment = intent && status === "pending" ? intent : await call<Intent>("wallet.confirm.create", { address });
    setIntent(payment);
    setStatus("pending");
    const { payWithWallet } = await import("@/lib/orange/ton-pay");
    await payWithWallet(payment);
    return payment;
  }, { refresh: false, success: () => "Payment submitted — waiting for on-chain confirmation." });

  return (
    <div className="grid gap-2 border-t border-border pt-3">
      <p className="text-[13px]">One-time wallet confirmation service fee: <b>{ORANGE.walletConfirmationTon} TON</b> per wallet address. Network fees are additional.</p>
      <p className="text-[12px] text-muted-foreground">This is an Orange service fee, not a TON verification requirement. Paying does not guarantee withdrawal approval or immediate payout.</p>
      <Button variant="mint" onClick={pay} disabled={disabled || !!busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Wallet />} Confirm wallet · {ORANGE.walletConfirmationTon} TON
      </Button>
      {intent && status === "pending" && <Button variant="sage" disabled={!!busy} onClick={() => run("check-wallet", async () => {
        const r = await call<{ status: string }>("pay.check", { paymentId: intent.paymentId });
        setStatus(r.status);
        return r;
      }, { success: (r) => r.status === "confirmed" ? "Wallet confirmed" : "Payment not confirmed yet." })}><Loader2 className="animate-spin" /> Check payment</Button>}
      {status === "expired" && <p className="text-[12px] text-muted-foreground">Payment request expired. Contact Orange support if you already sent payment.</p>}
    </div>
  );
}