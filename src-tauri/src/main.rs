use std::{
    fs::{create_dir_all, OpenOptions},
    net::{SocketAddr, TcpStream},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::Mutex,
    thread,
    time::Duration,
};

use tauri::{Manager, WindowEvent};

const DEFAULT_BOOKREADER_ROOT: &str = "/home/pwintri2/BookReader";
const API_PORT: u16 = 1433;

struct ApiState {
    child: Mutex<Option<Child>>,
}

fn port_is_open(port: u16) -> bool {
    let address = SocketAddr::from(([127, 0, 0, 1], port));
    TcpStream::connect_timeout(&address, Duration::from_millis(250)).is_ok()
}

fn wait_for_api(port: u16) {
    for _ in 0..80 {
        if port_is_open(port) {
            return;
        }
        thread::sleep(Duration::from_millis(150));
    }
}

fn bookreader_root() -> PathBuf {
    std::env::var("BOOKREADER_ROOT")
        .ok()
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(DEFAULT_BOOKREADER_ROOT))
}

fn node_bin() -> PathBuf {
    std::env::var("BOOKREADER_NODE_BIN")
        .ok()
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("node"))
}

fn api_server_path(root: &Path) -> PathBuf {
    std::env::var("BOOKREADER_API_SERVER")
        .ok()
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| root.join("server").join("bookreader-api.mjs"))
}

fn api_log_path() -> PathBuf {
    let state_root = std::env::var("XDG_STATE_HOME")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .map(PathBuf::from)
        .or_else(|| {
            std::env::var("HOME")
                .ok()
                .map(|home| PathBuf::from(home).join(".local/state"))
        })
        .unwrap_or_else(|| PathBuf::from("/tmp"));
    state_root.join("bookreader").join("api.log")
}

fn api_stdio() -> (Stdio, Stdio) {
    let log_path = api_log_path();
    if let Some(parent) = log_path.parent() {
        let _ = create_dir_all(parent);
    }
    match OpenOptions::new().create(true).append(true).open(log_path) {
        Ok(file) => {
            let stderr = file
                .try_clone()
                .map(Stdio::from)
                .unwrap_or_else(|_| Stdio::null());
            (Stdio::from(file), stderr)
        }
        Err(_) => (Stdio::null(), Stdio::null()),
    }
}

fn spawn_api_if_needed() -> Result<Option<Child>, Box<dyn std::error::Error>> {
    if port_is_open(API_PORT) {
        return Ok(None);
    }

    let root = bookreader_root();
    let api_server = api_server_path(&root);
    let (stdout, stderr) = api_stdio();
    let child = Command::new(node_bin())
        .arg(api_server)
        .current_dir(root)
        .env("BOOKREADER_API_HOST", "127.0.0.1")
        .env("BOOKREADER_API_PORT", API_PORT.to_string())
        .stdout(stdout)
        .stderr(stderr)
        .spawn()?;

    wait_for_api(API_PORT);
    Ok(Some(child))
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let child = match spawn_api_if_needed() {
                Ok(child) => child,
                Err(error) => {
                    eprintln!("BookReader API auto-start failed: {error}");
                    None
                }
            };
            app.manage(ApiState {
                child: Mutex::new(child),
            });
            Ok(())
        })
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }
        }))
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                let child = {
                    let state = window.app_handle().state::<ApiState>();
                    state.child.lock().ok().and_then(|mut guard| guard.take())
                };

                if let Some(mut child) = child {
                    let _ = child.kill();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running BookReader");
}
