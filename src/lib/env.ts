// 공개 환경 변수만 여기서 읽는다. 비밀값(service_role, VAPID 비밀키, Claude 키)은 클라이언트에 절대 오지 않는다.
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "",
  googleClientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "",
  /** Cloudflare Turnstile 사이트 키. 비우면 캡차를 쓰지 않는다 (Supabase 캡차도 꺼 둬야 한다) */
  turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "",
};

/** Supabase 값이 없으면 로컬 데모 모드로 돈다 */
export const isSupabaseConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey);
