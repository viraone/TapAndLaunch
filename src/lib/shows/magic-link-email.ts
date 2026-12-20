function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildShowMagicLinkUrl(origin: string, appId: string, tokenHash: string, type: string = "magiclink"): string {
  const cleanOrigin = origin.replace(/\/$/, "");
  const nextPath = `/shows/${appId}`;
  const encodedTokenHash = encodeURIComponent(tokenHash);
  const encodedNext = encodeURIComponent(nextPath);
  const encodedType = encodeURIComponent(type);
  return `${cleanOrigin}/auth/confirm?token_hash=${encodedTokenHash}&type=${encodedType}&next=${encodedNext}`;
}

export function renderShowSignInEmail(input: { appName: string; signInUrl: string }): { subject: string; html: string } {
  const subject = `Sign in to manage ${input.appName} shows`;
  const escapedAppName = escapeHtml(input.appName);
  const escapedSignInUrl = escapeHtml(input.signInUrl);

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Sign in to manage ${escapedAppName} shows</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <h2>Sign in to manage ${escapedAppName} shows</h2>
    <p>Click the button below to sign in. This link is valid for a short time.</p>
    <div style="margin: 30px 0;">
      <a href="${escapedSignInUrl}" style="background-color: #000; color: #fff; padding: 12px 24px; text-decoration: none; border-radius: 4px; display: inline-block;">Sign in to manage shows</a>
    </div>
    <p>If the button doesn't work, copy and paste this link into your browser:</p>
    <p style="word-break: break-all;">
      <a href="${escapedSignInUrl}">${escapedSignInUrl}</a>
    </p>
    <p style="font-size: 12px; color: #666;">
      This one-time link expires shortly and works on any device.
    </p>
  </div>
</body>
</html>
  `.trim();

  return { subject, html };
}
