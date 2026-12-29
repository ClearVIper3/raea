// The page comes from raea on this computer, so to Tauri it's a stranger: what it may ask for is named here and allowed in
// capabilities/default.json.
fn main() {
    let ours = tauri_build::AppManifest::new().commands(&["folder", "update", "restart"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(ours)).expect("tauri's build");
}
