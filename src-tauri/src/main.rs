// Janela do Windows que abre o app de escala. Os dados ficam no Supabase de quem usa.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;
use tauri::Manager;

// A janela do app não baixa arquivos sozinha: este comando grava a cópia de segurança
// ou a planilha na pasta Downloads do usuário e devolve o caminho do arquivo.
#[tauri::command]
fn salvar_arquivo(app: tauri::AppHandle, nome: String, conteudo: String) -> Result<String, String> {
    let limpo: String = nome
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.' { c } else { '_' })
        .take(100)
        .collect();
    let (base, ext) = match limpo.rsplit_once('.') {
        Some((b, e)) if (e == "json" || e == "csv") && !b.is_empty() => (b.to_string(), e.to_string()),
        _ => return Err("tipo de arquivo não permitido".into()),
    };
    if conteudo.len() > 20 * 1024 * 1024 {
        return Err("arquivo grande demais".into());
    }
    let pasta: PathBuf = app.path().download_dir().map_err(|e| e.to_string())?;
    let mut caminho = pasta.join(format!("{base}.{ext}"));
    let mut n = 2;
    while caminho.exists() {
        caminho = pasta.join(format!("{base} ({n}).{ext}"));
        n += 1;
    }
    std::fs::write(&caminho, conteudo.as_bytes()).map_err(|e| e.to_string())?;
    Ok(caminho.to_string_lossy().into_owned())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![salvar_arquivo])
        .run(tauri::generate_context!())
        .expect("erro ao abrir o app");
}
