mod commands;
mod models;
mod storage;

use chrono::{Local, Timelike};
use commands::{
    register_shortcut_internal, show_main_internal, toggle_floating_internal, EVENT_DATA_CHANGED,
};
use std::time::Duration;
use storage::{persist_store, AppState};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_notification::NotificationExt;

fn parse_hhmm(s: &str) -> Option<i32> {
    let mut parts = s.split(':');
    let h: i32 = parts.next()?.trim().parse().ok()?;
    let m: i32 = parts.next()?.trim().parse().ok()?;
    if (0..=23).contains(&h) && (0..=59).contains(&m) {
        Some(h * 60 + m)
    } else {
        None
    }
}

fn spawn_reminder_worker(app_handle: tauri::AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(15));

        let now = Local::now();
        let today = now.format("%Y-%m-%d").to_string();
        let now_mins = (now.hour() as i32) * 60 + (now.minute() as i32);

        let mut due_messages: Vec<(String, String)> = Vec::new();

        {
            let state = app_handle.state::<AppState>();
            if let Ok(mut guard) = state.inner.lock() {
                let mut changed = false;
                for task in &mut guard.data.tasks {
                    if task.date == today && !task.completed && !task.reminded {
                        if let (Some(start), Some(before)) =
                            (&task.start_time, task.remind_before_minutes)
                        {
                            if let Some(start_mins) = parse_hhmm(start) {
                                let trigger_mins = start_mins - before;
                                if now_mins >= trigger_mins && now_mins <= start_mins + 5 {
                                    task.reminded = true;
                                    changed = true;
                                    let time_label = match &task.end_time {
                                        Some(end) => format!("{} - {}", start, end),
                                        None => start.clone(),
                                    };
                                    due_messages.push((task.title.clone(), time_label));
                                }
                            }
                        }
                    }
                }
                if changed {
                    let _ = persist_store(&mut guard);
                }
            };
        }

        if !due_messages.is_empty() {
            for (title, time_label) in &due_messages {
                let body = format!("{}  {}", time_label, title);
                let _ = app_handle
                    .notification()
                    .builder()
                    .title("随心 · 日程提醒")
                    .body(body)
                    .show();
            }
            let _ = app_handle.emit(EVENT_DATA_CHANGED, ());
            let _ = app_handle.emit("suixin://reminder-fired", due_messages);
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // 随心为纯离线本地应用，禁用 WebView2 系统代理，避免代理软件拦截 ipc.localhost 导致卡加载
    #[cfg(target_os = "windows")]
    {
        std::env::set_var(
            "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
            "--no-proxy-server",
        );
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            let _ = show_main_internal(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            let config_dir = app
                .path()
                .app_config_dir()
                .map_err(|e| format!("获取配置目录失败: {}", e))?;
            let default_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("获取数据目录失败: {}", e))?
                .join("data");

            let app_state = AppState::initialize(config_dir, default_data_dir)
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;

            let (shortcut, always_on_top) = {
                let guard = app_state.inner.lock().unwrap();
                (
                    guard.data.settings.global_shortcut.clone(),
                    guard.data.settings.floating_always_on_top,
                )
            };

            // 必须先注册 AppState，再创建窗口，彻底避免前端首屏加载快于 manage() 导致的 state not managed 竞态
            app.manage(app_state);

            let mut main_builder =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .title("随心")
                    .inner_size(1160.0, 740.0)
                    .min_inner_size(880.0, 580.0)
                    .center()
                    .resizable(true)
                    .visible(true);
            #[cfg(target_os = "windows")]
            {
                main_builder = main_builder.additional_browser_args("--no-proxy-server");
            }
            if let Some(icon) = app.default_window_icon() {
                main_builder = main_builder.icon(icon.clone())?;
            }
            main_builder.build()?;

            let mut floating_builder = WebviewWindowBuilder::new(
                app,
                "floating",
                WebviewUrl::App("index.html?mode=floating".into()),
            )
            .title("随心 · 悬浮清单")
            .inner_size(330.0, 470.0)
            .min_inner_size(270.0, 320.0)
            .resizable(true)
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .always_on_top(always_on_top)
            .skip_taskbar(true)
            .visible(false);
            #[cfg(target_os = "windows")]
            {
                floating_builder = floating_builder.additional_browser_args("--no-proxy-server");
            }
            if let Some(icon) = app.default_window_icon() {
                floating_builder = floating_builder.icon(icon.clone())?;
            }
            floating_builder.build()?;

            // Register global shortcut (ignore conflict errors softly on startup)
            let _ = register_shortcut_internal(app.handle(), &shortcut);

            // Build system tray menu
            let show_item = MenuItem::with_id(app, "show_main", "打开随心主窗口", true, None::<&str>)?;
            let float_item =
                MenuItem::with_id(app, "toggle_floating", "显示/隐藏悬浮清单", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出随心", true, None::<&str>)?;
            let tray_menu = Menu::with_items(app, &[&show_item, &float_item, &sep, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::with_id("suixin-tray")
                .menu(&tray_menu)
                .tooltip("随心 — 工作计划与每日总结")
                .show_menu_on_left_click(false)
                .on_menu_event(|app_handle, event| match event.id.as_ref() {
                    "show_main" => {
                        let _ = show_main_internal(app_handle);
                    }
                    "toggle_floating" => {
                        let _ = toggle_floating_internal(app_handle);
                    }
                    "quit" => {
                        app_handle.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let _ = show_main_internal(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            tray_builder.build(app)?;

            // Start background reminder ticker
            spawn_reminder_worker(app.handle().clone());

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let label = window.label();
                if label == "floating" {
                    api.prevent_close();
                    let _ = window.hide();
                } else if label == "main" {
                    let close_to_tray = window
                        .app_handle()
                        .state::<AppState>()
                        .inner
                        .lock()
                        .map(|g| g.data.settings.close_to_tray)
                        .unwrap_or(true);
                    if close_to_tray {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_all_data,
            commands::create_task,
            commands::update_task,
            commands::delete_task,
            commands::add_subtask,
            commands::update_subtask,
            commands::delete_subtask,
            commands::create_memo,
            commands::update_memo,
            commands::delete_memo,
            commands::batch_update_tasks,
            commands::batch_delete_tasks,
            commands::reorder_tasks,
            commands::postpone_unfinished_tasks,
            commands::save_daily_summary,
            commands::add_attachments,
            commands::delete_attachment,
            commands::read_attachment_preview,
            commands::open_attachment_external,
            commands::reveal_attachment_in_folder,
            commands::log_pomodoro_session,
            commands::generate_export_text,
            commands::save_export_to_file,
            commands::update_settings,
            commands::change_data_dir,
            commands::open_data_dir,
            commands::toggle_floating_window,
            commands::show_main_window,
            commands::set_floating_always_on_top,
        ])
        .run(tauri::generate_context!())
        .expect("启动随心应用失败");
}
