// Testes de tela usando o modo demonstração (dados de exemplo, nada é salvo)
const { t: teste, igual, verdade, nova, APP } = require("./testes");

const celula = (p, card, dia) => p.locator(".p").nth(card).locator(".d").nth(dia);
const resumo = p => p.$$eval("#aRes div", ds => ds.map(d => d.children[0].textContent + ": " + d.children[1].textContent));

async function fluxo(browser, nome, viewport, escuro) {
  console.log("\nTela " + nome);
  const p = await nova(browser, APP + "#demo", { viewport });
  if (escuro) { await p.click("#tema"); }
  const t = (n, fn) => teste(n, async () => { try { await fn(); } finally { await p.evaluate(() => { const d = document.getElementById("dia"); if (d.open) d.close(); }); } });

  await t(nome + ": abre a demonstração com 3 pessoas da LEVANTECH", async () => {
    igual(await p.locator(".p").count(), 3);
    igual(await p.textContent("#semana"), "14/12 a 20/12");
    igual(p.erros, []);
  });
  await t(nome + ": nada passa da largura da tela", async () => {
    const r = await p.evaluate(() => ({ doc: document.documentElement.scrollWidth, w: innerWidth }));
    verdade(r.doc <= r.w, JSON.stringify(r));
  });
  await t(nome + ": célula com banco mostra +1h30 bh e saldo do banco", async () => {
    igual(await celula(p, 0, 1).locator(".ex").textContent(), "+1h30 bh");
    verdade((await p.locator(".p").nth(0).locator(".tags").textContent()).includes("Banco +0h30"));
  });
  await t(nome + ": lançar saída mais tarde (banco), resumo e salvar", async () => {
    await celula(p, 0, 0).click();
    verdade(await p.isVisible("#dia"));
    igual(await resumo(p), ["Saída prevista: 17:00", "Saída real: igual à prevista", "Horas trabalhadas: 8h", "Diferença: nenhuma"]);
    await p.fill("#aReal", "18:00");
    igual(await resumo(p), ["Saída prevista: 17:00", "Saída real: 18:00", "Horas trabalhadas: 9h", "Crédito no banco: +1h"]);
    await p.selectOption("#aDest", "pag");
    igual((await resumo(p))[3], "Hora extra: +1h");
    await p.fill("#aReal", "16:30");
    igual((await resumo(p))[3], "Faltaram: −0h30");
    await p.selectOption("#aDest", "banco");
    igual((await resumo(p))[3], "Débito no banco: −0h30");
    await p.fill("#aReal", "18:00");
    await p.click("#aSalvar");
    verdade(!(await p.isVisible("#dia")), "o diálogo devia fechar");
    igual(await celula(p, 0, 0).locator(".ex").textContent(), "+1h bh");
    verdade((await p.locator(".p").nth(0).locator(".tags").textContent()).includes("Banco +1h30"));
    igual(await p.locator(".p").nth(0).locator(".hr b").textContent(), "42h30");
  });
  await t(nome + ": saída real digitada errada não salva", async () => {
    await celula(p, 0, 2).click();
    await p.fill("#aReal", "07:00");
    verdade((await p.textContent("#aAviso")).includes("Confira a saída real"));
    await p.click("#aSalvar");
    verdade(await p.isVisible("#dia"), "não devia salvar");
    await p.click("#dFechar");
    igual(await celula(p, 0, 2).locator(".ex").count(), 0);
  });
  await t(nome + ": mudar a jornada e o intervalo do dia", async () => {
    await celula(p, 1, 2).click(); // Bruno, turno Manhã 06:00–14:20
    await p.fill("#aJorn", "6");
    igual((await resumo(p))[0], "Saída prevista: 13:00");
    verdade((await p.textContent("#aAviso")).includes("menor que a do turno"));
    await p.fill("#aJorn", "7:20"); await p.fill("#aPausa", "-30");
    igual((await resumo(p))[0], "Saída prevista: 13:20", "intervalo negativo deve contar como 0");
    await p.click("#dFechar");
  });
  await t(nome + ": campos do diálogo não se sobrepõem e cabem na tela", async () => {
    await celula(p, 0, 3).click();
    const r = await p.evaluate(() => {
      const bx = ["aIni", "aJorn", "aPausa", "aReal", "aDest"].map(i => document.getElementById(i).getBoundingClientRect());
      const d = document.getElementById("dia").getBoundingClientRect();
      const cruza = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      let sob = []; bx.forEach((a, i) => bx.forEach((b, j) => { if (i < j && cruza(a, b)) sob.push(i + "x" + j) }));
      return { sob, fora: bx.filter(b => b.left < d.left || b.right > d.right + 0.5).length, dw: d.width, vw: innerWidth, alto: bx.every(b => b.height >= 36) };
    });
    igual(r.sob, []); igual(r.fora, 0); verdade(r.dw <= r.vw, "diálogo maior que a tela"); verdade(r.alto, "campo baixo demais");
    await p.click("#dFechar");
  });
  await t(nome + ": voltar ao turno desfaz o ajuste", async () => {
    await celula(p, 0, 0).click();
    verdade(await p.isVisible("#aTurno"));
    await p.click("#aTurno");
    igual(await celula(p, 0, 0).locator(".ex").count(), 0);
    igual(await p.locator(".p").nth(0).locator(".hr b").textContent(), "41h30");
  });
  await t(nome + ": marcar folga num dia", async () => {
    await celula(p, 2, 3).click();
    await p.click('#dOpc button:has-text("Folga")');
    verdade(!(await p.isVisible("#dia")));
    verdade((await celula(p, 2, 3).getAttribute("class")).includes("folga"));
    igual(await p.locator(".p").nth(2).locator(".hr b").textContent(), "24h"); // Carla: 4 dias de 8h viram 3
  });
  await t(nome + ": preencher semana nova e copiar a anterior", async () => {
    await p.click("#prox");
    igual(await p.textContent("#semana"), "21/12 a 27/12");
    igual(await p.locator(".d.vazio").count(), 21);
    await p.click("#padrao");
    igual(await p.locator(".d.vazio").count(), 0);
    igual(await p.locator(".p").nth(1).locator(".hr b").textContent(), "40h");
    await p.click("#prox");
    await p.click("#maisD summary");
    await p.click("#copiar");
    igual(await p.locator(".d.vazio").count(), 0);
    await p.click("#hoje");
    igual(await p.textContent("#semana"), "14/12 a 20/12");
  });
  await t(nome + ": mudar o horário do turno não mexe nas semanas fechadas", async () => {
    await p.click("[data-aba=cad]");
    const ini = p.locator("#turnos .item").nth(0).locator("input[type=time]").nth(0);
    await ini.fill("09:00"); await ini.dispatchEvent("change");
    await p.click("[data-aba=semana]");
    verdade((await celula(p, 0, 3).getAttribute("aria-label")).includes("09:00 às 17:00"));
    await p.click("#ant");
    verdade((await celula(p, 0, 0).getAttribute("aria-label")).includes("08:00 às 17:00"), "semana passada devia manter 08:00");
    await p.click("#hoje");
  });
  await t(nome + ": adicionar funcionário só com nome, pelo formulário", async () => {
    await p.click("[data-aba=cad]");
    const antes = await p.locator("#funcs .item").count();
    await p.click("#addF");
    igual(await p.locator("#funcs .item").count(), antes, "sem nome não pode adicionar");
    verdade((await p.textContent("#status")).includes("nome"));
    verdade((await p.locator("#nfNome").boundingBox()).y < (await p.locator("#funcs .item").first().boundingBox()).y, "formulário de funcionário devia ficar acima da lista");
    verdade((await p.locator("#ntNome").boundingBox()).y < (await p.locator("#turnos .item").first().boundingBox()).y, "formulário de turno devia ficar acima da lista");
    await p.fill("#nfNome", "Davi Teste"); await p.fill("#nfFun", "Ajudante"); await p.click("#addF");
    igual(await p.locator("#funcs .item").count(), antes + 1);
    igual(await p.inputValue("#nfNome"), "");
    await p.click("#addT");
    igual(await p.locator("#turnos .item").count(), 3, "turno sem nome não pode entrar");
    await p.fill("#ntNome", "Noite"); await p.fill("#ntIni", "22:00"); await p.fill("#ntFim", "06:00"); await p.click("#addT");
    igual(await p.locator("#turnos .item").count(), 4);
    verdade((await p.locator("#turnos .item").nth(3).textContent()).includes("7h"));
    await p.click("[data-aba=semana]");
    igual(await p.locator(".p").count(), 4);
  });
  await t(nome + ": funcionário removido sai da semana atual, mas fica nas semanas passadas", async () => {
    await p.click("[data-aba=cad]");
    const remover = async nomeF => {
      const i = await p.$$eval("#funcs .item", (its, n) => its.findIndex(e => e.querySelector("input").value === n), nomeF);
      verdade(i >= 0, "não achei " + nomeF);
      await p.locator("#funcs .item").nth(i).locator("button:has-text('Remover')").click();
      await p.locator("#funcs button:has-text('Confirmar remoção')").click();
    };
    await remover("Davi Teste"); await remover("Bruno Lima");
    await p.click("[data-aba=semana]");
    igual(await p.locator(".p").count(), 2, "Bruno e Davi saem da semana atual");
    await p.click("#prox"); igual(await p.locator(".p").count(), 2); await p.click("#hoje");
    await p.click("#ant");
    verdade((await p.locator("#pessoas").textContent()).includes("Bruno Lima"), "Bruno continua na semana passada");
    await p.click("#hoje");
  });
  await t(nome + ": histórico mostra banco e semanas", async () => {
    await p.click("[data-aba=hist]");
    verdade(await p.locator("#bk div").count() >= 2);
    verdade(await p.locator("#hist article").count() >= 2);
    await p.click("[data-aba=semana]");
  });
  await t(nome + ": troca de empresa", async () => {
    const sel = await p.$("#emp"); if (!sel) return;
    await p.selectOption("#emp", "loc");
    igual(await p.locator(".p").count(), 2);
    await p.selectOption("#emp", "lev");
  });
  await t(nome + ": Mais/Menos opções fica ao lado de Preencher semana", async () => {
    await p.evaluate(() => { const d = document.getElementById("maisD"); d.open = false; });
    await p.waitForTimeout(50);
    for (const aberto of [false, true]) {
      if (aberto) { await p.click("#maisD summary"); await p.locator("#copiar").waitFor({ state: "visible", timeout: 3000 }); }
      const a = await p.locator("#padrao").boundingBox(), c = await p.locator("#maisD summary").boundingBox();
      verdade(Math.abs(a.y - c.y) < 2 && c.x > a.x, "não está na mesma linha (" + (aberto ? "aberto" : "fechado") + ")");
      igual((await p.locator("#maisD summary").innerText()).trim(), aberto ? "Menos opções" : "Mais opções");
      igual(await p.isVisible("#copiar"), aberto);
    }
    await p.click("#maisD summary");
  });
  await t(nome + ": baixar cópia de segurança e planilha", async () => {
    await p.click("[data-aba=cad]");
    const [d] = await Promise.all([p.waitForEvent("download", { timeout: 5000 }), p.click("#exp")]);
    verdade(/^escala5x2_copia_\d{4}-\d{2}-\d{2}\.json$/.test(d.suggestedFilename()), d.suggestedFilename());
    const j = JSON.parse(require("fs").readFileSync(await d.path(), "utf8"));
    igual(j.app, "escala5x2"); verdade(Object.keys(j.func).length >= 3 && Object.keys(j.escalas).length >= 3);
    await p.click("[data-aba=semana]"); await p.click("#maisD summary");
    const [c] = await Promise.all([p.waitForEvent("download", { timeout: 5000 }), p.click("#csv")]);
    verdade(c.suggestedFilename().endsWith(".csv"));
    await p.click("#maisD summary");
  });
  await t(nome + ": no app do Windows a cópia é gravada pelo próprio app", async () => {
    await p.evaluate(() => { window.__salvos = []; window.__TAURI_INTERNALS__ = { invoke: async (cmd, a) => { window.__salvos.push([cmd, a.nome, a.conteudo.length]); return "C:\\Users\\x\\Downloads\\" + a.nome; } }; });
    await p.click("[data-aba=cad]"); await p.click("#exp");
    await p.waitForFunction(() => window.__salvos.length === 1);
    const r = await p.evaluate(() => window.__salvos[0]);
    igual(r[0], "salvar_arquivo"); verdade(r[1].endsWith(".json") && r[2] > 100);
    verdade((await p.textContent("#status")).startsWith("Salvo em C:"));
    await p.evaluate(() => { delete window.__TAURI_INTERNALS__; });
    await p.click("[data-aba=semana]");
  });
  await t(nome + ": continua sem nada passando da largura", async () => {
    const r = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); verdade(r[0] <= r[1], JSON.stringify(r));
    igual(p.erros, []);
  });
  if (escuro) await t(nome + ": modo escuro fica salvo depois de reabrir", async () => {
    await p.reload(); await p.waitForTimeout(200);
    verdade(await p.evaluate(() => document.documentElement.classList.contains("escuro")));
    igual(await p.textContent("#tema"), "Modo claro");
    await p.click("#tema");
    verdade(!(await p.evaluate(() => document.documentElement.classList.contains("escuro"))));
  });
  await t(nome + ": fontes carregadas (títulos Plus Jakarta Sans, texto Inter)", async () => {
    const r = await p.evaluate(async () => { await document.fonts.ready; const g = s => getComputedStyle(document.querySelector(s));
      return { fontes: [...document.fonts].filter(f => f.status === "loaded").map(f => f.family).sort(), h: g("#semana").fontFamily, nome: g(".nm strong").fontFamily, corpo: g("body").fontFamily, sub: [g(".nm span").fontWeight, g(".nm span").letterSpacing] }; });
    igual(r.fontes, ["Inter", "Plus Jakarta Sans"]);
    verdade(r.h.startsWith('"Plus Jakarta Sans"') && r.nome.startsWith('"Plus Jakarta Sans"') && r.corpo.startsWith("Inter"), JSON.stringify(r));
    igual(r.sub[0], "500");
  });
  await t(nome + ": textos legíveis (contraste mínimo 4,5)", async () => {
    const ruins = await p.evaluate(() => {
      const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
      const lum = c => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4) }); return .2126 * r + .7152 * g + .0722 * b };
      const fundo = e => { while (e) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] > .5) return c; e = e.parentElement } return [255, 255, 255] };
      const out = [];
      document.querySelectorAll("body *").forEach(e => {
        if (!e.offsetParent || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return;
        const a = lum(rgb(getComputedStyle(e).color)), b = lum(fundo(e)), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        if (r < 4.5) out.push(e.tagName + " '" + e.textContent.trim().slice(0, 20) + "' " + r.toFixed(2));
      });
      return out;
    });
    igual(ruins, []);
  });
  await p.context().close();
}

async function rodar(browser) {
  await fluxo(browser, "computador claro", { width: 1280, height: 900 }, false);
  await fluxo(browser, "celular claro", { width: 375, height: 812 }, false);
  await fluxo(browser, "celular escuro", { width: 375, height: 812 }, true);
  await fluxo(browser, "celular pequeno", { width: 320, height: 640 }, false);
}
module.exports = { rodar };
