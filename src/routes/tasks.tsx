import { createFileRoute } from "@tanstack/react-router";
import { CalendarCheck, Check, Copy, Link2, Megaphone, Play, Send, Sparkles, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Amount, Glass, PageHeading, Progress, SectionTitle } from "@/components/orange/bits";
import { DemoNotice } from "@/components/orange/DemoNotice";
import { fmt, useMe, useOrangeQuery, useRun } from "@/hooks/use-orange";
import { watchAd } from "@/lib/orange/ads";
import { call } from "@/lib/orange/api";
import { ORANGE } from "@/lib/orange/config";
import { haptic, openExternal } from "@/lib/orange/telegram";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/tasks")({
  head: () => ({
    meta: [
      { title: "Tasks & friends — Orange" },
      { name: "description", content: "Daily check-in, invite friends and video milestones that pay DOGS in Orange." },
      { property: "og:title", content: "Tasks & friends — Orange" },
      { property: "og:description", content: "Complete tasks and invite friends to earn DOGS." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TasksPage,
});

type Task = {
  id: string;
  title: string;
  description: string | null;
  kind: "link" | "channel" | "invite" | "ads";
  url: string | null;
  target: number;
  reward: number;
  icon: string;
  claimed: boolean;
  progress: number | null;
};
type Friend = { name: string; mined: number; joinedAt: string };

const ICONS: Record<string, typeof Sparkles> = { users: Users, "user-plus": UserPlus, play: Play, link: Link2, megaphone: Megaphone, send: Send, sparkles: Sparkles };

const demoTasks = (): Task[] => [
  { id: "d1", title: "Join the Orange community", description: "Get daily news and gift drops", kind: "channel", url: ORANGE.communityUrl, target: 1, reward: 600, icon: "users", claimed: false, progress: null },
  { id: "d2", title: "Invite 1 friend", description: "Share your link", kind: "invite", url: null, target: 1, reward: 300, icon: "user-plus", claimed: true, progress: 3 },
  { id: "d3", title: "Invite 5 friends", description: "Bring your squad", kind: "invite", url: null, target: 5, reward: 1800, icon: "user-plus", claimed: false, progress: 3 },
  { id: "d4", title: "Watch 10 videos", description: "Any video in the app counts", kind: "ads", url: null, target: 10, reward: 300, icon: "play", claimed: false, progress: 7 },
];

const GROUPS = [
  { title: "COMMUNITY", kinds: ["channel", "link"] },
  { title: "FRIENDS", kinds: ["invite"] },
  { title: "VIDEOS", kinds: ["ads"] },
] as const;

function TasksPage() {
  const { data: me, mode } = useMe();
  const { data: tasks = [] } = useOrangeQuery<Task[]>("tasks.list", demoTasks);
  const { data: friends = [] } = useOrangeQuery<Friend[]>("friends.list", () => [
    { name: "Mona", mined: 4200, joinedAt: "" },
    { name: "Ali", mined: 1900, joinedAt: "" },
  ]);
  const { run, busy } = useRun();
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const link = me?.refLink ?? "";

  const daily = () =>
    run("daily", () => call<{ streak: number; reward: number }>("daily.claim"), { success: (r) => `Day ${r.streak}: +${fmt(r.reward)} DOGS` });
  const watch = () => run("watch", () => watchAd("task"), { success: () => "Video counted ✓" });
  const claim = (t: Task) => run(`t-${t.id}`, () => call<{ reward: number }>("tasks.claim", { taskId: t.id }), { success: (r) => `+${fmt(r.reward)} DOGS` });

  const share = () => {
    haptic("light");
    openExternal(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent("🍊 Mine DOGS with me on Orange!")}`);
  };
  const copy = () => {
    navigator.clipboard?.writeText(link);
    haptic("light");
    toast.success("Invite link copied");
  };

  const streak = me?.user.dailyStreak ?? 0;
  const claimedToday = me?.user.dailyClaimedToday ?? false;

  return (
    <div>
      {mode === "demo" && <DemoNotice />}
      <PageHeading kicker="EARN MORE" title="TASKS" sub="Check in daily, invite friends and finish milestones." />

      <Glass className="p-4">
        <div className="flex items-center gap-3">
          <CalendarCheck className="h-6 w-6 shrink-0" />
          <div className="flex-1">
            <p className="text-[16px] font-semibold">Daily check-in</p>
            <p className="text-[13px] text-muted-foreground">Up to 210 DOGS on day 7</p>
          </div>
          <Button size="sm" onClick={daily} disabled={claimedToday || !!busy}>
            {claimedToday ? "Done" : "Check in"}
          </Button>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {Array.from({ length: 7 }, (_, i) => {
            const done = i < streak;
            return (
              <div
                key={i}
                className={cn(
                  "flex flex-col items-center rounded-xl py-2 text-[11px] font-semibold",
                  done ? "bg-primary text-primary-foreground" : "bg-muted text-foreground",
                )}
              >
                <span>D{i + 1}</span>
                <span className="mt-0.5 text-[10px] opacity-80">{30 * (i + 1)}</span>
              </div>
            );
          })}
        </div>
      </Glass>

      <SectionTitle>INVITE FRIENDS</SectionTitle>
      <Glass className="p-4">
        <p className="text-[15px]">
          Get <b>300 DOGS</b> for every friend and <b>10%</b> of everything they mine — forever.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-muted px-3 py-2.5 text-center">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Friends</p>
            <p className="font-display mt-1 text-[26px] leading-none">{me?.user.refCount ?? 0}</p>
          </div>
          <div className="rounded-2xl bg-muted px-3 py-2.5 text-center">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Earned</p>
            <p className="font-display mt-1 text-[26px] leading-none">{fmt(me?.user.refEarned ?? 0)}</p>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <Button className="flex-1" onClick={share}>
            <Send /> Share link
          </Button>
          <Button variant="sage" size="icon" className="h-11 w-11" onClick={copy} aria-label="Copy invite link">
            <Copy />
          </Button>
        </div>
        {friends.length > 0 && (
          <div className="mt-4 grid gap-1.5">
            {friends.slice(0, 8).map((f, i) => (
              <div key={i} className="flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-[14px]">
                <span className="truncate">{f.name}</span>
                <Amount value={f.mined} className="text-[13px] text-muted-foreground" />
              </div>
            ))}
          </div>
        )}
      </Glass>

      {GROUPS.map((g) => {
        const list = tasks.filter((t) => (g.kinds as readonly string[]).includes(t.kind));
        if (!list.length) return null;
        return (
          <div key={g.title}>
            <SectionTitle
              action={
                g.title === "VIDEOS" ? (
                  <Button size="sm" variant="mint" onClick={watch} disabled={!!busy}>
                    <Play className="fill-current" /> Watch a video
                  </Button>
                ) : undefined
              }
            >
              {g.title}
            </SectionTitle>
            <div className="grid gap-2.5">
              {list.map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  busy={busy === `t-${t.id}`}
                  opened={!!opened[t.id]}
                  onOpen={() => {
                    if (t.url) openExternal(t.url);
                    else if (t.kind === "invite") share();
                    else if (t.kind === "ads") watch();
                    setTimeout(() => setOpened((o) => ({ ...o, [t.id]: true })), 1500);
                  }}
                  onClaim={() => claim(t)}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TaskRow({ task: t, busy, opened, onOpen, onClaim }: { task: Task; busy: boolean; opened: boolean; onOpen: () => void; onClaim: () => void }) {
  const Icon = ICONS[t.icon] ?? Sparkles;
  const progress = t.progress ?? 0;
  const reached = t.progress === null ? true : progress >= t.target;
  const needsVisit = (t.kind === "channel" || t.kind === "link") && !opened;
  return (
    <Glass className="flex items-center gap-3 p-3">
      <div className="glass-mint flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
        <Icon className="h-6 w-6" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold">{t.title}</p>
        <Amount value={t.reward} className="text-[13px] font-medium text-sun" />
        {t.progress !== null && !t.claimed && (
          <div className="mt-1.5 flex items-center gap-2">
            <Progress value={progress / t.target} className="h-1.5" />
            <span className="shrink-0 text-[11px] text-muted-foreground">
              {Math.min(progress, t.target)}/{t.target}
            </span>
          </div>
        )}
      </div>
      {t.claimed ? (
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="h-4 w-4" />
        </span>
      ) : reached && !needsVisit ? (
        <Button size="sm" variant="orange" onClick={onClaim} disabled={busy}>
          {t.kind === "channel" ? "Check" : "Claim"}
        </Button>
      ) : (
        <Button size="sm" variant="sage" onClick={onOpen}>
          {t.kind === "invite" ? "Invite" : t.kind === "ads" ? "Watch" : "Go"}
        </Button>
      )}
    </Glass>
  );
}
