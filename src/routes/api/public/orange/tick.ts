import { createFileRoute } from "@tanstack/react-router";

// Runs scheduled Orange work that is already due (daily pushes, gifts, community posts,
// payment checks). Idempotent and time-gated, so extra calls never send anything early.
async function run() {
  const { db } = await import("@/server/orange/db.server");
  const { runDueJobs } = await import("@/server/orange/jobs.server");
  const result = await runDueJobs(await db(), 20_000);
  return Response.json(result);
}

export const Route = createFileRoute("/api/public/orange/tick")({
  server: {
    handlers: {
      GET: run,
      POST: run,
    },
  },
});
