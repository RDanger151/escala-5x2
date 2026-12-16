// Testes da parte em nuvem com um Supabase de mentira (nenhum dado sai da máquina)
const fs = require("fs"), path = require("path");
const { t, igual, verdade, nova, APP } = require("./testes");

function falsoSupabase() {
  const DB = { registros: [], alteracoes: [], membros: [{ email: "ana@x.com", nome: "Ana" }, { email: Buffer.from("bXltc2Fp", "base64").toString().split("").reverse().join("") + "@x.com", nome: "Bia" }], fora: false, pedidos: 0 };
  let aid = 0;
  const tok = e => ({ access_token: "t." + Buffer.from(JSON.stringify({ email: e })).toString("base64") + ".s", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r." + e, user: { id: "u-" + e, email: e, aud: "authenticated", role: "authenticated" } });
  DB.rota = async route => {
    const r = route.request(), u = new URL(r.url()), m = r.method(), p = u.pathname, h = r.headers();
    if (DB.fora) return route.abort("internetdisconnected");
    DB.pedidos++;
    let body = null, st = 200;
    const quem = () => { try { return JSON.parse(Buffer.from((h.authorization || "").split(" ")[1].split(".")[1], "base64").toString()).email } catch (e) { return null } };
    if (m === "OPTIONS") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (p.endsWith("/auth/v1/token")) {
      const b = JSON.parse(r.postData() || "{}");
      if (b.refresh_token) body = tok(b.refresh_token.slice(2));
      else if (b.password !== "senha123") { st = 400; body = { error: "invalid_grant", error_description: "Invalid login credentials", msg: "Invalid login credentials" } }
      else body = tok(b.email);
    } else if (p.endsWith("/auth/v1/user")) body = tok(quem()).user;
    else if (p.endsWith("/auth/v1/logout")) st = 204;
    else if (p.includes("/rest/v1/")) {
      const tab = p.split("/").pop();
      if (DB.semTabelas) { st = 404; body = { code: "PGRST205", message: "Could not find the table 'public.membros' in the schema cache" } }
      else if (!quem()) { st = 401; body = { message: "JWT expired" } }
      else if (tab === "membros") {
        const uid = (u.searchParams.get("user_id") || "").replace("eq.", ""), row = DB.membros.find(x => "u-" + x.email === uid);
        body = (h.accept || "").includes("object") ? row || null : (row ? [row] : []);
      } else if (tab === "registros") {
        if (m === "GET") body = DB.registros.map(x => ({ col: x.col, id: x.id, dados: x.dados }));
        else if (m === "POST") { JSON.parse(r.postData()).forEach(x => { const i = DB.registros.findIndex(y => y.col === x.col && y.id === x.id); if (i >= 0) DB.registros[i] = x; else DB.registros.push(x) }); st = 201 }
        else if (m === "DELETE") { const c = u.searchParams.get("col").slice(3), id = u.searchParams.get("id").slice(3); DB.registros = DB.registros.filter(y => !(y.col === c && y.id === id)); st = 204 }
      } else if (tab === "alteracoes") {
        if (m === "GET") body = [...DB.alteracoes].reverse().slice(0, +(u.searchParams.get("limit") || 40));
        else { const x = JSON.parse(r.postData()); DB.alteracoes.push({ id: ++aid, quando: new Date().toISOString(), quem: x.quem, o_que: x.o_que }); st = 201 }
      }
    }
    await route.fulfill({ status: st, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: body == null ? "" : JSON.stringify(body) });
  };
  return DB;
}

const reg = (DB, col) => DB.registros.filter(x => x.col === col);
const espera = async (fn, ms = 6000) => { const f = Date.now() + ms; while (Date.now() < f) { if (await fn()) return true; await new Promise(r => setTimeout(r, 100)); } return false; };

async function rodar(browser) {
  console.log("\nNuvem (Supabase de teste)");
  const DB = falsoSupabase();
  const ctxOpts = { viewport: { width: 400, height: 860 }, route: DB.rota, semRelogio: true };
  const abrir = async () => {
    const p = await nova(browser, APP, ctxOpts);
    return p;
  };
  const entrar = async (p, email, senha, url = "https://abc.supabase.co") => {
    if (!(await p.evaluate(() => document.getElementById("cfgD").open))) { await p.click("[data-aba=cad]"); await p.click("#trocar"); }
    await p.evaluate(() => document.getElementById("cProj").open = true);
    await p.fill("#cUrl", url); await p.fill("#cKey", "sb_publishable_teste_0000000000000000"); await p.fill("#cEmail", email); await p.fill("#cSenha", senha);
    await p.click("#cSalvar"); await p.waitForTimeout(700);
  };
  const B_EMAIL = DB.membros[1].email;

  const A = await abrir();
  await t("sem conta, pede para entrar", async () => { verdade(await A.evaluate(() => document.getElementById("cfgD").open)); igual(await A.textContent("#sync"), "Entrar"); });
  await t("endereço do projeto inválido", async () => { await entrar(A, "ana@x.com", "senha123", "https://exemplo.com"); verdade((await A.textContent("#cMsg")).includes(".supabase.co")); });
  await t("aceita o endereço com /rest/v1/ no final", async () => {
    await entrar(A, "ana@x.com", "errada", "https://abc.supabase.co/rest/v1/");
    igual(await A.textContent("#cMsg"), "E-mail ou senha incorretos.");
  });
  await t("avisa quando as tabelas não foram criadas", async () => {
    DB.semTabelas = true; await entrar(A, "ana@x.com", "senha123"); DB.semTabelas = false;
    verdade((await A.textContent("#cMsg")).includes("não tem as tabelas"), await A.textContent("#cMsg"));
  });
  await t("senha errada", async () => { await entrar(A, "ana@x.com", "errada"); igual(await A.textContent("#cMsg"), "E-mail ou senha incorretos."); });
  await t("e-mail que não está liberado", async () => { await entrar(A, "intruso@x.com", "senha123"); verdade((await A.textContent("#cMsg")).includes("não está liberado no app"), await A.textContent("#cMsg")); });
  await t("entra com e-mail e senha certos", async () => {
    await entrar(A, "ana@x.com", "senha123");
    verdade(!(await A.evaluate(() => document.getElementById("cfgD").open)), "o login devia fechar");
    verdade((await A.textContent("#conInfo")).includes("Ana (ana@x.com)"));
    verdade(await espera(async () => (await A.textContent("#sync")) === "Sincronizado"), await A.textContent("#sync"));
  });
  await t("detalhe exclusivo não aparece para outra pessoa", async () => {
    igual(await A.isVisible("#fxB"), false); igual(await A.evaluate(() => document.body.classList.contains("fx")), false);
  });
  await t("cadastrar e montar a semana grava no Supabase", async () => {
    await A.click("[data-aba=cad]"); await A.fill("#ntNome", "Comercial"); await A.click("#addT"); await A.fill("#nfNome", "Carlos"); await A.click("#addF"); await A.click("[data-aba=semana]"); await A.click("#padrao");
    verdade(await espera(() => reg(DB, "escalas").length === 1 && reg(DB, "func").length === 1 && reg(DB, "turnos").length === 1), JSON.stringify(DB.registros.map(x => x.col)));
    verdade(await espera(async () => (await A.textContent("#sync")) === "Sincronizado"));
    igual(reg(DB, "escalas")[0].por, "Ana");
    verdade(DB.alteracoes.length >= 1);
  });

  const B = await abrir();
  await t("segunda pessoa entra e vê os mesmos dados", async () => {
    await entrar(B, B_EMAIL, "senha123");
    verdade(await espera(async () => (await B.locator(".p").count()) === 1));
    igual(await B.locator(".p .hr b").first().textContent(), await A.locator(".p .hr b").first().textContent());
  });
  await t("fundo exclusivo aparece só para ela e o botão liga/desliga", async () => {
    verdade(await B.evaluate(() => document.body.classList.contains("fx")));
    igual(await B.textContent("#fxB"), "Tirar gatinhos");
    await B.click("#fxB");
    verdade(!(await B.evaluate(() => document.body.classList.contains("fx"))));
    await B.reload(); await B.waitForTimeout(700);
    verdade(!(await B.evaluate(() => document.body.classList.contains("fx"))), "devia lembrar que desligou");
    igual(await B.textContent("#fxB"), "Mostrar gatinhos");
    await B.click("#fxB");
    verdade(await B.evaluate(() => document.body.classList.contains("fx")));
  });
  await t("alteração de uma avisa a outra (\"Bia alterou\")", async () => {
    await B.locator(".d").nth(2).click(); await B.click('#dOpc button:has-text("Folga")');
    verdade(await espera(() => DB.alteracoes.some(a => a.quem === "Bia")));
    await A.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    verdade(await espera(() => A.isVisible("#novo")));
    verdade((await A.textContent("#novoTxt")).startsWith("Bia alterou · Escala de "));
    verdade(await espera(async () => (await A.locator(".p .d").nth(2).getAttribute("class")).includes("folga")), "A devia ver a folga");
    await A.click("#novoOk");
  });
  await t("histórico de alterações mostra quem mudou", async () => {
    await A.click("[data-aba=hist]");
    verdade(await espera(async () => (await A.textContent("#log")).includes("Bia: Escala de")));
    await A.click("[data-aba=semana]");
  });
  await t("sem internet: guarda a alteração e envia quando volta", async () => {
    DB.fora = true;
    const antes = DB.alteracoes.length;
    await A.locator(".d").nth(3).click(); await A.fill("#aReal", "18:00"); await A.click("#aSalvar");
    verdade(await espera(async () => (await A.textContent("#sync")).startsWith("Sem internet")), await A.textContent("#sync"));
    const guardada = await A.evaluate(() => localStorage.getItem("escala5x2:f3"));
    verdade(guardada && guardada.startsWith("x1:") && !guardada.includes("18:00"), "a alteração pendente devia ficar guardada e criptografada");
    await A.reload(); await A.waitForTimeout(800);
    igual(await A.locator(".p .d").nth(3).locator(".ex").textContent(), "+1h bh", "a alteração fica na tela mesmo sem internet");
    DB.fora = false;
    await A.click("#sync");
    verdade(await espera(() => DB.alteracoes.length > antes));
    verdade(await espera(async () => (await A.textContent("#sync")) === "Sincronizado"), await A.textContent("#sync"));
    igual(await A.evaluate(() => localStorage.getItem("escala5x2:f3")), null);
    const e = reg(DB, "escalas")[0].dados; igual(e.aj[3].real, "18:00"); igual(e.dias[2], "folga", "não pode perder a folga que a Bia marcou");
  });
  await t("remover turno apaga no Supabase", async () => {
    await A.click("[data-aba=cad]"); await A.fill("#ntNome", "Noite"); await A.click("#addT");
    verdade(await espera(() => reg(DB, "turnos").length === 2));
    const rm = A.locator("#turnos .item").nth(1).locator("button:has-text('Remover')"); await rm.click();
    await A.locator("#turnos .item").nth(1).locator("button:has-text('Confirmar remoção')").click();
    verdade(await espera(() => reg(DB, "turnos").length === 1));
    await A.click("[data-aba=semana]");
  });
  await t("importar cópia de segurança", async () => {
    await A.click("[data-aba=cad]");
    await A.setInputFiles("#impArq", { name: "c.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ app: "escala5x2", func: { i1: { empresa: "lev", nome: "Importada" } }, turnos: {}, escalas: { "lev_2026-12-14_i1": { dias: ["", "", "", "", "", "", ""] } } })) });
    verdade(await espera(async () => (await A.textContent("#impMsg")) === "Pronto: 2 registros importados."), await A.textContent("#impMsg"));
    verdade(DB.registros.some(x => x.id === "i1"));
  });
  await t("baixar a cópia de segurança e importar esse mesmo arquivo", async () => {
    const [d] = await Promise.all([A.waitForEvent("download", { timeout: 5000 }), A.click("#exp")]);
    const txt = fs.readFileSync(await d.path(), "utf8"), j = JSON.parse(txt);
    igual(j.app, "escala5x2"); verdade(j.func.i1 && Object.keys(j.escalas).length >= 2);
    const idsAntes = DB.registros.map(x => x.col + ":" + x.id).sort().join();
    DB.registros = DB.registros.filter(x => x.id !== "i1"); await A.evaluate(() => document.getElementById("impMsg").textContent = "");
    await A.setInputFiles("#impArq", { name: d.suggestedFilename(), mimeType: "application/json", buffer: Buffer.from(txt) });
    verdade(await espera(async () => /^Pronto: \d+ registros importados\.$/.test(await A.textContent("#impMsg"))), await A.textContent("#impMsg"));
    igual(DB.registros.map(x => x.col + ":" + x.id).sort().join(), idsAntes);
  });
  await t("arquivo que não é cópia de segurança é recusado", async () => {
    await A.setInputFiles("#impArq", { name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"a":1}') });
    verdade(await espera(async () => (await A.textContent("#impMsg")).includes("não é uma cópia de segurança")));
  });
  await t("cópia no aparelho fica criptografada (nada legível no navegador)", async () => {
    const tudo = await A.evaluate(() => Object.keys(localStorage).map(k => k + "=" + localStorage.getItem(k)).join("\n"));
    verdade(tudo.includes("escala5x2:c3=x1:"), "sem cópia criptografada");
    for (const x of ["Carlos", "Importada", "Comercial", "folga", "18:00"]) verdade(!tudo.includes(x), "apareceu sem criptografia: " + x);
    igual(await A.isVisible("#impPlan"), false);
  });
  await t("continua logada depois de fechar e abrir", async () => {
    await A.reload(); await A.waitForTimeout(900);
    verdade(!(await A.evaluate(() => document.getElementById("cfgD").open)));
    verdade(await espera(async () => (await A.textContent("#sync")) === "Sincronizado"));
  });
  await t("sair apaga os dados guardados no aparelho", async () => {
    await A.click("[data-aba=cad]"); await A.click("#trocar");
    verdade(await espera(() => A.evaluate(() => document.getElementById("cfgD").open)), "devia voltar para a tela de entrar");
    igual(await A.evaluate(() => Object.keys(localStorage).filter(k => /c3|f3|auth|uso/.test(k))), []);
    igual(await A.locator(".p").count(), 0);
  });
  await t("sessão expira depois de 14 dias sem abrir o app", async () => {
    await entrar(A, "ana@x.com", "senha123");
    verdade(await espera(async () => (await A.textContent("#sync")) === "Sincronizado"));
    await A.evaluate(() => localStorage.setItem("escala5x2:uso", String(Date.now() - 15 * 864e5)));
    await A.reload(); await A.waitForTimeout(900);
    verdade(await A.evaluate(() => document.getElementById("cfgD").open), "devia pedir login de novo");
    verdade((await A.textContent("#cMsg")).includes("14 dias"), await A.textContent("#cMsg"));
    igual(await A.evaluate(() => localStorage.getItem("escala5x2:c3")), null);
  });
  await t("nenhum erro nas páginas", async () => { igual(A.erros, []); igual(B.erros, []); });
  await A.context().close(); await B.context().close();

  console.log("\nArquivos");
  const raiz = path.resolve(__dirname, "..");
  await t("o nome do detalhe exclusivo não aparece escrito em nenhum arquivo", async () => {
    const ver = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name.startsWith(".git") && e.name !== ".github" || ["node_modules", "target", "app"].includes(e.name) ? [] : e.isDirectory() ? ver(path.join(d, e.name)) : [path.join(d, e.name)]);
    const achou = ver(raiz).filter(f => !/\.(png|ico|icns|jpg)$/.test(f) && /iasm[yi]m/i.test(fs.readFileSync(f, "utf8")));
    igual(achou.map(f => path.relative(raiz, f)), []);
  });
  await t("fontes embutidas (funciona sem internet) e sem Google Fonts", async () => {
    const h = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
    verdade(!/fonts\.googleapis|fonts\.gstatic/.test(h), "ainda depende do Google Fonts");
    for (const f of ["inter.woff2", "plus-jakarta-sans.woff2"]) verdade(fs.readFileSync(path.join(raiz, "fonts", f)).slice(0, 4).toString() === "wOF2", f);
    verdade(fs.readFileSync(path.join(raiz, ".github/workflows/instalador-windows.yml"), "utf8").includes("fonts"), "instalador sem as fontes");
  });
  await t("segurança do código: CSP sem inline, SQL do app igual ao arquivo, CSP do instalador", async () => {
    const h = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
    const csp = (h.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
    verdade(csp.includes("script-src 'self';") && !csp.includes("unsafe-inline") && !csp.includes("unsafe-eval"), csp);
    verdade(/connect-src 'self' https:\/\/\*\.supabase\.co wss:\/\/\*\.supabase\.co;/.test(csp), "connect-src");
    igual((h.match(/<script(?![^>]*\bsrc=)(?![^>]*type="text\/plain")[^>]*>/g) || []), [], "script inline no HTML");
    igual((h.match(/ style="/g) || []).length, 0, "style inline no HTML");
    igual((h.match(/ on[a-z]+="/g) || []).length, 0, "evento inline no HTML");
    const emb = (h.match(/<script type="text\/plain" id="sql">([\s\S]*?)<\/script>/) || [])[1].trim();
    igual(emb === fs.readFileSync(path.join(raiz, "supabase/configurar.sql"), "utf8").trim(), true, "o SQL do app difere de supabase/configurar.sql");
    const tc = JSON.parse(fs.readFileSync(path.join(raiz, "src-tauri/tauri.conf.json"), "utf8")).app.security.csp;
    igual(tc.replace(" ipc: http://ipc.localhost", ""), csp, "CSP do instalador diferente");
    const sql = fs.readFileSync(path.join(raiz, "supabase/configurar.sql"), "utf8");
    for (const x of ["set search_path = ''", "revoke execute on function public.eh_membro() from public, anon", "user_id = (select auth.uid())", "create trigger registros_autor", "create trigger registros_versao", "registros_tamanho", "revoke all on public.membros"]) verdade(sql.includes(x), "SQL sem: " + x);
    const js = fs.readFileSync(path.join(raiz, "app.js"), "utf8");
    verdade(!/innerHTML|eval\(|new Function|\.ilike\(|script\.google/.test(js), "código perigoso ou antigo em app.js");
    verdade(fs.existsSync(path.join(raiz, "src-tauri/Cargo.lock")) && fs.existsSync(path.join(raiz, "package-lock.json")), "faltam lockfiles");
    for (const w of ["instalador-windows.yml", "testes.yml"]) { const y = fs.readFileSync(path.join(raiz, ".github/workflows", w), "utf8");
      igual((y.match(/uses: [^@\s]+@(?![0-9a-f]{40}\b)\S+/g) || []), [], w + ": action sem SHA"); }
  });
  await t("versão do cache do app trocada (sw.js) e arquivos do app listados", async () => {
    const sw = fs.readFileSync(path.join(raiz, "sw.js"), "utf8");
    for (const f of ["index.html", "app.js", "app.css", "tema.js", "manifest.webmanifest", "vendor/supabase.js", "fonts/inter.woff2", "fonts/plus-jakarta-sans.woff2"]) verdade(sw.includes(f) || sw.includes("./" + f), "sw.js sem " + f);
  });
}
module.exports = { rodar };
