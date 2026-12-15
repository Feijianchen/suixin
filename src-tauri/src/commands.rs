use crate::models::{
    AppSettings, AttachmentItem, AttachmentPreview, CreateTaskInput, DailySummary,
    LogPomodoroInput, MemoItem, PomodoroSession, StoreSnapshot, SubTaskItem, TaskItem,
    UpdateTaskInput,
};
use crate::storage::{
    copy_dir_recursive, load_store_from_dir, persist_store, sanitize_settings, AppState,
};
use chrono::Local;
use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_opener::OpenerExt;
use uuid::Uuid;

pub const EVENT_DATA_CHANGED: &str = "suixin://data-changed";

fn now_iso() -> String {
    Local::now().to_rfc3339()
}

fn emit_data_changed(app: &AppHandle) {
    let _ = app.emit(EVENT_DATA_CHANGED, ());
}

pub fn toggle_floating_internal(app: &AppHandle) -> Result<bool, String> {
    let win = app
        .get_webview_window("floating")
        .ok_or_else(|| "未找到悬浮窗实例".to_string())?;
    let visible = win.is_visible().map_err(|e| e.to_string())?;
    if visible {
        win.hide().map_err(|e| e.to_string())?;
        Ok(false)
    } else {
        win.show().map_err(|e| e.to_string())?;
        let _ = win.unminimize();
        let _ = win.set_focus();
        Ok(true)
    }
}

pub fn show_main_internal(app: &AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        win.show().map_err(|e| e.to_string())?;
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
    Ok(())
}

pub fn register_shortcut_internal(app: &AppHandle, shortcut: &str) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let trimmed = shortcut.trim();
    if trimmed.is_empty() {
        return Ok(());
    }
    gs.on_shortcut(trimmed, |app_handle, _shortcut, event| {
        if event.state() == ShortcutState::Pressed {
            let _ = toggle_floating_internal(app_handle);
        }
    })
    .map_err(|e| format!("注册全局快捷键 '{}' 失败: {}", trimmed, e))
}

#[tauri::command]
pub fn get_all_data(state: State<'_, AppState>) -> Result<StoreSnapshot, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    Ok(StoreSnapshot {
        data: guard.data.clone(),
        data_dir: guard.data_dir.to_string_lossy().to_string(),
    })
}

#[tauri::command]
pub fn create_task(
    app: AppHandle,
    state: State<'_, AppState>,
    input: CreateTaskInput,
) -> Result<TaskItem, String> {
    let title = input.title.trim().to_string();
    if title.is_empty() {
        return Err("事件内容不能为空".to_string());
    }
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let max_order = guard
        .data
        .tasks
        .iter()
        .filter(|t| t.date == input.date)
        .map(|t| t.sort_order)
        .max()
        .unwrap_or(-1);

    let ts = now_iso();
    let task = TaskItem {
        id: Uuid::new_v4().to_string(),
        date: input.date,
        title,
        note: input.note.trim().to_string(),
        start_time: input.start_time.filter(|s| !s.trim().is_empty()),
        end_time: input.end_time.filter(|s| !s.trim().is_empty()),
        remind_before_minutes: input.remind_before_minutes,
        reminded: false,
        completed: false,
        subtasks: Vec::new(),
        sort_order: max_order + 1,
        created_at: ts.clone(),
        updated_at: ts,
    };
    guard.data.tasks.push(task.clone());
    persist_store(&mut guard)?;
    drop(guard);
    emit_data_changed(&app);
    Ok(task)
}

#[tauri::command]
pub fn update_task(
    app: AppHandle,
    state: State<'_, AppState>,
    input: UpdateTaskInput,
) -> Result<TaskItem, String> {
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let updated = {
        let task = guard
            .data
            .tasks
            .iter_mut()
            .find(|t| t.id == input.id)
            .ok_or_else(|| "未找到该任务".to_string())?;

        if let Some(date) = input.date {
            if task.date != date {
                task.date = date;
                task.reminded = false;
            }
        }
        if let Some(title) = input.title {
            let trimmed = title.trim().to_string();
            if trimmed.is_empty() {
                return Err("事件内容不能为空".to_string());
            }
            task.title = trimmed;
        }
        if let Some(note) = input.note {
            task.note = note.trim().to_string();
        }
        if let Some(start_opt) = input.start_time {
            let normalized = start_opt.filter(|s| !s.trim().is_empty());
            if task.start_time != normalized {
                task.start_time = normalized;
                task.reminded = false;
            }
        }
        if let Some(end_opt) = input.end_time {
            task.end_time = end_opt.filter(|s| !s.trim().is_empty());
        }
        if let Some(remind_opt) = input.remind_before_minutes {
            if task.remind_before_minutes != remind_opt {
                task.remind_before_minutes = remind_opt;
                task.reminded = false;
            }
        }
        if let Some(completed) = input.completed {
            task.completed = completed;
        }
        task.updated_at = now_iso();
        task.clone()
    };

    persist_store(&mut guard)?;
    drop(guard);
    emit_data_changed(&app);
    Ok(updated)
}

#[tauri::command]
pub fn delete_task(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let before = guard.data.tasks.len();
    guard.data.tasks.retain(|t| t.id != id);
    if guard.data.tasks.len() != before {
        persist_store(&mut guard)?;
        drop(guard);
        emit_data_changed(&app);
    }
    Ok(())
}

#[tauri::command]
pub fn add_subtask(
    app: AppHandle,
    state: State<'_, AppState>,
    task_id: String,
    title: String,
) -> Result<TaskItem, String> {
    let trimmed = title.trim().to_string();
    if trimmed.is_empty() {
        return Err("子任务内容不能为空".to_string());
    }
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let updated = {
        let task = guard
            .data
            .tasks
            .iter_mut()
            .find(|t| t.id == task_id)
            .ok_or_else(|| "未找到父任务".to_string())?;
        let ts = now_iso();
        task.subtasks.push(SubTaskItem {
            id: Uuid::new_v4().to_string(),
            title: trimmed,
            completed: false,
            created_at: ts.clone(),
        });
        task.updated_at = ts;
        task.clone()
    };
    persist_store(&mut guard)?;
    drop(guard);
    emit_data_changed(&app);
    Ok(updated)
}

#[tauri::command]
pub fn update_subtask(
    app: AppHandle,
    state: State<'_, AppState>,
    task_id: String,
    subtask_id: String,
    title: Option<String>,
    completed: Option<bool>,
) -> Result<TaskItem, String> {
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let updated = {
        let task = guard
            .data
            .tasks
            .iter_mut()
            .find(|t| t.id == task_id)
            .ok_or_else(|| "未找到父任务".to_string())?;
        let sub = task
            .subtasks
            .iter_mut()
            .find(|s| s.id == subtask_id)
            .ok_or_else(|| "未找到该子任务".to_string())?;
        if let Some(new_title) = title {
            let trimmed = new_title.trim().to_string();
            if trimmed.is_empty() {
                return Err("子任务内容不能为空".to_string());
            }
            sub.title = trimmed;
        }
        if let Some(done) = completed {
            sub.completed = done;
        }
        task.updated_at = now_iso();
        task.clone()
    };
    persist_store(&mut guard)?;
    drop(guard);
    emit_data_changed(&app);
    Ok(updated)
}

#[tauri::command]
pub fn delete_subtask(
    app: AppHandle,
    state: State<'_, AppState>,
    task_id: String,
    subtask_id: String,
) -> Result<TaskItem, String> {
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let updated = {
        let task = guard
            .data
            .tasks
            .iter_mut()
            .find(|t| t.id == task_id)
            .ok_or_else(|| "未找到父任务".to_string())?;
        task.subtasks.retain(|s| s.id != subtask_id);
        task.updated_at = now_iso();
        task.clone()
    };
    persist_store(&mut guard)?;
    drop(guard);
    emit_data_changed(&app);
    Ok(updated)
}

#[tauri::command]
pub fn create_memo(
    app: AppHandle,
    state: State<'_, AppState>,
    content: String,
    pinned: Option<bool>,
) -> Result<MemoItem, String> {
    let trimmed = content.trim().to_string();
    if trimmed.is_empty() {
        return Err("随心记内容不能为空".to_string());
    }
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let ts = now_iso();
    let item = MemoItem {
        id: Uuid::new_v4().to_string(),
        content: trimmed,
        pinned: pinned.unwrap_or(false),
        completed: false,
        completed_date: None,
        completed_at: None,
        created_at: ts.clone(),
        updated_at: ts,
    };
    guard.data.memos.push(item.clone());
    persist_store(&mut guard)?;
    drop(guard);
    emit_data_changed(&app);
    Ok(item)
}

#[tauri::command]
pub fn update_memo(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    content: Option<String>,
    pinned: Option<bool>,
    completed: Option<bool>,
) -> Result<MemoItem, String> {
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let updated = {
        let memo = guard
            .data
            .memos
            .iter_mut()
            .find(|m| m.id == id)
            .ok_or_else(|| "未找到该随心记".to_string())?;
        if let Some(new_content) = content {
            let trimmed = new_content.trim().to_string();
            if trimmed.is_empty() {
                return Err("随心记内容不能为空".to_string());
            }
            memo.content = trimmed;
        }
        if let Some(p) = pinned {
            memo.pinned = p;
        }
        if let Some(done) = completed {
            memo.completed = done;
            if done {
                let now = Local::now();
                memo.completed_date = Some(now.format("%Y-%m-%d").to_string());
                memo.completed_at = Some(now.to_rfc3339());
            } else {
                memo.completed_date = None;
                memo.completed_at = None;
            }
        }
        memo.updated_at = now_iso();
        memo.clone()
    };
    persist_store(&mut guard)?;
    drop(guard);
    emit_data_changed(&app);
    Ok(updated)
}

#[tauri::command]
pub fn delete_memo(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let before = guard.data.memos.len();
    guard.data.memos.retain(|m| m.id != id);
    if guard.data.memos.len() != before {
        persist_store(&mut guard)?;
        drop(guard);
        emit_data_changed(&app);
    }
    Ok(())
}

#[tauri::command]
pub fn batch_update_tasks(
    app: AppHandle,
    state: State<'_, AppState>,
    ids: Vec<String>,
    completed: bool,
) -> Result<(), String> {
    let id_set: HashSet<String> = ids.into_iter().collect();
    if id_set.is_empty() {
        return Ok(());
    }
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let ts = now_iso();
    let mut changed = false;
    for task in &mut guard.data.tasks {
        if id_set.contains(&task.id) {
            task.completed = completed;
            task.updated_at = ts.clone();
            changed = true;
        }
    }
    if changed {
        persist_store(&mut guard)?;
        drop(guard);
        emit_data_changed(&app);
    }
    Ok(())
}

#[tauri::command]
pub fn batch_delete_tasks(
    app: AppHandle,
    state: State<'_, AppState>,
    ids: Vec<String>,
) -> Result<(), String> {
    let id_set: HashSet<String> = ids.into_iter().collect();
    if id_set.is_empty() {
        return Ok(());
    }
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let before = guard.data.tasks.len();
    guard.data.tasks.retain(|t| !id_set.contains(&t.id));
    if guard.data.tasks.len() != before {
        persist_store(&mut guard)?;
        drop(guard);
        emit_data_changed(&app);
    }
    Ok(())
}

#[tauri::command]
pub fn reorder_tasks(
    app: AppHandle,
    state: State<'_, AppState>,
    date: String,
    ordered_ids: Vec<String>,
) -> Result<(), String> {
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    for (idx, id) in ordered_ids.iter().enumerate() {
        if let Some(task) = guard
            .data
            .tasks
            .iter_mut()
            .find(|t| t.date == date && &t.id == id)
        {
            task.sort_order = idx as i32;
        }
    }
    persist_store(&mut guard)?;
    drop(guard);
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn postpone_unfinished_tasks(
    app: AppHandle,
    state: State<'_, AppState>,
    from_date: String,
    to_date: String,
) -> Result<usize, String> {
    if from_date == to_date {
        return Ok(0);
    }
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let ts = now_iso();
    let mut count = 0usize;
    for task in &mut guard.data.tasks {
        if task.date == from_date && !task.completed {
            task.date = to_date.clone();
            task.reminded = false;
            task.updated_at = ts.clone();
            count += 1;
        }
    }
    if count > 0 {
        persist_store(&mut guard)?;
        drop(guard);
        emit_data_changed(&app);
    }
    Ok(count)
}

#[tauri::command]
pub fn save_daily_summary(
    app: AppHandle,
    state: State<'_, AppState>,
    date: String,
    content: String,
) -> Result<DailySummary, String> {
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let summary = DailySummary {
        date: date.clone(),
        content: content.clone(),
        updated_at: now_iso(),
    };
    if content.trim().is_empty() {
        guard.data.summaries.remove(&date);
    } else {
        guard.data.summaries.insert(date, summary.clone());
    }
    persist_store(&mut guard)?;
    drop(guard);
    emit_data_changed(&app);
    Ok(summary)
}

fn sanitize_filename(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            _ => c,
        })
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        "document".to_string()
    } else {
        trimmed.to_string()
    }
}

fn guess_mime(ext: &str) -> &'static str {
    match ext {
        "md" | "markdown" => "text/markdown",
        "txt" | "log" | "csv" | "ini" | "yaml" | "yml" | "toml" => "text/plain",
        "json" => "application/json",
        "pdf" => "application/pdf",
        "doc" => "application/msword",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "xls" => "application/vnd.ms-excel",
        "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "ppt" => "application/vnd.ms-powerpoint",
        "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        _ => "application/octet-stream",
    }
}

#[tauri::command]
pub fn add_attachments(
    app: AppHandle,
    state: State<'_, AppState>,
    date: String,
    source_paths: Vec<String>,
) -> Result<Vec<AttachmentItem>, String> {
    if source_paths.is_empty() {
        return Ok(Vec::new());
    }
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let day_dir = guard.data_dir.join("attachments").join(&date);
    fs::create_dir_all(&day_dir).map_err(|e| format!("创建日期附件目录失败: {}", e))?;

    let mut added = Vec::new();
    for raw_path in source_paths {
        let src = PathBuf::from(&raw_path);
        if !src.exists() || !src.is_file() {
            continue;
        }
        let original_name = src
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("未命名文档")
            .to_string();
        let ext = src
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_lowercase();
        let id = Uuid::new_v4().to_string();
        let short_id = &id[..8];
        let safe_name = sanitize_filename(&original_name);
        let stored_file_name = format!("{}_{}", short_id, safe_name);
        let dst = day_dir.join(&stored_file_name);

        fs::copy(&src, &dst)
            .map_err(|e| format!("归档文档 '{}' 失败: {}", original_name, e))?;
        let file_size = fs::metadata(&dst).map(|m| m.len()).unwrap_or(0);
        let stored_rel_path = format!("attachments/{}/{}", date, stored_file_name);

        let item = AttachmentItem {
            id,
            date: date.clone(),
            original_name,
            stored_rel_path,
            file_size,
            mime_type: guess_mime(&ext).to_string(),
            extension: ext,
            created_at: now_iso(),
        };
        guard.data.attachments.push(item.clone());
        added.push(item);
    }

    if !added.is_empty() {
        persist_store(&mut guard)?;
        drop(guard);
        emit_data_changed(&app);
    }
    Ok(added)
}

#[tauri::command]
pub fn delete_attachment(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    if let Some(pos) = guard.data.attachments.iter().position(|a| a.id == id) {
        let item = guard.data.attachments.remove(pos);
        let full_path = resolve_attachment_path(&guard.data_dir, &item.stored_rel_path);
        if full_path.exists() {
            let _ = fs::remove_file(&full_path);
        }
        persist_store(&mut guard)?;
        drop(guard);
        emit_data_changed(&app);
    }
    Ok(())
}

fn resolve_attachment_path(data_dir: &Path, rel_path: &str) -> PathBuf {
    let mut p = data_dir.to_path_buf();
    for seg in rel_path.split('/') {
        if !seg.is_empty() && seg != ".." {
            p.push(seg);
        }
    }
    p
}

fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((input.len() + 2) / 3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((n >> 6) & 63) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(n & 63) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

#[tauri::command]
pub fn read_attachment_preview(
    state: State<'_, AppState>,
    id: String,
) -> Result<AttachmentPreview, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let item = guard
        .data
        .attachments
        .iter()
        .find(|a| a.id == id)
        .ok_or_else(|| "未找到该文档".to_string())?;
    let full_path = resolve_attachment_path(&guard.data_dir, &item.stored_rel_path);
    let full_path_str = full_path.to_string_lossy().to_string();
    if !full_path.exists() {
        return Err("归档文件不存在，可能已被手动移走或删除".to_string());
    }

    let ext = item.extension.as_str();
    match ext {
        "md" | "markdown" | "txt" | "json" | "csv" | "log" | "yaml" | "yml" | "toml" | "ini" => {
            let bytes = fs::read(&full_path).map_err(|e| format!("读取文档失败: {}", e))?;
            const MAX_TEXT: usize = 512 * 1024;
            let truncated = bytes.len() > MAX_TEXT;
            let slice = if truncated { &bytes[..MAX_TEXT] } else { &bytes[..] };
            let text = String::from_utf8_lossy(slice).to_string();
            let kind = if ext == "md" || ext == "markdown" {
                "markdown"
            } else {
                "text"
            };
            Ok(AttachmentPreview {
                kind: kind.to_string(),
                content: Some(text),
                full_path: full_path_str,
                truncated,
            })
        }
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "svg" => {
            let meta = fs::metadata(&full_path).map_err(|e| e.to_string())?;
            if meta.len() > 10 * 1024 * 1024 {
                return Ok(AttachmentPreview {
                    kind: "external".to_string(),
                    content: None,
                    full_path: full_path_str,
                    truncated: false,
                });
            }
            let bytes = fs::read(&full_path).map_err(|e| format!("读取图片失败: {}", e))?;
            let b64 = encode_base64(&bytes);
            let data_url = format!("data:{};base64,{}", item.mime_type, b64);
            Ok(AttachmentPreview {
                kind: "image".to_string(),
                content: Some(data_url),
                full_path: full_path_str,
                truncated: false,
            })
        }
        _ => Ok(AttachmentPreview {
            kind: "external".to_string(),
            content: None,
            full_path: full_path_str,
            truncated: false,
        }),
    }
}

#[tauri::command]
pub fn open_attachment_external(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    let full_path = {
        let guard = state.inner.lock().map_err(|e| e.to_string())?;
        let item = guard
            .data
            .attachments
            .iter()
            .find(|a| a.id == id)
            .ok_or_else(|| "未找到该文档".to_string())?;
        resolve_attachment_path(&guard.data_dir, &item.stored_rel_path)
    };
    if !full_path.exists() {
        return Err("归档文件不存在".to_string());
    }
    app.opener()
        .open_path(full_path.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("打开文档失败: {}", e))
}

#[tauri::command]
pub fn reveal_attachment_in_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    let full_path = {
        let guard = state.inner.lock().map_err(|e| e.to_string())?;
        let item = guard
            .data
            .attachments
            .iter()
            .find(|a| a.id == id)
            .ok_or_else(|| "未找到该文档".to_string())?;
        resolve_attachment_path(&guard.data_dir, &item.stored_rel_path)
    };
    if !full_path.exists() {
        return Err("归档文件不存在".to_string());
    }
    app.opener()
        .reveal_item_in_dir(full_path)
        .map_err(|e| format!("打开目录失败: {}", e))
}

#[tauri::command]
pub fn log_pomodoro_session(
    app: AppHandle,
    state: State<'_, AppState>,
    input: LogPomodoroInput,
) -> Result<PomodoroSession, String> {
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let session = PomodoroSession {
        id: Uuid::new_v4().to_string(),
        date: input.date,
        task_id: input.task_id,
        task_title: input.task_title,
        mode: input.mode,
        duration_minutes: input.duration_minutes,
        completed_at: now_iso(),
    };
    guard.data.pomodoro_sessions.push(session.clone());
    persist_store(&mut guard)?;
    drop(guard);
    emit_data_changed(&app);
    Ok(session)
}

#[tauri::command]
pub fn generate_export_text(
    state: State<'_, AppState>,
    start_date: String,
    end_date: String,
    format: String,
    include_summary: bool,
    include_attachments: bool,
) -> Result<String, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let is_md = format != "txt";

    // Collect all active dates within [start_date, end_date]
    let mut dates: BTreeMap<String, ()> = BTreeMap::new();
    for t in &guard.data.tasks {
        if t.date >= start_date && t.date <= end_date {
            dates.insert(t.date.clone(), ());
        }
    }
    for m in &guard.data.memos {
        if m.completed {
            if let Some(cd) = &m.completed_date {
                if cd >= &start_date && cd <= &end_date {
                    dates.insert(cd.clone(), ());
                }
            }
        }
    }
    if include_summary {
        for d in guard.data.summaries.keys() {
            if d >= &start_date && d <= &end_date {
                dates.insert(d.clone(), ());
            }
        }
    }
    if include_attachments {
        for a in &guard.data.attachments {
            if a.date >= start_date && a.date <= end_date {
                dates.insert(a.date.clone(), ());
            }
        }
    }

    let mut out = String::new();
    if is_md {
        out.push_str(&format!("# 随心工作计划与总结（{} ~ {}）\n\n", start_date, end_date));
    } else {
        out.push_str(&format!("随心工作计划与总结（{} ~ {}）\n{}\n\n", start_date, end_date, "=".repeat(36)));
    }

    if dates.is_empty() {
        out.push_str("该时间段内暂无计划或总结记录。\n");
        return Ok(out);
    }

    for date in dates.keys() {
        if is_md {
            out.push_str(&format!("## {}\n\n", date));
        } else {
            out.push_str(&format!("【{}】\n", date));
        }

        let mut day_tasks: Vec<&TaskItem> = guard
            .data
            .tasks
            .iter()
            .filter(|t| &t.date == date)
            .collect();
        day_tasks.sort_by(|a, b| match (&a.start_time, &b.start_time) {
            (Some(sa), Some(sb)) => sa.cmp(sb).then(a.sort_order.cmp(&b.sort_order)),
            (Some(_), None) => std::cmp::Ordering::Less,
            (None, Some(_)) => std::cmp::Ordering::Greater,
            (None, None) => a.sort_order.cmp(&b.sort_order),
        });

        if !day_tasks.is_empty() {
            if is_md {
                out.push_str("### 工作计划\n");
            } else {
                out.push_str("工作计划：\n");
            }
            for t in day_tasks {
                let mark = if t.completed { "[x]" } else { "[ ]" };
                let time_part = match (&t.start_time, &t.end_time) {
                    (Some(s), Some(e)) => format!("[{}-{}] ", s, e),
                    (Some(s), None) => format!("[{}] ", s),
                    _ => String::new(),
                };
                if is_md {
                    out.push_str(&format!("- {} {}{}\n", mark, time_part, t.title));
                } else {
                    out.push_str(&format!("  {} {}{}\n", mark, time_part, t.title));
                }
                if !t.note.is_empty() {
                    out.push_str(&format!("    备注：{}\n", t.note));
                }
                for sub in &t.subtasks {
                    let smark = if sub.completed { "[x]" } else { "[ ]" };
                    if is_md {
                        out.push_str(&format!("  - {} {}\n", smark, sub.title));
                    } else {
                        out.push_str(&format!("    {} {}\n", smark, sub.title));
                    }
                }
            }
            out.push('\n');
        }

        let day_done_memos: Vec<&MemoItem> = guard
            .data
            .memos
            .iter()
            .filter(|m| m.completed && m.completed_date.as_deref() == Some(date.as_str()))
            .collect();
        if !day_done_memos.is_empty() {
            if is_md {
                out.push_str("### 随心记（当日完成）\n");
            } else {
                out.push_str("随心记（当日完成）：\n");
            }
            for m in day_done_memos {
                if is_md {
                    out.push_str(&format!("- [x] {}\n", m.content));
                } else {
                    out.push_str(&format!("  [x] {}\n", m.content));
                }
            }
            out.push('\n');
        }

        if include_summary {
            if let Some(summary) = guard.data.summaries.get(date) {
                if !summary.content.trim().is_empty() {
                    if is_md {
                        out.push_str("### 每日总结\n");
                    } else {
                        out.push_str("每日总结：\n");
                    }
                    out.push_str(summary.content.trim());
                    out.push_str("\n\n");
                }
            }
        }

        if include_attachments {
            let day_atts: Vec<&AttachmentItem> = guard
                .data
                .attachments
                .iter()
                .filter(|a| &a.date == date)
                .collect();
            if !day_atts.is_empty() {
                if is_md {
                    out.push_str("### 归档文档\n");
                } else {
                    out.push_str("归档文档：\n");
                }
                for a in day_atts {
                    out.push_str(&format!("- {} ({})\n", a.original_name, a.stored_rel_path));
                }
                out.push('\n');
            }
        }
    }

    Ok(out)
}

#[tauri::command]
pub fn save_export_to_file(file_path: String, content: String) -> Result<(), String> {
    fs::write(&file_path, content.as_bytes()).map_err(|e| format!("保存导出文件失败: {}", e))
}

#[tauri::command]
pub fn update_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<AppSettings, String> {
    let clean = sanitize_settings(settings);
    let old_shortcut = {
        let guard = state.inner.lock().map_err(|e| e.to_string())?;
        guard.data.settings.global_shortcut.clone()
    };

    if old_shortcut != clean.global_shortcut {
        register_shortcut_internal(&app, &clean.global_shortcut)?;
    }

    if let Some(win) = app.get_webview_window("floating") {
        let _ = win.set_always_on_top(clean.floating_always_on_top);
    }

    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    let mut final_settings = clean;
    // Preserve custom_data_dir managed by change_data_dir
    final_settings.custom_data_dir = guard.data.settings.custom_data_dir.clone();
    guard.data.settings = final_settings.clone();
    persist_store(&mut guard)?;
    drop(guard);
    emit_data_changed(&app);
    Ok(final_settings)
}

#[tauri::command]
pub fn change_data_dir(
    app: AppHandle,
    state: State<'_, AppState>,
    new_dir: Option<String>,
    migrate: bool,
) -> Result<String, String> {
    let target_dir = new_dir
        .as_ref()
        .filter(|s| !s.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| state.default_data_dir.clone());

    fs::create_dir_all(&target_dir)
        .map_err(|e| format!("无法访问目标目录: {}", e))?;
    fs::create_dir_all(target_dir.join("attachments"))
        .map_err(|e| format!("无法创建目标附件目录: {}", e))?;

    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    if guard.data_dir != target_dir {
        if migrate {
            let src_data = guard.data_dir.join("suixin-data.json");
            if src_data.exists() {
                let _ = fs::copy(&src_data, target_dir.join("suixin-data.json"));
            }
            let src_att = guard.data_dir.join("attachments");
            copy_dir_recursive(&src_att, &target_dir.join("attachments"))?;
        }

        let mut loaded = load_store_from_dir(&target_dir)?;
        loaded.settings.custom_data_dir = new_dir.clone();
        guard.data_dir = target_dir.clone();
        guard.data = loaded;
        guard.last_backup_date = None;
        persist_store(&mut guard)?;
    }
    state.save_bootstrap(new_dir)?;
    let resolved = guard.data_dir.to_string_lossy().to_string();
    drop(guard);
    emit_data_changed(&app);
    Ok(resolved)
}

#[tauri::command]
pub fn open_data_dir(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let dir_str = {
        let guard = state.inner.lock().map_err(|e| e.to_string())?;
        guard.data_dir.to_string_lossy().to_string()
    };
    app.opener()
        .open_path(dir_str, None::<&str>)
        .map_err(|e| format!("打开数据目录失败: {}", e))
}

#[tauri::command]
pub fn toggle_floating_window(app: AppHandle) -> Result<bool, String> {
    toggle_floating_internal(&app)
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) -> Result<(), String> {
    show_main_internal(&app)
}

#[tauri::command]
pub fn set_floating_always_on_top(
    app: AppHandle,
    state: State<'_, AppState>,
    always_on_top: bool,
) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("floating") {
        win.set_always_on_top(always_on_top)
            .map_err(|e| e.to_string())?;
    }
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    guard.data.settings.floating_always_on_top = always_on_top;
    persist_store(&mut guard)?;
    drop(guard);
    emit_data_changed(&app);
    Ok(())
}
