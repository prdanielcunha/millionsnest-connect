/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CONNECT_USAGE_HISTORY_READ_ENABLED?: string;
  readonly VITE_CONNECT_LIVE_ENABLED?: string;
  readonly VITE_CONNECT_ORGANIZATION_USAGE_READ_ENABLED?: string;
  readonly VITE_CONNECT_NESTFINANCE_CERTIFIED_BALANCE_ENABLED?: string;
  readonly VITE_CONNECT_NESTFINANCE_COUNT_ASSIST_PREVIEW_ENABLED?: string;
  readonly VITE_FIREBASE_API_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
