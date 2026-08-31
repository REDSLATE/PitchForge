import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";

import appCss from "~/styles/app.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "PitchForge — AI proposal & quote generator for freelancers" },
      {
        name: "description",
        content:
          "Paste a client brief and get a polished, branded project proposal — scope, timeline, and pricing — in seconds, not hours. Built for freelancers and small agencies.",
      },
      { name: "theme-color", content: "#4f46e5" },
      { property: "og:title", content: "PitchForge — Proposals in seconds, not hours" },
      {
        property: "og:description",
        content:
          "Turn a pasted client brief into a polished, branded proposal in seconds. Your rates, your brand.",
      },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      {
        rel: "preconnect",
        href: "https://fonts.googleapis.com",
      },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap",
      },
      {
        rel: "icon",
        href: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect x='1' y='1' width='30' height='30' rx='9' fill='%234f46e5'/><path d='M10 9v14M10 16h6a3.5 3.5 0 0 0 0-7h-6M16 16l4 7' stroke='white' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/></svg>",
      },
    ],
  }),
  notFoundComponent: () => (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-2 bg-white px-6 text-center">
      <p className="text-4xl font-extrabold text-gray-900">404</p>
      <p className="text-sm text-gray-500">That page doesn't exist. Try the homepage.</p>
      <a href="/" className="mt-2 text-sm font-semibold text-brand-600 hover:underline">
        Back to PitchForge
      </a>
    </div>
  ),
  component: RootComponent,
});

function RootComponent() {
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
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
