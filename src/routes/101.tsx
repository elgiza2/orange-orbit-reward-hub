import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Glass, PageHeading, Sheet } from "@/components/orange/bits";
import { fmt, useMe, useOrangeQuery, useRun } from "@/hooks/use-orange";
import { call } from "@/lib/orange/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/101")({
  head: () => ({
    meta: [
      { title: "Admin — Orange" },
      { name: "description", content: "Orange admin panel." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Admin — Orange" },
      { property: "og:description", content: "Orange admin panel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

type Tab = "stats" | "tasks" | "withdrawals" | "payments" | "admins";

function AdminPage() {
  const { data: me, mode, isLoading } = useMe();
  const role = me?.role ?? null;
  const [tab, setTab] = useState<Tab>("stats");

  if (isLoading || mode === "loading") return <Glass className="p-6 text-center">Loading…</Glass>;
  if (!role)
    return (
      <div>
        <PageHeading kicker="ORANGE" title="ADMIN" />
        <Glass className="p-6 text-center text-[15px]">This area is for Orange admins only.</Glass>
      </div>
    );

  const tabs: Tab[] = role === "owner" ? ["stats", "tasks", "withdrawals", "payments", "admins"] : ["tasks"];
  const active = tabs.includes(tab) ? tab : tabs[0];

  return (
    <div>
      <PageHeading kicker="ORANGE" title="ADMIN" sub={role === "owner" ? "Full control" : "Tasks manager"} />
      {tabs.length > 1 && (
        <div className="no-scrollbar glass-sage -mx-1 mb-4 flex gap-1 overflow-x-auto rounded-full border border-border p-1">
          {tabs.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold capitalize",
                active === t ? "bg-primary text-primary-foreground" : "text-foreground",
              )}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      {active === "stats" && <Stats />}
      {active === "tasks" && <TasksAdmin />}
      {active === "withdrawals" && <Withdrawals />}
      {active === "payments" && <Payments />}
      {active === "admins" && <Admins />}
    </div>
  );
}

type StatsT = {
  users: number;
  newToday: number;
  activeToday: number;
  reachable: number;
  pendingWithdrawals: number;
  pendingWithdrawAmount: number;
  paymentsCount: number;
  revenueTotal: number;
  revenueToday: number;
  adsToday: number;
  gamesToday: number;
};

function Stats() {
  const { data: s } = useOrangeQuery<StatsT | null>("admin.stats", () => null);
  if (!s) return <Glass className="p-6 text-center">Loading…</Glass>;
  const items: [string, string][] = [
    ["Users", fmt(s.users)],
    ["New (24h)", fmt(s.newToday)],
    ["Active (24h)", fmt(s.activeToday)],
    ["Reachable in bot", fmt(s.reachable)],
    ["Revenue (24h)", `${fmt(s.revenueToday, 2)} GRAM`],
    ["Revenue total", `${fmt(s.revenueTotal, 2)} GRAM`],
    ["Payments", fmt(s.paymentsCount)],
    ["Videos (24h)", fmt(s.adsToday)],
    ["Games (24h)", fmt(s.gamesToday)],
    ["Pending withdrawals", `${s.pendingWithdrawals} · ${fmt(s.pendingWithdrawAmount)} DOGS`],
  ];
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {items.map(([k, v]) => (
        <Glass key={k} className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{k}</p>
          <p className="mt-1 text-[18px] font-semibold">{v}</p>
        </Glass>
      ))}
    </div>
  );
}

type TaskT = {
  id?: string;
  title: string;
  description: string | null;
  kind: "link" | "channel" | "invite" | "ads";
  url: string | null;
  chat_id: string | null;
  target: number;
  reward: number;
  icon: string;
  active: boolean;
  sort: number;
};

const EMPTY: TaskT = { title: "", description: "", kind: "link", url: "", chat_id: "", target: 1, reward: 100, icon: "sparkles", active: true, sort: 50 };
const ICON_CHOICES = ["sparkles", "users", "user-plus", "play", "link", "megaphone", "send"];

function TasksAdmin() {
  const { data: tasks = [] } = useOrangeQuery<TaskT[]>("admin.tasks.list", () => []);
  const { run, busy } = useRun();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<TaskT | null>(null);

  const save = () =>
    edit &&
    run("save", () => call("admin.tasks.save", { task: { ...edit, target: Number(edit.target), reward: Number(edit.reward), sort: Number(edit.sort) } }), {
      success: () => "Task saved",
    }).then((r) => {
      if (r) {
        setEdit(null);
        qc.invalidateQueries({ queryKey: ["orange"] });
      }
    });
  const del = (t: TaskT) =>
    confirm(`Delete “${t.title}”?`) && run(`del-${t.id}`, () => call("admin.tasks.delete", { id: t.id }), { success: () => "Task deleted" });

  return (
    <div>
      <Button className="mb-3 w-full" onClick={() => setEdit({ ...EMPTY })}>
        <Plus /> New task
      </Button>
      <div className="grid gap-2">
        {tasks.map((t) => (
          <Glass key={t.id} className={cn("flex items-center gap-3 p-3", !t.active && "opacity-60")}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold">{t.title}</p>
              <p className="text-[12px] text-muted-foreground">
                {t.kind} · target {t.target} · {fmt(t.reward)} DOGS {t.active ? "" : "· hidden"}
              </p>
            </div>
            <Button size="icon" variant="sage" onClick={() => setEdit({ ...t })} aria-label="Edit">
              <Pencil />
            </Button>
            <Button size="icon" variant="destructive" onClick={() => del(t)} disabled={!!busy} aria-label="Delete">
              <Trash2 />
            </Button>
          </Glass>
        ))}
      </div>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit task" : "New task"}>
        {edit && (
          <div className="no-scrollbar grid max-h-[65dvh] gap-2.5 overflow-y-auto pb-2">
            <Field label="Title" value={edit.title} onChange={(v) => setEdit({ ...edit, title: v })} />
            <Field label="Description" value={edit.description ?? ""} onChange={(v) => setEdit({ ...edit, description: v })} />
            <label className="grid gap-1">
              <span className="text-[12px] font-medium">Type</span>
              <select
                value={edit.kind}
                onChange={(e) => setEdit({ ...edit, kind: e.target.value as TaskT["kind"] })}
                className="h-11 rounded-2xl border border-border bg-input px-3 text-foreground"
              >
                <option value="link">Open a link</option>
                <option value="channel">Join channel (verified)</option>
                <option value="invite">Invite N friends</option>
                <option value="ads">Watch N videos</option>
              </select>
            </label>
            {(edit.kind === "link" || edit.kind === "channel") && (
              <Field label="Link (https://…)" value={edit.url ?? ""} onChange={(v) => setEdit({ ...edit, url: v })} />
            )}
            {edit.kind === "channel" && (
              <Field label="Channel id (e.g. -100… or @name) — bot must be admin" value={edit.chat_id ?? ""} onChange={(v) => setEdit({ ...edit, chat_id: v })} />
            )}
            <div className="grid grid-cols-3 gap-2">
              <Field label="Target" value={String(edit.target)} onChange={(v) => setEdit({ ...edit, target: Number(v) || 1 })} numeric />
              <Field label="Reward" value={String(edit.reward)} onChange={(v) => setEdit({ ...edit, reward: Number(v) || 0 })} numeric />
              <Field label="Order" value={String(edit.sort)} onChange={(v) => setEdit({ ...edit, sort: Number(v) || 0 })} numeric />
            </div>
            <label className="grid gap-1">
              <span className="text-[12px] font-medium">Icon</span>
              <select value={edit.icon} onChange={(e) => setEdit({ ...edit, icon: e.target.value })} className="h-11 rounded-2xl border border-border bg-input px-3 text-foreground">
                {ICON_CHOICES.map((i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-[14px]">
              <input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} className="h-5 w-5" />
              Visible to users
            </label>
            <Button size="lg" onClick={save} disabled={!!busy || edit.title.trim().length < 2}>
              Save task
            </Button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function Field({ label, value, onChange, numeric }: { label: string; value: string; onChange: (v: string) => void; numeric?: boolean }) {
  return (
    <label className="grid gap-1">
      <span className="text-[12px] font-medium">{label}</span>
      <input
        value={value}
        inputMode={numeric ? "numeric" : undefined}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 min-w-0 rounded-2xl border border-border bg-input px-3 text-[15px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      />
    </label>
  );
}

type WRow = { id: string; user_id: number; amount: number; address: string; status: string; note: string | null; created_at: string };

function Withdrawals() {
  const { data: rows = [] } = useOrangeQuery<WRow[]>("admin.withdrawals", () => []);
  const { run, busy } = useRun();
  const act = (id: string, status: "paid" | "rejected") => {
    const note = status === "rejected" ? prompt("Reason (optional)") : null;
    run(`w-${id}`, () => call("admin.withdrawals.process", { id, status, note }), { success: () => (status === "paid" ? "Marked as sent" : "Returned to user") });
  };
  if (!rows.length) return <Glass className="p-6 text-center">No withdrawals yet.</Glass>;
  return (
    <div className="grid gap-2">
      {rows.map((w) => (
        <Glass key={w.id} className="p-3">
          <div className="flex items-center justify-between">
            <p className="text-[15px] font-semibold">{fmt(w.amount)} DOGS</p>
            <span className="text-[12px] font-semibold uppercase">{w.status}</span>
          </div>
          <p className="mt-1 break-all font-mono text-[12px] text-muted-foreground">{w.address}</p>
          <p className="text-[12px] text-muted-foreground">
            User {w.user_id} · {new Date(w.created_at).toLocaleString()}
          </p>
          {w.status === "pending" && (
            <div className="mt-2 flex gap-2">
              <Button size="sm" className="flex-1" onClick={() => act(w.id, "paid")} disabled={!!busy}>
                Mark sent
              </Button>
              <Button size="sm" variant="destructive" className="flex-1" onClick={() => act(w.id, "rejected")} disabled={!!busy}>
                Reject & refund
              </Button>
            </div>
          )}
        </Glass>
      ))}
    </div>
  );
}

type PRow = { id: string; user_id: number; ref_id: string; amount: number; confirmed_at: string };

function Payments() {
  const { data: rows = [] } = useOrangeQuery<PRow[]>("admin.payments", () => []);
  if (!rows.length) return <Glass className="p-6 text-center">No payments yet.</Glass>;
  return (
    <div className="grid gap-2">
      {rows.map((p) => (
        <Glass key={p.id} className="flex items-center justify-between p-3">
          <div>
            <p className="text-[15px] font-semibold">{p.amount} GRAM</p>
            <p className="text-[12px] text-muted-foreground">
              {p.ref_id} · user {p.user_id}
            </p>
          </div>
          <p className="text-[12px] text-muted-foreground">{new Date(p.confirmed_at).toLocaleString()}</p>
        </Glass>
      ))}
    </div>
  );
}

function Admins() {
  const { data } = useOrangeQuery<{ owners: string[]; admins: { username: string }[] }>("admin.admins.list", () => ({ owners: [], admins: [] }));
  const { run, busy } = useRun();
  const [name, setName] = useState("");
  return (
    <div className="grid gap-3">
      <Glass className="p-4">
        <p className="text-[13px] font-medium text-muted-foreground">Owners (full access)</p>
        <p className="mt-1 text-[15px] font-semibold">{(data?.owners ?? []).map((o) => `@${o}`).join(" · ")}</p>
      </Glass>
      <Glass className="p-4">
        <p className="mb-2 text-[13px] font-medium">Add a tasks admin (can only add, edit and delete tasks)</p>
        <div className="flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="@username"
            className="h-11 min-w-0 flex-1 rounded-2xl border border-border bg-input px-3 text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <Button
            disabled={!!busy || name.trim().length < 4}
            onClick={() => run("add", () => call("admin.admins.add", { username: name }), { success: () => "Admin added" }).then((r) => r && setName(""))}
          >
            Add
          </Button>
        </div>
      </Glass>
      {(data?.admins ?? []).map((a) => (
        <Glass key={a.username} className="flex items-center justify-between px-4 py-3">
          <span className="font-semibold">@{a.username}</span>
          <Button size="icon" variant="sage" onClick={() => run(`rm-${a.username}`, () => call("admin.admins.remove", { username: a.username }), { success: () => "Removed" })} aria-label="Remove">
            <X />
          </Button>
        </Glass>
      ))}
    </div>
  );
}
