/** Runtime env (validated shape, safe defaults). */
export const env = {
  authEnabled: import.meta.env.VITE_AUTH_ENABLED === 'true',
  basePath: (import.meta.env.VITE_BASE_PATH as string | undefined) ?? '/',
} as const;
