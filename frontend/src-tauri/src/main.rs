// windows_subsystem temporarily disabled for debugging
// #![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

const ISWI_URL: &str = "https://home.iswi.co.za";

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::default().build())
        .setup(|app| {
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(500));
                if let Some(window) = handle.get_webview_window("main") {
                    if let Ok(url) = ISWI_URL.parse::<url::Url>() {
                        let _ = window.navigate(url);
                    }
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
