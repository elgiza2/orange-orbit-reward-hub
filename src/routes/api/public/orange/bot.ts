import { createFileRoute } from "@tanstack/react-router";

// Telegram webhook for the Orange bot; verified by the X-Telegram-Bot-Api-Secret-Token header.
export const Route = createFileRoute("/api/public/orange/bot")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleBot } = await import("@/server/orange/bot.server");
        return handleBot(request);
      },
    },
  },
});
