import "server-only";
// 서버(Route Handler·Server Action)용 Supabase 클라이언트. 요청 쿠키로 사용자를 확인한다.
// 세션 쿠키는 여기와 proxy 만 쓰고 전부 HttpOnly (cookies.ts). 로컬 http://localhost 도 Secure 쿠키를 받는다.
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "../env";
import { authCookieOptions } from "./cookies";

export async function getServerSupabase() {
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, { ...options, ...authCookieOptions(true) });
        } catch {
          // Server Component 에서 부르면 쿠키를 쓸 수 없다. proxy 가 갱신을 맡는다.
        }
      },
    },
  });
}
