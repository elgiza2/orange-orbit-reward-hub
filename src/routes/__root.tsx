import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Scene } from "@/components/orange/Scene";
import { Shell } from "@/components/orange/Shell";
import { Toaster } from "@/components/ui/sonner";
import { bootTelegram } from "@/lib/orange/telegram";
import { ORANGE } from "@/lib/orange/config";
import { startInAppAds } from "@/lib/orange/ads";

function NotFoundComponent() {
  return (
    <div className="flex min-h-[70dvh] items-center justify-center px-4">
      <div className="glass max-w-sm rounded-3xl p-8 text-center">
        <h1 className="font-display text-7xl text-foreground text-sky-shadow">404</h1>
        <p className="mt-3 text-foreground">This path wandered off the hill.</p>
        <Link to="/" className="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 font-medium text-primary-foreground shadow-pill">
          Back to mining
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-[70dvh] items-center justify-center px-4">
      <div className="glass max-w-sm rounded-3xl p-8 text-center">
        <h1 className="font-display text-3xl text-foreground text-sky-shadow">Oops, a hiccup</h1>
        <p className="mt-2 text-sm text-muted-foreground">Something went wrong. Try again in a moment.</p>
        <button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 font-medium text-primary-foreground shadow-pill"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no" },
      { title: "Orange — mine DOGS in Telegram" },
      { name: "description", content: "Orange is a Telegram mini app for mining DOGS with boosts, tasks, games and friends." },
      { name: "theme-color", content: "#5f9ad6" },
      { property: "og:title", content: "Orange — mine DOGS in Telegram" },
      { property: "og:description", content: "Mine DOGS every day with boosts, tasks, games and friends." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Grandstander:wght@900&family=Inter:wght@400;500;600&display=swap",
      },
      { rel: "preload", as: "image", href: ORANGE.scene.plate },
    ],
    scripts: [
      { src: "https://telegram.org/js/telegram-web-app.js" },
      { src: "https://libtl.com/sdk.js", "data-zone": ORANGE.monetagZone, "data-sdk": `show_${ORANGE.monetagZone}`, async: true },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    bootTelegram();
    if (!import.meta.env.DEV) startInAppAds();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <Scene />
      <Shell>
        <Outlet />
      </Shell>
      <Toaster />
    </QueryClientProvider>
  );
}
