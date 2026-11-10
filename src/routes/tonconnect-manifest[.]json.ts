import { createFileRoute } from "@tanstack/react-router";

// TON Connect manifest, built from whichever host serves the app.
export const Route = createFileRoute("/tonconnect-manifest.json")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = new URL(request.url).origin.replace(/^http:/, "https:");
        return Response.json(
          { url: origin, name: "Orange", iconUrl: `${origin}/images/orange-icon.png` },
          { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=3600" } },
        );
      },
    },
  },
});
