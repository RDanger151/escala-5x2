// Janela do Windows que abre o app de escala. Os dados continuam na planilha Google de quem usa.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("erro ao abrir o app");
}
