interface ImportMeta {
  readonly env: {
    readonly PROD: boolean;
    readonly VITE_SUPABASE_URL?: string;
    readonly VITE_SUPABASE_KEY?: string;
  };
}
