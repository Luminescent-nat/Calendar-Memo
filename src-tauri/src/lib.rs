use tauri::{Manager, Emitter};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{TrayIconBuilder, TrayIconEvent, MouseButton, MouseButtonState};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};
use tauri_plugin_autostart::MacosLauncher;
use std::sync::Mutex;
use std::str::FromStr;

// 全局状态：存储当前快捷键字符串
struct ShortcutState {
    current: Mutex<String>,
}

// Tauri 命令：前端设置新快捷键后，通知后端重新注册
#[tauri::command]
fn update_shortcut(app: tauri::AppHandle, shortcut_str: String) -> Result<(), String> {
    let state = app.state::<ShortcutState>();
    let old = state.current.lock().unwrap().clone();
    if !old.is_empty() {
        if let Ok(old_shortcut) = Shortcut::from_str(&old) {
            let _ = app.global_shortcut().unregister(old_shortcut);
        }
    }
    if !shortcut_str.is_empty() {
        let shortcut = Shortcut::from_str(&shortcut_str)
            .map_err(|e| format!("无效的快捷键格式: {}", e))?;
        let app_handle = app.clone();
        app.global_shortcut()
            .on_shortcut(shortcut, move |_app, _shortcut, event| {
                if event.state == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                    if let Some(window) = app_handle.get_webview_window("main") {
                        let visible = window.is_visible().unwrap_or(false);
                        if visible {
                            let _ = window.hide();
                        } else {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                    }
                }
            })
            .map_err(|e| format!("注册快捷键失败: {}", e))?;
    }
    *state.current.lock().unwrap() = shortcut_str;
    Ok(())
}

// Tauri 命令：切换「固定到桌面」
#[tauri::command]
fn set_pinned_to_desktop(app: tauri::AppHandle, pinned: bool) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        if pinned {
            let _ = window.set_always_on_bottom(true);
            let _ = window.set_always_on_top(false);
        } else {
            let _ = window.set_always_on_bottom(false);
        }
        Ok(())
    } else {
        Err("找不到主窗口".to_string())
    }
}

/// 辅助函数：显示并聚焦主窗口
fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(ShortcutState {
            current: Mutex::new(String::new()),
        })
        .setup(|app| {
            // 构建系统托盘菜单
            let settings_i = MenuItem::with_id(app, "settings", "设置", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&settings_i, &quit_i])?;

            let _tray = TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("精美日历")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "quit" => { app.exit(0); }
                    "settings" => {
                        show_main_window(app);
                        let _ = app.emit("open-settings", ());
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| match event {
                    TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } => { show_main_window(tray.app_handle()); }
                    _ => {}
                })
                .build(app)?;

            // 启动时注册默认快捷键
            let default_shortcut_str = "CommandOrControl+Alt+C";
            let state = app.state::<ShortcutState>();
            *state.current.lock().unwrap() = default_shortcut_str.to_string();
            if let Ok(shortcut) = Shortcut::from_str(default_shortcut_str) {
                let app_handle = app.handle().clone();
                app.global_shortcut()
                    .on_shortcut(shortcut, move |_app, _shortcut, event| {
                        if event.state == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                            if let Some(window) = app_handle.get_webview_window("main") {
                                let visible = window.is_visible().unwrap_or(false);
                                if visible { let _ = window.hide(); }
                                else {
                                    let _ = window.show();
                                    let _ = window.unminimize();
                                    let _ = window.set_focus();
                                }
                            }
                        }
                    })
                    .unwrap_or_else(|e| eprintln!("默认快捷键注册失败: {}", e));
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![update_shortcut, set_pinned_to_desktop])
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_dialog::init())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
