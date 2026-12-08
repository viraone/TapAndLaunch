import { CLIENT_CHAT_OWNER_NAME } from "@/lib/client-requests/config";

/** An unknown, revoked or switched-off link: 404 with a plain explanation instead of Next's bare default page. */
export default function ClientRequestNotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-neutral-100 px-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-neutral-950">This link isn&rsquo;t available</h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-neutral-600">
        It may have been replaced. Ask {CLIENT_CHAT_OWNER_NAME} for a new one.
      </p>
    </main>
  );
}
