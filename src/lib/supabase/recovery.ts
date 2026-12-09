import "server-only";
// 비밀번호 재설정 메일의 링크로 들어온 표시. /auth/confirm 이 recovery 로 확인하면 사용자 id 를 담아 쓴다.
// 새 비밀번호는 이 쿠키가 있고 지금 로그인한 사용자와 같을 때만 받는다. 로그인만 한 상태로는 비밀번호를 못 바꾼다.
import { cookies } from "next/headers";

const NAME = "agenda-recovery";
const MAX_AGE_S = 15 * 60;

export async function markRecovery(userId: string) {
  (await cookies()).set(NAME, userId, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: MAX_AGE_S });
}

export async function recoveryUserId(): Promise<string | null> {
  return (await cookies()).get(NAME)?.value ?? null;
}

export async function clearRecovery() {
  (await cookies()).delete(NAME);
}
