import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const app = new URL(request.url).searchParams.get("app");
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!app || !uuidRegex.test(app)) {
    return new NextResponse(null, { status: 404 });
  }

  const start = `/dashboard/apps/${app}/requests`;

  const manifest = {
    name: "Client chat",
    short_name: "Client chat",
    id: start,
    start_url: start,
    scope: "/dashboard/",
    display: "standalone",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    icons: [
      {
        src: "/owner-icon?size=192",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/owner-icon?size=512",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
    },
  });
}
