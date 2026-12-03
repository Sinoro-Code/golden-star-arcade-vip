pub mod validation;

use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use tauri::Manager;
use validation::{check_roc_account, RocAccountCheck};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformInfo {
    pub os: &'static str,
    pub arch: &'static str,
}

#[tauri::command]
fn validate_roc_account_native(
    account: String,
    ref_year: u16,
    ref_month: u8,
    ref_day: u8,
) -> RocAccountCheck {
    check_roc_account(&account, ref_year, ref_month, ref_day)
}

#[tauri::command]
fn get_platform_info() -> PlatformInfo {
    PlatformInfo {
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }
}

fn cache_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("cache dir error: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("create cache dir failed: {e}"))?;
    Ok(dir.join("bootstrap_snapshot.json"))
}

#[tauri::command]
fn save_local_cache(app: tauri::AppHandle, payload: String) -> Result<(), String> {
    let path = cache_file_path(&app)?;
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, payload).map_err(|e| format!("write cache failed: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("atomic rename failed: {e}"))
}

#[tauri::command]
fn load_local_cache(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let path = cache_file_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(path)
        .map(Some)
        .map_err(|e| format!("read cache failed: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            validate_roc_account_native,
            get_platform_info,
            save_local_cache,
            load_local_cache
        ])
        .run(tauri::generate_context!())
        .expect("error while running Golden Star VIP app");
}
