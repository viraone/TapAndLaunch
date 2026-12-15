// TEMPORARY (2026-12-14): one-time sealed export of the production settings for the move off Vercel.
// The values leave only as ciphertext for a public key whose private half exists on the new server
// alone, and only for a caller holding a one-time token (stored here as a hash). Delete after use.
import { constants, createCipheriv, createHash, publicEncrypt, randomBytes, timingSafeEqual } from "node:crypto";

export const dynamic = "force-dynamic";

const TOKEN_SHA256 = "c22c8bd21c5122da63614ae8832dfedd3072abd6400caa7ac2fecd206dd96ed1";

const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEAxadJ9vTi+nkP1XJJYTeI
Kj/TykcwUs3tyWXmD36A5Q2aeZqgB+gTV5Gz4ekxdhtqe+0SakEEJuChfJBw+vt9
PZzGRsDfXp77f3q0c5yFlCOmabnLvJ0H7Wjd9p6dAMaZ8pviiuAmnAMT8M/FRWJf
7vUtJ19tRv7A/lS21ifLHzflX1jYo7AZqu2rQFmjESRp/A+/wVnfxAynSNlLefJ2
QXsKemo2aZe285jGOCNFfm16p+UNfxMcGoGNNtRPKefoZiY+AUEu1NBC/DQo5zbX
qyXonrUa5T6QWIuf6OrNrpfqBoXJIV9aXJA2NQhCbd8sD6Ig4Vba/YN8UxMGQZ++
ogyBCCzBM/YmiYrOCWRKKx59RDAas+9CGezo0kj8ZFLq6QOC0zv9b6yg5YfCNnT5
mTv3L+05pEGueJn/psp2FqswCDg5vBKnWo+TLyEhqkQEZiihD8T2vs9WvJ9VewF4
zgnUD3MwfLtq+3zFHKwpMrVK+ziCe+1EuTrxvd6xzLsWcx63/oD8LWaWjfKK6VS5
nbrsFDu4Sdzq9VHCHCvDb+JsiwpQY87PpFO+vViKHLJD7ObKTQDhYGQDlw0vmrfZ
dAQumc3nvbnWaOXnJgsYJHvv6DsrhqPTyolqDilRraq14Lbm6D/GHdr+vCXA7wjK
guveZhrsqIHroRPxXbVnvmcCAwEAAQ==
-----END PUBLIC KEY-----`;

const NAMES = `CLIENT_CHANGE_APP_IDS CLIENT_REQUEST_APP_IDS CLIENT_REQUEST_WORKER_KEY STUDIO_CHAT_APP_IDS
STUDIO_AI_URL STUDIO_AI_KEY GEMINI_API_KEY AZURE_SPEECH_KEY AZURE_SPEECH_TTS_URL AZURE_SPEECH_STT_URL
AZURE_SPEECH_REGION CRON_SECRET GOOGLE_OAUTH_CLIENT_SECRET GOOGLE_TOKEN_ENC_KEY GOOGLE_OAUTH_CLIENT_ID
DEEPSEEK_API_KEY NAMESILO_API_KEY BILLING_ENFORCED STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET
STRIPE_BILLING_WEBHOOK_SECRET NEXT_PUBLIC_CODE_APPS_DOMAIN VAPID_PRIVATE_KEY RESEND_FROM_EMAIL RESEND_API_KEY
NEXT_PUBLIC_VAPID_PUBLIC_KEY VAPID_CONTACT GOOGLE_MAPS_API_KEY NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY MEMBER_SESSION_SECRET NEXT_PUBLIC_ROOT_DOMAIN`.split(/\s+/);

export async function GET(request: Request) {
  const given = createHash("sha256").update(request.headers.get("x-export-token") ?? "").digest();
  if (!timingSafeEqual(given, Buffer.from(TOKEN_SHA256, "hex"))) return new Response("Not found", { status: 404 });

  const env: Record<string, string | undefined> = process.env;
  const values = Object.fromEntries(NAMES.flatMap((name) => (env[name] === undefined ? [] : [[name, env[name]]])));
  const key = randomBytes(32);
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-256-cbc", key, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(values), "utf8"), cipher.final()]);
  const wrapped = publicEncrypt(
    { key: PUBLIC_KEY, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    Buffer.concat([key, iv]),
  );
  return Response.json(
    { wrapped: wrapped.toString("base64"), data: data.toString("base64") },
    { headers: { "cache-control": "no-store" } },
  );
}
