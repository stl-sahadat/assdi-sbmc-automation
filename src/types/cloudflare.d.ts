declare module 'cloudflare:workers' {
  export const env: {
    DB?: unknown;
    ASSETS?: { fetch: typeof fetch };
    JWT_SECRET?: string;
    QR_HMAC_SECRET?: string;
    NEXT_PUBLIC_APP_NAME?: string;
    TZ?: string;
    [key: string]: unknown;
  };
}
