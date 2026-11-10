import { createFileRoute } from "@tanstack/react-router";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-telegram-init-data",
  "Access-Control-Max-Age": "86400",
};

// Mini app API. Every call is authenticated by verifying Telegram initData on the server.
export const Route = createFileRoute("/api/public/orange/app")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const { handleApp } = await import("@/server/orange/app.server");
        return handleApp(request);
      },
    },
  },
});
