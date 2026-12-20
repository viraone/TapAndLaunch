import { describe, it, expect } from 'vitest';
import { buildShowMagicLinkUrl, renderShowSignInEmail } from './magic-link-email';

describe('buildShowMagicLinkUrl', () => {
  it('builds correct URL with encoded params and no localhost', () => {
    const origin = 'https://tapandlaunch.com/';
    const appId = 'app-123';
    const tokenHash = 'tok+1/2';
    
    const url = buildShowMagicLinkUrl(origin, appId, tokenHash);
    
    expect(url).toContain('https://tapandlaunch.com/auth/confirm');
    expect(url).toContain('type=magiclink');
    expect(url).toContain('token_hash=tok%2B1%2F2');
    expect(url).toContain('next=%2Fshows%2Fapp-123');
    expect(url).not.toContain('localhost');
  });

  it('defaults to type=magiclink and uses type=signup when provided', () => {
    const origin = 'https://tapandlaunch.com';
    const appId = 'app-123';
    const tokenHash = 'tok123';

    const defaultUrl = buildShowMagicLinkUrl(origin, appId, tokenHash);
    expect(defaultUrl).toContain('type=magiclink');

    const signupUrl = buildShowMagicLinkUrl(origin, appId, tokenHash, 'signup');
    expect(signupUrl).toContain('type=signup');
  });
});

describe('renderShowSignInEmail', () => {
  it('includes app name in subject and escapes HTML in HTML body', () => {
    const appName = 'My <script>App</script>';
    const signInUrl = 'https://example.com/auth/confirm?token_hash=abc';
    
    const { subject, html } = renderShowSignInEmail({ appName, signInUrl });
    
    expect(subject).toBe('Sign in to manage My <script>App</script> shows');
    
    // Check that the URL is present in an anchor tag
    expect(html).toContain(`<a href="${signInUrl}">`);
    
    // Check that the app name is escaped in the HTML body
    expect(html).toContain('My &lt;script&gt;App&lt;/script&gt;');
    expect(html).not.toContain('<script>App</script>');
  });
});
