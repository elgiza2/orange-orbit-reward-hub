import { createFileRoute } from "@tanstack/react-router";
import { ORANGE } from "@/lib/orange/config";

// Called by Vercel Cron on the frontend deployment: keeps poking the Orange backend's tick
// until today's due work has finished (or about four minutes pass).
export const Route = createFileRoute("/api/public/orange/relay")({
  server: {
    handlers: {
      GET: async () => {
        const started = Date.now();
        let rounds = 0;
        let done = false;
        while (!done && Date.now() - started < 240_000) {
          rounds++;
          const res = await fetch(`${ORANGE.backendUrl}/api/public/orange/tick`, { method: "POST" });
          if (!res.ok) {
            const body = await res.text();
            console.error(`[orange] tick failed [${res.status}]: ${body}`);
            return Response.json({ ok: false, status: res.status, body: body.slice(0, 300), rounds }, { status: 502 });
          }
          done = Boolean(((await res.json()) as { done?: boolean }).done);
        }
        return Response.json({ ok: true, done, rounds });
      },
    },
  },
});
