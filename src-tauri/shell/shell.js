// 배포 주소에 닿으면 그쪽으로 넘어가고, 안 되면 "연결 없음" 화면을 보여 준다.
(function () {
  const url = window.AGENDA_URL;
  const checking = document.getElementById("checking");
  const offline = document.getElementById("offline");

  async function tryOpen() {
    checking.hidden = false;
    offline.hidden = true;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      await fetch(url + "/manifest.webmanifest", { mode: "no-cors", cache: "no-store", signal: controller.signal });
      clearTimeout(timer);
      window.location.replace(url + "/today");
    } catch {
      checking.hidden = true;
      offline.hidden = false;
    }
  }

  document.getElementById("retry").addEventListener("click", tryOpen);
  window.addEventListener("online", tryOpen);
  tryOpen();
})();
