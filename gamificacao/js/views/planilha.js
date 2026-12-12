// Leitura de planilha (.xlsx ou .csv) para importar pessoas. Precisa de uma coluna de e-mail; nome, empresa, cargo e WhatsApp entram se existirem;
// as outras colunas ficam guardadas no cadastro ("extra"). Nada é gravado aqui: devolve as pessoas lidas para a pessoa conferir antes.
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const emailOk = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

function parseCSV(t) {
  t = t.replace(/^﻿/, '');
  const l1 = t.split('\n')[0]; const d = (l1.match(/;/g) || []).length > (l1.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let r = [''], q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { r[r.length - 1] += '"'; i++; } else q = false; } else r[r.length - 1] += ch; }
    else if (ch === '"') q = true; else if (ch === d) r.push(''); else if (ch === '\n') { rows.push(r); r = ['']; } else if (ch !== '\r') r[r.length - 1] += ch;
  }
  if (r.length > 1 || r[0]) rows.push(r);
  return rows;
}
function carregarXLSX() {
  return new Promise((ok, err) => {
    if (window.XLSX) return ok(window.XLSX);
    const s = document.createElement('script'); s.src = '/gamificacao/vendor/xlsx.full.min.js'; s.onload = () => ok(window.XLSX); s.onerror = err; document.head.appendChild(s);
  });
}

export async function lerPlanilha(arquivo) {
  let rows;
  try {
    if (/\.xlsx?$/i.test(arquivo.name)) { const X = await carregarXLSX(); const wb = X.read(await arquivo.arrayBuffer(), { type: 'array' }); rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false }); }
    else rows = parseCSV(await arquivo.text());
  } catch (e) { throw new Error('Não deu para ler a planilha. Salve como .xlsx ou .csv e tente de novo.'); }
  rows = rows.filter((r) => r.some((c) => String(c).trim()));
  if (rows.length < 2) throw new Error('A planilha está vazia.');
  const hd = rows[0].map(semAcento); const idx = (t) => hd.findIndex((h) => t.some((x) => h.includes(x)));
  const iE = idx(['e-mail', 'email', 'mail']), iN = idx(['nome', 'name']), iEmp = idx(['empresa', 'company', 'organizacao']), iC = idx(['cargo', 'funcao', 'role', 'posicao']), iT = idx(['whats', 'telefone', 'celular', 'fone']);
  if (iE < 0) throw new Error('Não achei a coluna de e-mail. Ela precisa ter "e-mail" no título.');
  const usadas = [iE, iN, iEmp, iC, iT]; const pessoas = []; const invalidos = [];
  rows.slice(1).forEach((r) => {
    const em = String(r[iE] || '').trim().toLowerCase();
    if (!emailOk(em)) { if (String(r[iE]).trim()) invalidos.push(String(r[iE])); return; }
    const extra = {};
    rows[0].forEach((h, k) => { if (!usadas.includes(k) && String(r[k] || '').trim()) extra[String(h).trim() || 'Coluna ' + (k + 1)] = String(r[k]).trim(); });
    const g = (i) => (i >= 0 ? String(r[i] || '').trim() : '');
    pessoas.push({ email: em, nome: g(iN), empresa: g(iEmp), cargo: g(iC), whatsapp: g(iT), extra });
  });
  return { pessoas, invalidos };
}
