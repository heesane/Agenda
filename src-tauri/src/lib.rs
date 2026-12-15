// 나날 데스크톱 셸.
// - 창은 Vercel 에 올린 같은 Next 앱을 띄운다 (개발 중에는 localhost:3000).
// - 창을 닫으면 숨기고 트레이에 남는다. 알림 큐를 보고 있어야 OS 알림을 띄울 수 있기 때문이다.
// - 로그인할 때 자동 실행, 두 번 실행하면 기존 창을 앞으로.
// - Google 연결은 기본 브라우저에서 한다 (opener). 끝나면 웹이 agenda://auth/callback?code=… 로 앱을 부르고,
//   여기서 그 code 를 메인 창의 /auth/callback 으로 넘겨 앱 세션(PKCE 쿠키)으로 마무리한다 (deep-link).
// - 업데이트: 설정 화면이 GitHub 최신 릴리스의 latest.json 을 보고 받아서 설치한 뒤 다시 시작한다 (updater + process).
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, WindowEvent,
};

/// 앱이 띄우는 웹 앱 주소. shell/config.js · capabilities/remote.json 과 맞춘다. 첫 번째가 기본값.
/// 예전 주소(vercel.app)는 업데이트 직후 창이 아직 그 주소에 있을 수 있어서 남겨 둔다
const APP_ORIGINS: [&str; 3] = ["https://nanal.me", "https://agenda-one-tau-42.vercel.app", "http://localhost:3000"];

/// agenda://auth/callback?code=…&next=… 를 받아 메인 창을 웹 앱의 /auth/callback 으로 보낸다.
/// code 는 앱 창에서 시작한 PKCE 흐름의 것이라 앱 쿠키(code_verifier)가 있어야만 바뀐다. 다른 값은 무시한다.
fn handle_deep_link(app: &tauri::AppHandle, url: &tauri::Url) {
    if url.scheme() != "agenda" || url.host_str() != Some("auth") || url.path() != "/callback" {
        return;
    }
    let Some(code) = url.query_pairs().find(|(k, _)| k == "code").map(|(_, v)| v.into_owned()) else {
        return;
    };
    let next = url
        .query_pairs()
        .find(|(k, _)| k == "next")
        .map(|(_, v)| v.into_owned())
        .filter(|n| n.starts_with('/') && !n.starts_with("//"))
        .unwrap_or_else(|| "/settings".into());
    let Some(window) = app.get_webview_window("main") else { return };
    // 지금 띄운 주소가 알려진 웹 앱이면 그쪽, 아니면(오프라인 화면 등) 배포 주소로
    let origin = window
        .url()
        .ok()
        .map(|u| u.origin().ascii_serialization())
        .filter(|o| APP_ORIGINS.contains(&o.as_str()))
        .unwrap_or_else(|| APP_ORIGINS[0].to_string());
    let Ok(mut target) = tauri::Url::parse(&format!("{origin}/auth/callback")) else { return };
    target.query_pairs_mut().append_pair("code", &code).append_pair("next", &next);
    let _ = window.navigate(target);
    show_main(app);
}

fn show_main(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| show_main(app)))
            .plugin(tauri_plugin_autostart::init(
                tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                Some(vec!["--hidden"]),
            ))
            .plugin(tauri_plugin_deep_link::init())
            .plugin(tauri_plugin_opener::init())
            .plugin(tauri_plugin_updater::Builder::new().build())
            .plugin(tauri_plugin_process::init());
    }

    builder
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            #[cfg(desktop)]
            {
                use tauri_plugin_autostart::ManagerExt;
                // 처음 실행하면 로그인 시 자동 실행을 켠다 (트레이에서 알림을 받으려면 떠 있어야 한다).
                // 개발 빌드(target/debug)는 등록하지 않는다 — 지워질 바이너리를 로그인 항목에 남기지 않기 위해.
                if !cfg!(debug_assertions) {
                    let autostart = app.autolaunch();
                    if !autostart.is_enabled().unwrap_or(false) {
                        let _ = autostart.enable();
                    }
                }
                // 자동 실행으로 켜졌으면 창 없이 트레이에만
                if std::env::args().any(|a| a == "--hidden") {
                    if let Some(w) = app.get_webview_window("main") {
                        let _ = w.hide();
                    }
                }
            }

            #[cfg(desktop)]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                let handle = app.handle().clone();
                app.deep_link().on_open_url(move |event| {
                    for url in event.urls() {
                        handle_deep_link(&handle, &url);
                    }
                });
                // 링크로 앱이 처음 켜졌을 때
                if let Ok(Some(urls)) = app.deep_link().get_current() {
                    for url in urls {
                        handle_deep_link(app.handle(), &url);
                    }
                }
            }

            let open = MenuItem::with_id(app, "open", "나날 열기", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "종료", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            let mut tray = TrayIconBuilder::with_id("agenda-tray")
                .tooltip("나날")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // 닫기 버튼은 종료가 아니라 숨기기
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Agenda");
}
