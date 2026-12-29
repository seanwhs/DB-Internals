import { useEffect, useState, type ReactNode } from 'react';
import { env } from '../lib/env';

/**
 * Optional Clerk auth (§4.1). With VITE_AUTH_ENABLED=false (the default)
 * this is a pass-through and zero auth code ships. When enabled without
 * @clerk/react installed (or on Clerk init failure), the app renders in
 * anonymous mode with a non-blocking banner — learning content stays 100% public.
 *
 * Full enablement (documented in DEPLOY.md):
 *   1. pnpm add @clerk/react
 *   2. wrap children in <ClerkProvider publishableKey={...}>
 *   3. gate only personal notes/bookmarks — never lesson content.
 */

function AuthUnavailableBanner(): ReactNode {
  return (
    <div
      role="status"
      className="border-b border-warn/30 bg-warn/10 px-4 py-2 text-center text-sm text-ink"
    >
      Sign-in unavailable — learning content remains fully available.
    </div>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!env.authEnabled) return;
    // Dynamic specifier + @vite-ignore: the optional dependency may not be
    // installed; a runtime failure degrades to anonymous mode instead of
    // breaking the build or the page.
    const mod = '@clerk/react';
    import(/* @vite-ignore */ mod).catch(() => setFailed(true));
  }, []);

  if (!env.authEnabled) return <>{children}</>;
  if (failed) {
    return (
      <>
        <AuthUnavailableBanner />
        {children}
      </>
    );
  }
  return <>{children}</>;
}

export function isAuthEnabled(): boolean {
  return env.authEnabled;
}
