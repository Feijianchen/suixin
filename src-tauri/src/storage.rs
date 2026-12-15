use crate::models::{AppSettings, StoreData};
use chrono::Local;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const DATA_FILE_NAME: &str = "suixin-data.json";
const BOOTSTRAP_FILE_NAME: &str = "bootstrap.json";

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct BootstrapConfig {
    custom_data_dir: Option<String>,
}

pub struct AppState {
    pub config_dir: PathBuf,
    pub default_data_dir: PathBuf,
    pub inner: Mutex<StoreState>,
}

pub struct StoreState {
    pub data_dir: PathBuf,
    pub data: StoreData,
    pub last_backup_date: Option<String>,
}

impl AppState {
    pub fn initialize(config_dir: PathBuf, default_data_dir: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(&config_dir)
            .map_err(|e| format!("无法创建配置目录: {}", e))?;

        let bootstrap_path = config_dir.join(BOOTSTRAP_FILE_NAME);
        let bootstrap: BootstrapConfig = if bootstrap_path.exists() {
            fs::read_to_string(&bootstrap_path)
                .ok()
                .and_then(|s| serde_json::from_str(&s).ok())
                .unwrap_or_default()
        } else {
            BootstrapConfig::default()
        };

        let active_dir = bootstrap
            .custom_data_dir
            .as_ref()
            .filter(|p| !p.trim().is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| default_data_dir.clone());

        fs::create_dir_all(&active_dir)
            .map_err(|e| format!("无法创建数据目录 {:?}: {}", active_dir, e))?;
        fs::create_dir_all(active_dir.join("attachments"))
            .map_err(|e| format!("无法创建附件目录: {}", e))?;

        let mut data = load_store_from_dir(&active_dir)?;
        data.settings.custom_data_dir = bootstrap.custom_data_dir;

        Ok(Self {
            config_dir,
            default_data_dir,
            inner: Mutex::new(StoreState {
                data_dir: active_dir,
                data,
                last_backup_date: None,
            }),
        })
    }

    pub fn save_bootstrap(&self, custom_data_dir: Option<String>) -> Result<(), String> {
        let bootstrap_path = self.config_dir.join(BOOTSTRAP_FILE_NAME);
        let cfg = BootstrapConfig { custom_data_dir };
        let content = serde_json::to_string_pretty(&cfg)
            .map_err(|e| format!("序列化引导配置失败: {}", e))?;
        atomic_write(&bootstrap_path, content.as_bytes())
    }
}

pub fn load_store_from_dir(dir: &Path) -> Result<StoreData, String> {
    let data_path = dir.join(DATA_FILE_NAME);
    if !data_path.exists() {
        return Ok(StoreData::default());
    }
    let raw = fs::read_to_string(&data_path)
        .map_err(|e| format!("读取本地数据失败: {}", e))?;
    match serde_json::from_str::<StoreData>(&raw) {
        Ok(parsed) => Ok(parsed),
        Err(e) => {
            // Backup corrupted file rather than silently discarding user data
            let corrupt_name = format!(
                "suixin-data.corrupt-{}.json",
                Local::now().format("%Y%m%d%H%M%S")
            );
            let _ = fs::copy(&data_path, dir.join(corrupt_name));
            Err(format!("数据文件解析失败（已备份原文件）: {}", e))
        }
    }
}

pub fn persist_store(state: &mut StoreState) -> Result<(), String> {
    fs::create_dir_all(&state.data_dir)
        .map_err(|e| format!("创建数据目录失败: {}", e))?;
    let data_path = state.data_dir.join(DATA_FILE_NAME);
    let json = serde_json::to_string_pretty(&state.data)
        .map_err(|e| format!("序列化数据失败: {}", e))?;
    atomic_write(&data_path, json.as_bytes())?;

    // Daily automatic rolling backup (keeps up to 14 snapshots)
    let today = Local::now().format("%Y-%m-%d").to_string();
    if state.last_backup_date.as_deref() != Some(today.as_str()) {
        let backups_dir = state.data_dir.join("backups");
        if fs::create_dir_all(&backups_dir).is_ok() {
            let backup_file = backups_dir.join(format!("suixin-{}.json", today));
            let _ = fs::write(&backup_file, json.as_bytes());
            prune_old_backups(&backups_dir, 14);
            state.last_backup_date = Some(today);
        }
    }
    Ok(())
}

pub fn atomic_write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, bytes).map_err(|e| format!("写入临时文件失败: {}", e))?;
    if fs::rename(&tmp_path, path).is_err() {
        fs::copy(&tmp_path, path).map_err(|e| format!("更新数据文件失败: {}", e))?;
        let _ = fs::remove_file(&tmp_path);
    }
    Ok(())
}

fn prune_old_backups(backups_dir: &Path, keep: usize) {
    let Ok(entries) = fs::read_dir(backups_dir) else {
        return;
    };
    let mut files: Vec<PathBuf> = entries
        .filter_map(|e| e.ok().map(|v| v.path()))
        .filter(|p| p.extension().and_then(|s| s.to_str()) == Some("json"))
        .collect();
    files.sort();
    if files.len() > keep {
        for old in files.iter().take(files.len() - keep) {
            let _ = fs::remove_file(old);
        }
    }
}

pub fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    if !src.exists() {
        return Ok(());
    }
    fs::create_dir_all(dst).map_err(|e| format!("创建目标目录失败: {}", e))?;
    for entry in fs::read_dir(src).map_err(|e| format!("读取目录失败: {}", e))? {
        let entry = entry.map_err(|e| e.to_string())?;
        let ty = entry.file_type().map_err(|e| e.to_string())?;
        let target = dst.join(entry.file_name());
        if ty.is_dir() {
            copy_dir_recursive(&entry.path(), &target)?;
        } else {
            fs::copy(entry.path(), &target).map_err(|e| format!("复制文件失败: {}", e))?;
        }
    }
    Ok(())
}

pub fn sanitize_settings(mut s: AppSettings) -> AppSettings {
    s.floating_opacity = s.floating_opacity.clamp(0.45, 1.0);
    s.pomodoro_minutes = s.pomodoro_minutes.clamp(1, 180);
    s.break_minutes = s.break_minutes.clamp(1, 60);
    s.sidebar_width = s.sidebar_width.clamp(190.0, 380.0);
    s.summary_width = s.summary_width.clamp(260.0, 760.0);
    s.attachments_height = s.attachments_height.clamp(110.0, 420.0);
    s.memo_panel_height = s.memo_panel_height.clamp(110.0, 440.0);
    if !s.task_panel_open && !s.summary_panel_open {
        s.task_panel_open = true;
    }
    if s.global_shortcut.trim().is_empty() {
        s.global_shortcut = "Alt+K".to_string();
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{DailySummary, TaskItem};

    #[test]
    fn sanitize_settings_clamps_values() {
        let mut s = AppSettings::default();
        s.floating_opacity = 0.1;
        s.pomodoro_minutes = 999;
        s.break_minutes = 0;
        s.global_shortcut = "   ".to_string();
        let clean = sanitize_settings(s);
        assert!((clean.floating_opacity - 0.45).abs() < 1e-6);
        assert_eq!(clean.pomodoro_minutes, 180);
        assert_eq!(clean.break_minutes, 1);
        assert_eq!(clean.global_shortcut, "Alt+K");
    }

    #[test]
    fn persist_and_reload_roundtrip() {
        let tmp = std::env::temp_dir().join(format!("suixin-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&tmp).unwrap();
        let mut data = StoreData::default();
        data.tasks.push(TaskItem {
            id: "t1".into(),
            date: "2026-12-15".into(),
            title: "评审方案".into(),
            note: "重点看时间段".into(),
            start_time: Some("14:00".into()),
            end_time: Some("16:00".into()),
            remind_before_minutes: Some(5),
            reminded: false,
            completed: false,
            subtasks: Vec::new(),
            sort_order: 0,
            created_at: "2026-12-15T10:00:00+08:00".into(),
            updated_at: "2026-12-15T10:00:00+08:00".into(),
        });
        data.summaries.insert(
            "2026-12-15".into(),
            DailySummary {
                date: "2026-12-15".into(),
                content: "今日完成了随心初版设计".into(),
                updated_at: "2026-12-15T18:00:00+08:00".into(),
            },
        );
        let mut state = StoreState {
            data_dir: tmp.clone(),
            data,
            last_backup_date: None,
        };
        persist_store(&mut state).unwrap();
        let reloaded = load_store_from_dir(&tmp).unwrap();
        assert_eq!(reloaded.tasks.len(), 1);
        assert_eq!(reloaded.tasks[0].start_time.as_deref(), Some("14:00"));
        assert_eq!(reloaded.tasks[0].end_time.as_deref(), Some("16:00"));
        assert_eq!(
            reloaded.summaries.get("2026-12-15").unwrap().content,
            "今日完成了随心初版设计"
        );
        assert!(tmp.join("backups").exists());
        let _ = fs::remove_dir_all(&tmp);
    }
}
