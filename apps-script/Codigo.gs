// Escala 5x2: API da planilha. Cole este código em Extensões > Apps Script.
// 1) Rode a função "configurar" uma vez (autorize) e anote o código de acesso que aparece no registro.
// 2) Implantar > Nova implantação > App da Web: executar como "Eu", acesso "Qualquer pessoa". Copie o link.
const COLS = ['func', 'turnos', 'escalas'];
const ss = SpreadsheetApp.getActive();
const props = PropertiesService.getScriptProperties();

function configurar() {
  COLS.forEach(c => {
    if (!ss.getSheetByName(c)) ss.insertSheet(c).appendRow(['id', 'dados', 'atualizado_em', 'por']);
  });
  if (!ss.getSheetByName('alteracoes')) ss.insertSheet('alteracoes').appendRow(['quando', 'quem', 'o_que']);
  if (!props.getProperty('CODIGO')) props.setProperty('CODIGO', Utilities.getUuid().replace(/-/g, '').slice(0, 10));
  Logger.log('Código de acesso do app: ' + props.getProperty('CODIGO'));
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
const autorizado = c => !!c && c === props.getProperty('CODIGO');
const versao = () => +(props.getProperty('VERSAO') || 0);

function doGet(e) {
  const q = e.parameter || {};
  if (!autorizado(q.codigo)) return json({ erro: 'codigo' });
  if (q.acao === 'versao') return json({ versao: versao(), ultimo: JSON.parse(props.getProperty('ULTIMO') || 'null') });
  if (q.acao === 'log') {
    const sh = ss.getSheetByName('alteracoes'), n = sh.getLastRow(), k = Math.min(40, n - 1);
    const v = k > 0 ? sh.getRange(n - k + 1, 1, k, 3).getValues() : [];
    return json({ log: v.reverse().map(r => ({ quando: r[0], quem: r[1], oque: r[2] })) });
  }
  const d = { versao: versao() };
  COLS.forEach(c => {
    d[c] = {};
    ss.getSheetByName(c).getDataRange().getValues().slice(1).forEach(r => {
      if (r[0] && r[1]) try { d[c][String(r[0])] = JSON.parse(r[1]); } catch (err) {}
    });
  });
  return json(d);
}

function doPost(e) {
  const b = JSON.parse(e.postData.contents);
  if (!autorizado(b.codigo)) return json({ erro: 'codigo' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const agora = new Date(), quem = String(b.quem || '').slice(0, 60);
    (b.ops || []).forEach(o => {
      if (COLS.indexOf(o.col) < 0 || !o.id) return;
      const sh = ss.getSheetByName(o.col);
      const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(r => String(r[0]));
      const i = ids.indexOf(String(o.id));
      if (o.v == null) { if (i > 0) sh.deleteRow(i + 1); return; }
      const linha = [String(o.id), JSON.stringify(o.v), agora, quem];
      if (i > 0) sh.getRange(i + 1, 1, 1, 4).setValues([linha]); else sh.appendRow(linha);
    });
    const desc = String(b.desc || '').slice(0, 300);
    if (desc) ss.getSheetByName('alteracoes').appendRow([agora, quem, desc]);
    const v = versao() + 1;
    props.setProperty('VERSAO', String(v));
    props.setProperty('ULTIMO', JSON.stringify({ quem: quem, desc: desc, quando: agora, versao: v }));
    return json({ ok: true, versao: v });
  } finally {
    lock.releaseLock();
  }
}
