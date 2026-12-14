import { PageSpinner } from "@/components/ui/spinner";

// 요청 때 그리는 화면(/shared/…, /s/…)으로 옮길 때 서버 응답을 기다리는 동안 보인다. 앱 셸(메뉴)은 그대로 남는다
export default function AppLoading() {
  return <PageSpinner />;
}
