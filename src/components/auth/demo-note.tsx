import Link from "next/link";

/** Supabase 환경 변수가 없을 때(데모 모드) 로그인·가입 폼 대신 보여 준다 */
export function DemoNote() {
  return (
    <div className="rounded-xl border border-dashed p-4 text-sm">
      <p className="font-medium">데모 모드예요</p>
      <p className="mt-1 text-muted-foreground">지금은 데모 모드라 로그인 없이 이 브라우저에 저장해요.</p>
      <Link href="/today" className="mt-3 inline-block underline underline-offset-4">
        앱 열기
      </Link>
    </div>
  );
}
