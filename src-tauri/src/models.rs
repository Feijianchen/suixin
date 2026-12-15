use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubTaskItem {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub completed: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskItem {
    pub id: String,
    pub date: String,
    pub title: String,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub start_time: Option<String>,
    #[serde(default)]
    pub end_time: Option<String>,
    #[serde(default)]
    pub remind_before_minutes: Option<i32>,
    #[serde(default)]
    pub reminded: bool,
    #[serde(default)]
    pub completed: bool,
    #[serde(default)]
    pub subtasks: Vec<SubTaskItem>,
    #[serde(default)]
    pub sort_order: i32,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoItem {
    pub id: String,
    pub content: String,
    #[serde(default)]
    pub pinned: bool,
    #[serde(default)]
    pub completed: bool,
    #[serde(default)]
    pub completed_date: Option<String>,
    #[serde(default)]
    pub completed_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailySummary {
    pub date: String,
    pub content: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AttachmentItem {
    pub id: String,
    pub date: String,
    pub original_name: String,
    pub stored_rel_path: String,
    pub file_size: u64,
    pub mime_type: String,
    pub extension: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PomodoroSession {
    pub id: String,
    pub date: String,
    pub task_id: Option<String>,
    pub task_title: Option<String>,
    pub mode: String,
    pub duration_minutes: u32,
    pub completed_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_floating_opacity")]
    pub floating_opacity: f64,
    #[serde(default = "default_true")]
    pub floating_always_on_top: bool,
    #[serde(default = "default_shortcut")]
    pub global_shortcut: String,
    #[serde(default = "default_true")]
    pub close_to_tray: bool,
    #[serde(default = "default_pomodoro_minutes")]
    pub pomodoro_minutes: u32,
    #[serde(default = "default_break_minutes")]
    pub break_minutes: u32,
    #[serde(default)]
    pub custom_data_dir: Option<String>,
    #[serde(default = "default_true")]
    pub summary_panel_open: bool,
    #[serde(default = "default_true")]
    pub sidebar_open: bool,
    #[serde(default = "default_true")]
    pub task_panel_open: bool,
    #[serde(default = "default_sidebar_width")]
    pub sidebar_width: f64,
    #[serde(default = "default_summary_width")]
    pub summary_width: f64,
    #[serde(default = "default_true")]
    pub attachments_open: bool,
    #[serde(default = "default_attachments_height")]
    pub attachments_height: f64,
    #[serde(default = "default_true")]
    pub memo_panel_open: bool,
    #[serde(default = "default_memo_panel_height")]
    pub memo_panel_height: f64,
}

fn default_theme() -> String {
    "light".to_string()
}
fn default_floating_opacity() -> f64 {
    0.94
}
fn default_true() -> bool {
    true
}
fn default_shortcut() -> String {
    "Alt+K".to_string()
}
fn default_pomodoro_minutes() -> u32 {
    25
}
fn default_break_minutes() -> u32 {
    5
}
fn default_sidebar_width() -> f64 {
    248.0
}
fn default_summary_width() -> f64 {
    400.0
}
fn default_attachments_height() -> f64 {
    220.0
}
fn default_memo_panel_height() -> f64 {
    210.0
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: default_theme(),
            floating_opacity: default_floating_opacity(),
            floating_always_on_top: true,
            global_shortcut: default_shortcut(),
            close_to_tray: true,
            pomodoro_minutes: default_pomodoro_minutes(),
            break_minutes: default_break_minutes(),
            custom_data_dir: None,
            summary_panel_open: true,
            sidebar_open: true,
            task_panel_open: true,
            sidebar_width: default_sidebar_width(),
            summary_width: default_summary_width(),
            attachments_open: true,
            attachments_height: default_attachments_height(),
            memo_panel_open: true,
            memo_panel_height: default_memo_panel_height(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoreData {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub tasks: Vec<TaskItem>,
    #[serde(default)]
    pub memos: Vec<MemoItem>,
    #[serde(default)]
    pub summaries: HashMap<String, DailySummary>,
    #[serde(default)]
    pub attachments: Vec<AttachmentItem>,
    #[serde(default)]
    pub pomodoro_sessions: Vec<PomodoroSession>,
    #[serde(default)]
    pub settings: AppSettings,
}

fn default_version() -> u32 {
    1
}

impl Default for StoreData {
    fn default() -> Self {
        Self {
            version: 1,
            tasks: Vec::new(),
            memos: Vec::new(),
            summaries: HashMap::new(),
            attachments: Vec::new(),
            pomodoro_sessions: Vec::new(),
            settings: AppSettings::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoreSnapshot {
    pub data: StoreData,
    pub data_dir: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTaskInput {
    pub date: String,
    pub title: String,
    #[serde(default)]
    pub note: String,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub remind_before_minutes: Option<i32>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTaskInput {
    pub id: String,
    pub date: Option<String>,
    pub title: Option<String>,
    pub note: Option<String>,
    /// Use nested Option: None = don't change, Some(None) = clear, Some(Some(v)) = set
    #[serde(default, deserialize_with = "deserialize_double_option")]
    pub start_time: Option<Option<String>>,
    #[serde(default, deserialize_with = "deserialize_double_option")]
    pub end_time: Option<Option<String>>,
    #[serde(default, deserialize_with = "deserialize_double_option")]
    pub remind_before_minutes: Option<Option<i32>>,
    pub completed: Option<bool>,
}

fn deserialize_double_option<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    T: Deserialize<'de>,
    D: serde::Deserializer<'de>,
{
    Deserialize::deserialize(deserializer).map(Some)
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogPomodoroInput {
    pub date: String,
    pub task_id: Option<String>,
    pub task_title: Option<String>,
    pub mode: String,
    pub duration_minutes: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AttachmentPreview {
    pub kind: String, // "text" | "markdown" | "image" | "external"
    pub content: Option<String>,
    pub full_path: String,
    pub truncated: bool,
}
