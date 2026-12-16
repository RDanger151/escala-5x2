// Testes automáticos da Escala 5x2.
// Rodar: npm test   (precisa do Chromium do Playwright: npx playwright install chromium)
const path = require("path");
let pw; try { pw = require("playwright"); } catch (e) { pw = require("playwright-core"); }
const { chromium } = pw;
// servidor local simples, para o app rodar como no site (a política de segurança CSP vale de verdade)
const http = require("http"), fs = require("fs");
const RAIZ = path.resolve(__dirname, "..");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".woff2": "font/woff2", ".sql": "text/plain" };
const PORTA = 47000 + (process.pid % 2000);
const servidor = http.createServer((req, res) => {
  const f = path.join(RAIZ, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
}).listen(PORTA, "127.0.0.1");
servidor.unref();
const APP = "http://127.0.0.1:" + PORTA + "/index.html";
const HOJE = new Date("2026-12-18T12:00:00-03:00"); // relógio fixo dos testes (sexta, 18/12/2026)

let ok = 0, falhas = [];
const igual = (a, b, msg) => { const A = JSON.stringify(a), B = JSON.stringify(b); if (A !== B) throw new Error((msg || "") + "\n   esperado: " + B + "\n   veio:     " + A); };
const verdade = (v, msg) => { if (!v) throw new Error(msg || "esperado verdadeiro"); };
async function t(nome, fn) { try { await fn(); ok++; console.log("  ok  " + nome); } catch (e) { falhas.push(nome); console.log("  FALHOU  " + nome + "\n   " + e.message); } }

async function nova(browser, url, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 900 }, timezoneId: "America/Sao_Paulo", locale: "pt-BR", ...(opts.ctx || {}) });
  if (opts.route) await ctx.route(/supabase\.co/, opts.route);
  ctx.setDefaultTimeout(5000);
  const p = await ctx.newPage();
  if (!opts.semRelogio) await p.clock.install({ time: HOJE });
  p.erros = [];
  p.on("pageerror", e => p.erros.push(e.message));
  await p.goto(url);
  await p.waitForTimeout(250);
  return p;
}

// ---------- dados de exemplo ----------
const T1 = { nome: "Comercial", ini: "08:00", fim: "17:00", pausa: 60 };          // 8h
const T2 = { nome: "Noite", ini: "22:00", fim: "06:00", pausa: 60 };              // 7h, vira o dia
const T3 = { nome: "Curto", ini: "08:00", fim: "16:00", pausa: 30 };              // 7h30, intervalo curto
const FUNC = { f1: { empresa: "lev", nome: "Ana", funcao: "Operadora" } };
const aj = (ini, jorn, pausa, real, banco) => ({ ini, jorn, pausa, real, banco });

async function calculos(browser) {
  console.log("\nCálculos");
  const p = await nova(browser, APP + "#teste");
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const set = o => ev(o => window.__t.set(o), o);

  await t("app abre em modo de teste sem erros", async () => { verdade(await ev(() => !!window.__t)); igual(p.erros, []); });

  await t("duração do turno (normal, noturno, sem intervalo)", async () => {
    igual(await ev(T => [__t.dur(T[0]), __t.dur(T[1]), __t.dur(T[2]), __t.dur({ ini: "08:00", fim: "08:00", pausa: 0 })], [T1, T2, T3]), [480, 420, 450, 0]);
  });
  await t("formato de horas", async () => {
    igual(await ev(() => [0, 60, 480, 504, 90, 605, 2490].map(__t.hm)), ["0h", "1h", "8h", "8h24", "1h30", "10h05", "41h30"]);
  });
  await t("saída prevista = entrada + jornada + intervalo (inclusive passando da meia-noite)", async () => {
    igual(await ev(() => [__t.saida("08:00", 480, 60), __t.saida("22:00", 420, 60), __t.saida("23:30", 120, 0), __t.saida("07:12", 504, 60), __t.saida("08:00", 480, "")]),
      ["17:00", "06:00", "01:30", "16:36", "16:00"]);
  });
  await t("leitura da jornada digitada", async () => {
    igual(await ev(() => ["8", "8:24", "8h", "8h30", "08:00", " 7:20 ", "abc", "8:75", "", "0", "0:00", "99", "18:01", "18:00", "-8"].map(__t.lerDur)),
      [480, 504, 480, 510, 480, 440, 0, 0, 0, 0, 0, 0, 0, 1080, 0]);
  });
  await t("limite semanal: 44h até a semana de 14/12/2026, depois 42h, 40h a partir de 13/12/2027", async () => {
    igual(await ev(() => ["2026-11-30", "2026-12-07", "2026-12-14", "2027-06-07", "2027-12-06", "2027-12-13", "2028-01-03"].map(d => __t.limite(new Date(d + "T12:00:00")))),
      [44, 44, 42, 42, 42, 40, 40]);
  });

  // Semana antes da 5x2 (30/11 a 06/12/2026, limite 44h) com ajustes por dia
  const W = "2026-11-30";
  const base = {
    func: FUNC, turnos: { t1: T1, t2: T2, t3: T3 }, seg: W, emp: "lev",
    esc: {
      ["lev_" + W + "_f1"]: { dias: ["t1", "t1", "t1", "t1", "t1", "folga", "folga"], aj: {
        0: aj("08:00", 480, 60, "18:30", true),   // +1h30 no banco
        1: aj("08:00", 480, 60, "19:00", false),  // 2h de extra paga
        2: aj("08:00", 480, 60, "16:00", true),   // saiu 1h antes: −1h no banco
        3: aj("08:00", 480, 60, "16:00", false),  // saiu antes, sem banco
      } },
    },
  };
  await set(base);
  await t("dia com crédito no banco", async () => {
    igual(await ev(() => { const v = __t.efetivo("f1", new Date("2026-11-30T12:00:00"), 0); return [v.fim, v.banco, v.extra, __t.dur(v)]; }), ["18:30", 90, 0, 570]);
  });
  await t("dia com hora extra paga", async () => {
    igual(await ev(() => { const v = __t.efetivo("f1", new Date("2026-11-30T12:00:00"), 1); return [v.fim, v.banco, v.extra]; }), ["19:00", 0, 120]);
  });
  await t("saída antes: débito no banco ou nada (paga)", async () => {
    igual(await ev(() => { const s = new Date("2026-11-30T12:00:00"); const a = __t.efetivo("f1", s, 2), b = __t.efetivo("f1", s, 3); return [a.banco, a.extra, b.banco, b.extra]; }), [-60, 0, 0, 0]);
  });
  await t("dia sem ajuste usa o turno", async () => {
    igual(await ev(() => { const v = __t.efetivo("f1", new Date("2026-11-30T12:00:00"), 4); return [v.ini, v.fim, v.extra, v.ajustado || false]; }), ["08:00", "17:00", 0, false]);
  });
  await t("resumo da semana: total, extra, banco e sem alertas", async () => {
    igual(await ev(() => __t.analisar("f1", new Date("2026-11-30T12:00:00"))), { total: 2490, extra: 120, banco: 30, al: [] });
  });
  await t("exatamente 2h extras não alerta; 2h01 alerta", async () => {
    const e = JSON.parse(JSON.stringify(base.esc)); e["lev_" + W + "_f1"].aj[1].real = "19:01"; await set({ esc: e });
    const a = await ev(() => __t.analisar("f1", new Date("2026-11-30T12:00:00")));
    verdade(a.al.some(x => x[1] === "Ter: mais de 2h extras"), JSON.stringify(a.al)); igual(a.extra, 121);
    await set({ esc: base.esc });
  });

  await t("turno noturno com ajuste (saída depois das 6h)", async () => {
    await set({ esc: { ["lev_" + W + "_f1"]: { dias: ["t2", "t2", "t2", "t2", "t2", "folga", "folga"], aj: { 0: aj("22:00", 420, 60, "07:00", true), 1: aj("22:00", 420, 60, "05:00", true) } } } });
    const r = await ev(() => { const s = new Date("2026-11-30T12:00:00"); return [__t.efetivo("f1", s, 0).banco, __t.efetivo("f1", s, 1).banco, __t.analisar("f1", s)]; });
    igual(r[0], 60); igual(r[1], -60); igual(r[2].total, 420 * 5); igual(r[2].banco, 0); igual(r[2].al, []);
  });

  await t("saldo do banco soma semanas, ignora dias futuros e outra empresa", async () => {
    await set({ func: { ...FUNC, g1: { empresa: "loc", nome: "Gil" } }, esc: {
      ["lev_2026-11-30_f1"]: { dias: ["t1", "t1", "t1", "t1", "t1", "folga", "folga"], aj: { 0: aj("08:00", 480, 60, "18:30", true), 2: aj("08:00", 480, 60, "16:00", true), 1: aj("08:00", 480, 60, "19:00", false) } },
      ["lev_2026-12-07_f1"]: { dias: ["t1", "t1", "t1", "t1", "t1", "folga", "folga"], aj: { 4: aj("08:00", 480, 60, "17:45", true) } },
      ["lev_2026-12-14_f1"]: { dias: ["t1", "t1", "t1", "t1", "t1", "t1", "folga"], aj: { 3: aj("08:00", 480, 60, "17:30", true), 4: aj("08:00", 480, 60, "17:20", true), 5: aj("08:00", 480, 60, "20:00", true) } },
      ["lev_2026-12-21_f1"]: { dias: ["t1", "t1", "t1", "t1", "t1", "folga", "folga"], aj: { 0: aj("08:00", 480, 60, "18:00", true) } },
      ["loc_2026-11-30_f1"]: { dias: ["t1"], aj: { 0: aj("08:00", 480, 60, "20:00", true) } },
    } });
    // 90 − 60 + 45 + 30 (quinta 17/12) + 20 (sexta 18/12, hoje) = 125; sábado 19/12 e semana 21/12 ainda não contam
    igual(await ev(() => __t.saldo("f1")), 125);
    igual(await ev(() => __t.saldoTxt(__t.saldo("f1"))), "crédito 2h05");
    igual(await ev(() => [__t.saldoTxt(-75), __t.saldoTxt(0)]), ["débito 1h15", "0h"]);
  });

  const semana = async (w, dias, extra = {}) => { await set({ seg: w, esc: { ["lev_" + w + "_f1"]: { dias, ...extra } } }); return ev(w => __t.analisar("f1", new Date(w + "T12:00:00")), w); };
  const textos = a => a.al.map(x => x[1]);
  await t("6 dias de 8h antes da 5x2 (44h): só passa 4h", async () => {
    igual(textos(await semana("2026-11-30", ["t1", "t1", "t1", "t1", "t1", "t1", "folga"])), ["Passou 4h de 44h"]);
  });
  await t("6 dias de 8h na 5x2 (42h): passa 6h, mais de 5 dias, menos de 2 folgas", async () => {
    igual(textos(await semana("2026-12-14", ["t1", "t1", "t1", "t1", "t1", "t1", "folga"])), ["Passou 6h de 42h", "Mais de 5 dias de trabalho", "Menos de 2 folgas"]);
  });
  await t("5x2 certinha (40h) não alerta", async () => {
    const a = await semana("2026-12-14", ["t1", "t1", "t1", "t1", "t1", "folga", "folga"]); igual(a.total, 2400); igual(a.al, []);
  });
  await t("7 dias sem folga antes da 5x2", async () => {
    igual(textos(await semana("2026-11-30", ["t1", "t1", "t1", "t1", "t1", "t1", "t1"])), ["Passou 12h de 44h", "Mais de 6 dias de trabalho", "Sem folga", "Trabalha no domingo"]);
  });
  await t("trabalho no domingo avisa", async () => {
    verdade(textos(await semana("2026-12-14", ["folga", "t1", "t1", "t1", "t1", "folga", "t1"])).includes("Trabalha no domingo"));
  });
  await t("intervalo menor que 1h em jornada de mais de 6h", async () => {
    igual(textos(await semana("2026-12-14", ["t3", "folga", "folga", "", "", "", ""])), ["Seg: intervalo menor que 1h", "4 dia(s) sem definir"]);
  });
  await t("menos de 11h de descanso entre dias", async () => {
    igual(textos(await semana("2026-12-14", ["t2", "t1", "folga", "folga", "t1", "t1", "t1"])).filter(x => x.includes("descanso")), ["Ter: menos de 11h de descanso"]);
  });
  await t("descanso olha o domingo da semana anterior", async () => {
    await set({ seg: "2026-12-14", esc: { "lev_2026-12-07_f1": { dias: ["folga", "folga", "", "", "", "", "t2"] }, "lev_2026-12-14_f1": { dias: ["t1", "t1", "t1", "t1", "t1", "folga", "folga"] } } });
    igual((await ev(() => __t.analisar("f1", new Date("2026-12-14T12:00:00")))).al.map(x => x[1]), ["Seg: menos de 11h de descanso"]);
  });
  await t("semana vazia e dias sem definir", async () => {
    igual(textos(await semana("2026-12-14", ["", "", "", "", "", "", ""])), ["Sem escala"]);
  });
  await t("férias e atestado não contam horas nem cobram folga", async () => {
    const a = await semana("2026-12-14", ["ferias", "ferias", "ferias", "ferias", "ferias", "ferias", "ferias"]); igual([a.total, a.al], [0, []]);
    const b = await semana("2026-12-14", ["t1", "atestado", "t1", "t1", "t1", "folga", "folga"]); igual([b.total, b.al], [1920, []]);
  });
  await t("turno apagado continua nas semanas antigas (horário congelado)", async () => {
    await set({ turnos: { t1: T1 }, seg: "2026-11-30", esc: { "lev_2026-11-30_f1": { dias: ["velho", "velho", "velho", "velho", "velho", "folga", "folga"], t: { velho: { nome: "Antigo", ini: "07:00", fim: "15:00", pausa: 60 } } } } });
    igual(await ev(() => __t.analisar("f1", new Date("2026-11-30T12:00:00")).total), 2100);
  });

  console.log("\nWhatsApp e planilha");
  await set({ func: { f1: { empresa: "lev", nome: "Ana", funcao: "=SOMA(A1)" }, f2: { empresa: "lev", nome: "Bruno" }, g1: { empresa: "loc", nome: "Gil" } },
    turnos: { t1: T1 }, seg: "2026-11-30", esc: { "lev_2026-11-30_f1": base.esc["lev_2026-11-30_f1"], "lev_2026-11-30_f2": { dias: ["t1", "ferias", "", "", "", "", ""] } } });
  await t("texto do WhatsApp", async () => {
    const z = await ev(() => __t.textoZap());
    verdade(z.startsWith("*ESCALA LEVANTECH*\n30/11 a 06/12\n\n*Ana*\n"), z.slice(0, 60));
    for (const linha of ["Seg 30/11: 08:00 às 18:30 (banco: crédito 1h30)", "Ter 01/12: 08:00 às 19:00 (extra 2h)", "Qua 02/12: 08:00 às 16:00 (banco: débito 1h)", "Qui 03/12: 08:00 às 16:00", "Sex 04/12: 08:00 às 17:00", "Sáb 05/12: Folga", "*Bruno*\nSeg 30/11: 08:00 às 17:00\nTer 01/12: Férias\nQua 02/12: a definir"])
      verdade(z.includes(linha + "\n") || z.endsWith(linha), "faltou: " + linha);
    verdade(!z.includes("Gil"), "não pode ter funcionário da outra empresa");
  });
  await t("planilha CSV (Excel): BOM, ponto e vírgula, totais e proteção contra fórmula", async () => {
    const c = await ev(() => __t.textoCSV());
    verdade(c.startsWith("﻿"), "sem BOM");
    const l = c.slice(1).split("\r\n");
    igual(l.length, 3);
    igual(l[0], '"Funcionário";"Função";"Seg 30/11";"Ter 01/12";"Qua 02/12";"Qui 03/12";"Sex 04/12";"Sáb 05/12";"Dom 06/12";"Horas";"Hora extra";"Banco na semana";"Saldo do banco";"Assinatura"');
    igual(l[1], `"Ana";"'=SOMA(A1)";"08:00-18:30";"08:00-19:00";"08:00-16:00";"08:00-16:00";"08:00-17:00";"Folga";"Folga";"41h30";"2h";"crédito 30min";"crédito 30min";""`.replace(/30min/g, "0h30"));
  });

  igual(p.erros, [], "erros na página");
  await p.context().close();
}

module.exports = { t, igual, verdade, nova, APP, HOJE, calculos, resultado: () => ({ ok, falhas }) };

if (require.main === module) (async () => {
  const browser = await chromium.launch();
  await calculos(browser);
  for (const f of ["tela", "nuvem"]) await require("./" + f).rodar(browser);
  await browser.close();
  console.log("\n" + ok + " testes passaram, " + falhas.length + " falharam" + (falhas.length ? ":\n - " + falhas.join("\n - ") : ""));
  process.exit(falhas.length ? 1 : 0);
})();
