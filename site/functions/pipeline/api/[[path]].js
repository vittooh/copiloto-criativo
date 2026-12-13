// API do pipeline de vendas do Copiloto crIAtivo. Uma rota so: /pipeline/api/<qualquer coisa>.
// Banco D1 proprio (binding PIPELINE). Uso interno; sem login por enquanto (vira um _middleware.js em /pipeline depois).
import { SITUACOES, CATEGORIAS, Erro, json, lerCorpo, txt, agora, validarNegocio, validarModulos, validarMaterial, validarPessoa, validarResponsaveis, slug, validarOrdem } from "../../lib/pipeline.js";

const id = (s) => (/^\d{1,9}$/.test(s) ? Number(s) : null);
const opcional = (v, max) => { const t = txt(v, max); return t === "" ? null : t; };

// ---------- listas configuráveis (tipos e etapas) ----------
const REGRAS = ["obrigatoria", "opcional", "bloqueada"];

async function listas(db) {
  const tipos = (await db.prepare("SELECT chave, nome, ordem, ativo FROM tipos ORDER BY ordem, nome").all()).results;
  const etapas = (await db.prepare("SELECT chave, nome, ordem FROM etapas ORDER BY ordem").all()).results;
  const gravadas = (await db.prepare("SELECT tipo, etapa, regra FROM fluxo").all()).results;
  // fluxo[tipo][etapa] = regra (sem linha gravada = obrigatoria)
  const fluxo = Object.fromEntries(tipos.map((t) => [t.chave, Object.fromEntries(etapas.map((e) => [e.chave, "obrigatoria"]))]));
  for (const g of gravadas) if (fluxo[g.tipo] && g.etapa in fluxo[g.tipo]) fluxo[g.tipo][g.etapa] = g.regra;
  return { tipos, etapas, fluxo, chaves: { tipos: tipos.map((t) => t.chave), etapas: etapas.map((e) => e.chave) } };
}

function exigirEtapaPermitida(L, tipo, etapa) {
  if (L.fluxo[tipo]?.[etapa] === "bloqueada") {
    const nomeE = L.etapas.find((e) => e.chave === etapa)?.nome || etapa, nomeT = L.tipos.find((t) => t.chave === tipo)?.nome || tipo;
    throw new Erro(400, `A etapa "${nomeE}" está bloqueada para ${nomeT}.`);
  }
}
// Avançar só pode saltar etapas que o tipo marca como "pode pular" (as bloqueadas nem contam). Voltar é livre.
function exigirCaminho(L, tipo, de, para) {
  const seq = L.etapas.filter((e) => L.fluxo[tipo]?.[e.chave] !== "bloqueada");
  const i = seq.findIndex((e) => e.chave === de), j = seq.findIndex((e) => e.chave === para);
  if (i < 0 || j <= i) return;
  const presa = seq.slice(i + 1, j).find((e) => L.fluxo[tipo]?.[e.chave] !== "opcional");
  if (presa) {
    const nomeT = L.tipos.find((t) => t.chave === tipo)?.nome || tipo;
    throw new Erro(400, `Em ${nomeT}, a etapa "${presa.nome}" é obrigatória: passe por ela antes de ir para "${seq[j].nome}".`);
  }
}
const primeiraPermitida = (L, tipo) => L.etapas.find((e) => L.fluxo[tipo]?.[e.chave] !== "bloqueada")?.chave;

// ---------- clientes ----------
const CAMPOS_CLIENTE = { nome: 120, segmento: 80, cidade: 80, site: 200, observacoes: 4000 };

function dadosCliente(b, parcial) {
  const out = {};
  for (const [k, max] of Object.entries(CAMPOS_CLIENTE)) if (!parcial || k in b) out[k] = opcional(b[k], max);
  if ((!parcial || "nome" in b) && !out.nome) throw new Erro(400, "Informe o nome do cliente.");
  return out;
}

async function cliente(db, cid) {
  const c = await db.prepare("SELECT * FROM clientes WHERE id = ?1").bind(cid).first();
  if (!c) throw new Erro(404, "Cliente não encontrado.");
  return c;
}

async function listarClientes(db) {
  const { results } = await db.prepare(
    `SELECT c.id, c.nome, c.segmento, c.cidade,
            COUNT(n.id) AS n_negocios,
            COALESCE(SUM(CASE WHEN n.situacao IN ('andamento','pausado') THEN n.valor_centavos END), 0) AS valor_aberto
       FROM clientes c LEFT JOIN negocios n ON n.cliente_id = c.id
      GROUP BY c.id ORDER BY c.nome COLLATE NOCASE`
  ).all();
  return { clientes: results };
}

async function criarCliente(db, b) {
  const d = dadosCliente(b, false), t = agora();
  const r = await db.prepare(
    "INSERT INTO clientes (nome, segmento, cidade, site, observacoes, criado_em, atualizado_em) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)"
  ).bind(d.nome, d.segmento, d.cidade, d.site, d.observacoes, t).run();
  return { cliente: await cliente(db, r.meta.last_row_id) };
}

async function verCliente(db, cid) {
  const c = await cliente(db, cid);
  const contatos = (await db.prepare("SELECT * FROM contatos WHERE cliente_id = ?1 ORDER BY principal DESC, nome").bind(cid).all()).results;
  const negocios = (await db.prepare("SELECT * FROM negocios WHERE cliente_id = ?1 ORDER BY atualizado_em DESC").bind(cid).all()).results.map(comModulos);
  return { cliente: c, contatos, negocios, materiais: await listarMateriais(db, "cliente_id", cid) };
}

// UPDATE so dos campos em d (nomes de coluna vem das listas fixas de campos, nunca do cliente HTTP).
function stmtAtualizar(db, tabela, rid, d, comData = true) {
  const ks = Object.keys(d);
  if (comData) { d.atualizado_em = agora(); ks.push("atualizado_em"); }
  if (!ks.length) return null;
  const sets = ks.map((k, i) => `${k} = ?${i + 1}`).join(", ");
  return db.prepare(`UPDATE ${tabela} SET ${sets} WHERE id = ?${ks.length + 1}`).bind(...ks.map((k) => d[k]), rid);
}

async function atualizar(db, tabela, rid, d, comData = true) {
  const s = stmtAtualizar(db, tabela, rid, d, comData);
  if (s) await s.run();
}

async function excluirCliente(db, cid) {
  await cliente(db, cid);
  const n = await db.prepare("SELECT COUNT(*) AS n FROM negocios WHERE cliente_id = ?1").bind(cid).first();
  if (n.n > 0) throw new Erro(409, "Cliente tem negócios. Marque-os como perdidos ou encerrados.");
  if ((await db.prepare("SELECT COUNT(*) AS n FROM leads WHERE cliente_id = ?1").bind(cid).first()).n)
    throw new Erro(409, "Essa empresa tem leads. Apague ou descarte os leads antes.");
  await db.batch([
    db.prepare("DELETE FROM materiais WHERE cliente_id = ?1").bind(cid),
    db.prepare("DELETE FROM contatos WHERE cliente_id = ?1").bind(cid),
    db.prepare("DELETE FROM clientes WHERE id = ?1").bind(cid),
  ]);
}

// ---------- contatos ----------
const CAMPOS_CONTATO = { nome: 120, cargo: 80, email: 254, whatsapp: 40 };

function dadosContato(b, parcial) {
  const out = {};
  for (const [k, max] of Object.entries(CAMPOS_CONTATO)) if (!parcial || k in b) out[k] = opcional(b[k], max);
  if (!parcial || "principal" in b) out.principal = b.principal ? 1 : 0;
  if ((!parcial || "nome" in b) && !out.nome) throw new Erro(400, "Informe o nome do contato.");
  return out;
}

async function contato(db, kid) {
  const k = await db.prepare("SELECT * FROM contatos WHERE id = ?1").bind(kid).first();
  if (!k) throw new Erro(404, "Contato não encontrado.");
  return k;
}

async function criarContato(db, cid, b) {
  await cliente(db, cid);
  const d = dadosContato(b, false);
  const r = await db.prepare("INSERT INTO contatos (cliente_id, nome, cargo, email, whatsapp, principal) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
    .bind(cid, d.nome, d.cargo, d.email, d.whatsapp, d.principal).run();
  return { contato: await contato(db, r.meta.last_row_id) };
}

// ---------- negocios ----------
const CHAVES = (l) => l.map((x) => x.chave);
const ABERTOS = ["andamento", "pausado"];
const hist = (db, nid, tipo, de, para, texto, quando) =>
  db.prepare("INSERT INTO historico (negocio_id, quando, tipo, de, para, texto) VALUES (?1, ?2, ?3, ?4, ?5, ?6)").bind(nid, quando, tipo, de, para, texto);

// ---------- equipe (responsáveis) ----------
async function pessoa(db, pid) {
  const p = await db.prepare("SELECT id, nome, email FROM pessoas WHERE id = ?1").bind(pid).first();
  if (!p) throw new Erro(404, "Pessoa não encontrada.");
  return p;
}

async function salvarPessoa(db, pid, b) {
  const d = validarPessoa(b, pid !== null);
  if (d.email) {
    const ja = await db.prepare("SELECT id FROM pessoas WHERE email = ?1 COLLATE NOCASE AND id <> ?2").bind(d.email, pid ?? 0).first();
    if (ja) throw new Erro(409, "Já existe uma pessoa com esse e-mail.");
  }
  if (pid === null) {
    const r = await db.prepare("INSERT INTO pessoas (nome, email, criado_em) VALUES (?1, ?2, ?3)").bind(d.nome, d.email ?? null, agora()).run();
    return { pessoa: await pessoa(db, r.meta.last_row_id) };
  }
  await pessoa(db, pid);
  await atualizar(db, "pessoas", pid, d, false);
  return { pessoa: await pessoa(db, pid) };
}

// Responsáveis de vários negócios de uma vez: { negocio_id: [{id, nome, email}] }, por nome.
async function responsaveisDe(db, ids) {
  const mapa = Object.fromEntries(ids.map((i) => [i, []]));
  if (!ids.length) return mapa;
  const { results } = await db.prepare(
    `SELECT nr.negocio_id, p.id, p.nome, p.email FROM negocio_responsaveis nr JOIN pessoas p ON p.id = nr.pessoa_id
      WHERE nr.negocio_id IN (${ids.map((_, i) => "?" + (i + 1)).join(",")}) ORDER BY p.nome COLLATE NOCASE, p.id`
  ).bind(...ids).all();
  for (const r of results) mapa[r.negocio_id].push({ id: r.id, nome: r.nome, email: r.email });
  return mapa;
}

// Responsáveis no cliente (contatos) de vários negócios: { negocio_id: [{id, nome, email, cargo}] }.
async function contatosDe(db, ids) {
  const mapa = Object.fromEntries(ids.map((i) => [i, []]));
  if (!ids.length) return mapa;
  const { results } = await db.prepare(
    `SELECT nc.negocio_id, c.id, c.nome, c.email, c.cargo FROM negocio_contatos nc JOIN contatos c ON c.id = nc.contato_id
      WHERE nc.negocio_id IN (${ids.map((_, i) => "?" + (i + 1)).join(",")}) ORDER BY c.nome COLLATE NOCASE, c.id`
  ).bind(...ids).all();
  for (const r of results) mapa[r.negocio_id].push({ id: r.id, nome: r.nome, email: r.email, cargo: r.cargo });
  return mapa;
}

async function comResponsaveis(db, negocios) {
  const ids = negocios.map((n) => n.id);
  const [resp, cont] = await Promise.all([responsaveisDe(db, ids), contatosDe(db, ids)]);
  return negocios.map((n) => ({ ...n, responsaveis: resp[n.id], contatos: cont[n.id] }));
}

// Contatos do negócio: todos precisam ser do mesmo cliente do negócio.
async function conferirContatos(db, cid, valor) {
  if (!Array.isArray(valor) || valor.some((x) => !Number.isInteger(x) || x < 1)) throw new Erro(400, "Contatos inválidos.");
  const ids = [...new Set(valor)];
  if (ids.length > 20) throw new Erro(400, "No máximo 20 responsáveis no cliente.");
  if (ids.length) {
    const r = await db.prepare(`SELECT COUNT(*) AS n FROM contatos WHERE cliente_id = ?1 AND id IN (${ids.map((_, i) => "?" + (i + 2)).join(",")})`).bind(cid, ...ids).first();
    if (r.n !== ids.length) throw new Erro(400, "Responsável no cliente precisa ser um contato desta empresa.");
  }
  return ids;
}

const stmtsContatos = (db, nid, ids) => [
  db.prepare("DELETE FROM negocio_contatos WHERE negocio_id = ?1").bind(nid),
  ...ids.map((k) => db.prepare("INSERT INTO negocio_contatos (negocio_id, contato_id) VALUES (?1, ?2)").bind(nid, k)),
];

// Troca os responsáveis do negócio pela lista de ids (todos precisam existir).
async function definirResponsaveis(db, nid, valor) {
  const ids = validarResponsaveis(valor);
  if (ids.length) {
    const r = await db.prepare(`SELECT COUNT(*) AS n FROM pessoas WHERE id IN (${ids.map((_, i) => "?" + (i + 1)).join(",")})`).bind(...ids).first();
    if (r.n !== ids.length) throw new Erro(400, "Responsável não encontrado.");
  }
  await db.batch([
    db.prepare("DELETE FROM negocio_responsaveis WHERE negocio_id = ?1").bind(nid),
    ...ids.map((pid) => db.prepare("INSERT INTO negocio_responsaveis (negocio_id, pessoa_id) VALUES (?1, ?2)").bind(nid, pid)),
  ]);
}

// A coluna modulos guarda um array JSON; nas respostas ela sai como array.
function comModulos(n) {
  let m = [];
  try { m = JSON.parse(n.modulos || "[]"); } catch { /* valor antigo invalido vira lista vazia */ }
  return { ...n, modulos: Array.isArray(m) ? m : [] };
}

async function negocio(db, nid) {
  const n = await db.prepare("SELECT * FROM negocios WHERE id = ?1").bind(nid).first();
  if (!n) throw new Erro(404, "Negócio não encontrado.");
  return (await comResponsaveis(db, [comModulos(n)]))[0];
}

// Troca cada nome pelo nome já cadastrado (sem diferenciar maiúsculas) e cadastra os novos.
async function registrarModulos(db, tipo, nomes) {
  const out = [];
  for (const nome of nomes) {
    const ja = await db.prepare("SELECT nome FROM modulos WHERE tipo = ?1 AND nome = ?2 COLLATE NOCASE").bind(tipo, nome).first();
    if (ja) { if (!out.includes(ja.nome)) out.push(ja.nome); continue; }
    await db.prepare("INSERT INTO modulos (tipo, nome, fixo, ordem, criado_em) VALUES (?1, ?2, 0, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM modulos WHERE tipo = ?1), ?3)").bind(tipo, nome, agora()).run();
    out.push(nome);
  }
  return out;
}

// Derivações (ofertas) escolhidas no negócio; valem para qualquer tipo. Nomes novos entram na lista do tipo.
async function modulosDoNegocio(db, tipo, valor) {
  return JSON.stringify(await registrarModulos(db, tipo, validarModulos(valor)));
}

function filtroDe(v, lista, nome) {
  if (!v) return null;
  if (!CHAVES(lista).includes(v)) throw new Erro(400, `Filtro inválido: ${nome}.`);
  return v;
}

async function listarNegocios(db, sp) {
  const where = [], args = [];
  const add = (cond, v) => { args.push(v); where.push(cond.replaceAll("?", "?" + args.length)); };
  const L = await listas(db);
  const tipo = filtroDe(sp.get("tipo"), L.tipos, "tipo"), etapa = filtroDe(sp.get("etapa"), L.etapas, "etapa");
  if (tipo) add("n.tipo = ?", tipo);
  if (etapa) add("n.etapa = ?", etapa);
  const sit = sp.get("situacao") || "";
  if (sit === "") where.push("n.situacao IN ('andamento','pausado')");
  else if (sit !== "todas") add("n.situacao = ?", filtroDe(sit, SITUACOES, "situacao"));
  const q = txt(sp.get("q"), 100);
  if (q) add("(n.titulo LIKE ? ESCAPE '\\' OR c.nome LIKE ? ESCAPE '\\')", "%" + q.replace(/[\\%_]/g, (m) => "\\" + m) + "%");
  const { results } = await db.prepare(
    `SELECT n.*, c.nome AS cliente_nome FROM negocios n JOIN clientes c ON c.id = n.cliente_id
      ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY n.proximo_passo_data IS NULL, n.proximo_passo_data, n.atualizado_em DESC, n.id DESC`
  ).bind(...args).all();
  return { negocios: await comResponsaveis(db, results.map(comModulos)) };
}

async function criarNegocio(db, b) {
  const L = await listas(db);
  const d = validarNegocio(b, false, L.chaves);
  if (!L.tipos.find((t) => t.chave === d.tipo).ativo) throw new Erro(400, "Esse tipo de negócio está desativado.");
  if (b.etapa == null || b.etapa === "") d.etapa = primeiraPermitida(L, d.tipo);
  exigirEtapaPermitida(L, d.tipo, d.etapa);
  const cid = Number.isInteger(b.cliente_id) ? b.cliente_id : id(String(b.cliente_id ?? ""));
  if (!cid || !(await db.prepare("SELECT 1 AS ok FROM clientes WHERE id = ?1").bind(cid).first())) throw new Erro(400, "Cliente inválido.");
  if ("responsaveis" in b) validarResponsaveis(b.responsaveis);
  const contatos = "contatos" in b ? await conferirContatos(db, cid, b.contatos) : null;
  let deLead = null;
  if (b.lead_id != null && b.lead_id !== "") {
    const lid = Number.isInteger(b.lead_id) ? b.lead_id : id(String(b.lead_id));
    deLead = lid && (await db.prepare("SELECT l.id, l.cliente_id, l.data_contato, o.nome AS origem_nome FROM leads l JOIN origens o ON o.id = l.origem_id WHERE l.id = ?1").bind(lid).first());
    if (!deLead) throw new Erro(400, "Lead inválido.");
    if (deLead.cliente_id !== cid) throw new Erro(400, "Esse lead é de outra empresa.");
    d.lead_id = deLead.id;
    if (!d.origem) d.origem = deLead.origem_nome;
  }
  d.modulos = await modulosDoNegocio(db, d.tipo, b.modulos);
  const t = agora();
  const cols = ["cliente_id", ...Object.keys(d), "criado_em", "atualizado_em"];
  const vals = [cid, ...Object.values(d), t, t];
  const r = await db.prepare(`INSERT INTO negocios (${cols.join(", ")}) VALUES (${cols.map((_, i) => "?" + (i + 1)).join(", ")})`).bind(...vals).run();
  const nid = r.meta.last_row_id;
  const textoLead = deLead ? `A partir do lead de ${deLead.data_contato.split("-").reverse().join("/")} (${deLead.origem_nome})` : null;
  await hist(db, nid, "criado", null, d.etapa, textoLead, t).run();
  if ("responsaveis" in b) {
    try { await definirResponsaveis(db, nid, b.responsaveis); }
    catch (e) { await db.batch([db.prepare("DELETE FROM historico WHERE negocio_id = ?1").bind(nid), db.prepare("DELETE FROM negocios WHERE id = ?1").bind(nid)]); throw e; }
  }
  if (contatos) await db.batch(stmtsContatos(db, nid, contatos));
  if (deLead) await db.prepare("UPDATE leads SET situacao = 'convertido', motivo_descarte = NULL, atualizado_em = ?1 WHERE id = ?2").bind(t, deLead.id).run();
  return { negocio: await negocio(db, nid) };
}

async function verNegocio(db, nid) {
  const n = await negocio(db, nid);
  const cliente = await db.prepare("SELECT id, nome FROM clientes WHERE id = ?1").bind(n.cliente_id).first();
  const historico = (await db.prepare("SELECT * FROM historico WHERE negocio_id = ?1 ORDER BY quando DESC, id DESC").bind(nid).all()).results;
  const oportunidades = (await db.prepare("SELECT * FROM oportunidades WHERE tipo = ?1 AND etapa = ?2 ORDER BY ordem, id").bind(n.tipo, n.etapa).all()).results;
  const lead = n.lead_id ? await db.prepare("SELECT l.id, l.data_contato, o.nome AS origem_nome FROM leads l JOIN origens o ON o.id = l.origem_id WHERE l.id = ?1").bind(n.lead_id).first() : null;
  return { negocio: n, cliente, historico, oportunidades, materiais: await listarMateriais(db, "negocio_id", nid), lead };
}

async function alterarNegocio(db, nid, b) {
  const atual = await negocio(db, nid);
  const L = await listas(db);
  const d = validarNegocio(b, true, L.chaves);
  if (d.tipo && d.tipo !== atual.tipo && !L.tipos.find((t) => t.chave === d.tipo).ativo) throw new Erro(400, "Esse tipo de negócio está desativado.");
  if ((d.tipo && d.tipo !== atual.tipo) || (d.etapa && d.etapa !== atual.etapa)) exigirEtapaPermitida(L, d.tipo || atual.tipo, d.etapa || atual.etapa);
  if (d.etapa && d.etapa !== atual.etapa && (!d.tipo || d.tipo === atual.tipo)) exigirCaminho(L, atual.tipo, atual.etapa, d.etapa);
  if (d.situacao === undefined && "motivo_perda" in d && atual.situacao !== "perdido") delete d.motivo_perda;
  const tipoFinal = d.tipo || atual.tipo;
  if ("modulos" in b) d.modulos = await modulosDoNegocio(db, tipoFinal, b.modulos);
  else if (d.tipo && d.tipo !== atual.tipo) d.modulos = "[]";
  const contatos = "contatos" in b ? await conferirContatos(db, atual.cliente_id, b.contatos) : null;
  const t = agora();
  const stmts = [];
  const up = stmtAtualizar(db, "negocios", nid, d);
  if (up) stmts.push(up);
  if (d.etapa && d.etapa !== atual.etapa) stmts.push(hist(db, nid, "etapa", atual.etapa, d.etapa, null, t));
  if (d.situacao && d.situacao !== atual.situacao) stmts.push(hist(db, nid, "situacao", atual.situacao, d.situacao, d.motivo_perda ?? null, t));
  if ("responsaveis" in b) await definirResponsaveis(db, nid, b.responsaveis);
  if (contatos) stmts.push(...stmtsContatos(db, nid, contatos));
  if (stmts.length) await db.batch(stmts);
  return { negocio: await negocio(db, nid) };
}

async function resumo(db) {
  const L = await listas(db);
  const porTipo = Object.fromEntries(L.tipos.map((x) => [x.chave, { n: 0, valor: 0 }]));
  const porEtapa = Object.fromEntries(L.etapas.map((x) => [x.chave, { n: 0, valor: 0 }]));
  const { results } = await db.prepare(
    "SELECT tipo, etapa, COUNT(*) AS n, COALESCE(SUM(valor_centavos), 0) AS valor FROM negocios WHERE situacao IN ('andamento','pausado') GROUP BY tipo, etapa"
  ).all();
  for (const r of results) {
    porTipo[r.tipo].n += r.n; porTipo[r.tipo].valor += r.valor;
    porEtapa[r.etapa].n += r.n; porEtapa[r.etapa].valor += r.valor;
  }
  return { porTipo, porEtapa };
}

async function oportunidades(db, sp) {
  const where = [], args = [];
  const L = await listas(db);
  const tipo = filtroDe(sp.get("tipo"), L.tipos, "tipo"), etapa = filtroDe(sp.get("etapa"), L.etapas, "etapa");
  if (tipo) { args.push(tipo); where.push("tipo = ?" + args.length); }
  if (etapa) { args.push(etapa); where.push("etapa = ?" + args.length); }
  const { results } = await db.prepare(`SELECT * FROM oportunidades ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY tipo, etapa, ordem, id`).bind(...args).all();
  return { oportunidades: results };
}

// ---------- materiais (links) ----------
async function listarMateriais(db, coluna, id) {
  return (await db.prepare(`SELECT * FROM materiais WHERE ${coluna} = ?1 ORDER BY categoria, nome COLLATE NOCASE, id`).bind(id).all()).results;
}

async function material(db, mid) {
  const m = await db.prepare("SELECT * FROM materiais WHERE id = ?1").bind(mid).first();
  if (!m) throw new Erro(404, "Material não encontrado.");
  return m;
}

async function criarMaterial(db, coluna, dono, b) {
  const d = validarMaterial(b, false);
  const r = await db.prepare(`INSERT INTO materiais (${coluna}, categoria, nome, url, criado_em) VALUES (?1, ?2, ?3, ?4, ?5)`)
    .bind(dono, d.categoria, d.nome, d.url, agora()).run();
  return { material: await material(db, r.meta.last_row_id) };
}

// ---------- ideias e produtos ----------
const ideiaEtapas = async (db) => (await db.prepare("SELECT chave, nome, ordem FROM ideia_etapas ORDER BY ordem").all()).results;

async function ideia(db, iid) {
  const i = await db.prepare(
    `SELECT i.*, p.nome AS autor_nome, p.email AS autor_email, m.nome AS oferta_nome
       FROM ideias i LEFT JOIN pessoas p ON p.id = i.autor_id LEFT JOIN modulos m ON m.id = i.modulo_id WHERE i.id = ?1`
  ).bind(iid).first();
  if (!i) throw new Erro(404, "Ideia não encontrada.");
  const { autor_nome, autor_email, oferta_nome, ...resto } = i;
  return {
    ...resto,
    autor: i.autor_id ? { id: i.autor_id, nome: autor_nome, email: autor_email } : null,
    oferta: i.modulo_id ? { id: i.modulo_id, nome: oferta_nome } : null,
  };
}

// Valida os campos da ideia (parcial no PATCH). tipos/etapas/autor conferidos no banco.
async function dadosIdeia(db, b, parcial) {
  const tem = (k) => !parcial || k in b;
  const out = {};
  if (tem("titulo")) { out.titulo = txt(b.titulo, 160); if (!out.titulo) throw new Erro(400, "Informe o título da ideia."); }
  if (tem("descricao")) out.descricao = txt(b.descricao, 4000) || null;
  if (tem("tipo")) {
    const t = await db.prepare("SELECT chave FROM tipos WHERE chave = ?1").bind(String(b.tipo || "")).first();
    if (!t) throw new Erro(400, "Tipo inválido.");
    out.tipo = t.chave;
  }
  if ("etapa" in b && b.etapa) {
    const e = await db.prepare("SELECT chave FROM ideia_etapas WHERE chave = ?1").bind(String(b.etapa)).first();
    if (!e) throw new Erro(400, "Etapa inválida.");
    out.etapa = e.chave;
  }
  if ("autor_id" in b) {
    if (b.autor_id == null || b.autor_id === "") out.autor_id = null;
    else if (!Number.isInteger(b.autor_id) || !(await db.prepare("SELECT 1 AS ok FROM pessoas WHERE id = ?1").bind(b.autor_id).first())) throw new Erro(400, "Autor inválido.");
    else out.autor_id = b.autor_id;
  }
  return out;
}

const histIdeia = (db, iid, tipo, de, para, texto, autor, quando) =>
  db.prepare("INSERT INTO ideia_historico (ideia_id, quando, tipo, de, para, texto, autor_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)").bind(iid, quando, tipo, de, para, texto, autor);

async function listarIdeias(db, sp) {
  const where = [], args = [];
  const tipo = sp.get("tipo");
  if (tipo) { args.push(tipo); where.push("i.tipo = ?" + args.length); }
  const q = txt(sp.get("q"), 100);
  if (q) { args.push("%" + q.replace(/[\\%_]/g, (m) => "\\" + m) + "%"); where.push(`(i.titulo LIKE ?${args.length} ESCAPE '\\' OR i.descricao LIKE ?${args.length} ESCAPE '\\')`); }
  const { results } = await db.prepare(
    `SELECT i.id, i.titulo, i.descricao, i.tipo, i.etapa, i.autor_id, i.modulo_id, i.criado_em, i.atualizado_em, p.nome AS autor_nome,
            (SELECT COUNT(*) FROM ideia_historico h WHERE h.ideia_id = i.id AND h.tipo = 'nota') AS n_notas
       FROM ideias i LEFT JOIN pessoas p ON p.id = i.autor_id
      ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY i.atualizado_em DESC, i.id DESC`
  ).bind(...args).all();
  return { ideias: results };
}

async function criarIdeia(db, b) {
  const d = await dadosIdeia(db, b, false);
  if (!d.etapa) d.etapa = (await ideiaEtapas(db))[0]?.chave;
  const t = agora();
  const r = await db.prepare("INSERT INTO ideias (titulo, descricao, tipo, etapa, autor_id, criado_em, atualizado_em) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)")
    .bind(d.titulo, d.descricao ?? null, d.tipo, d.etapa, d.autor_id ?? null, t).run();
  const iid = r.meta.last_row_id;
  await histIdeia(db, iid, "criado", null, d.etapa, null, d.autor_id ?? null, t).run();
  return { ideia: await ideia(db, iid) };
}

async function alterarIdeia(db, iid, b) {
  const atual = await ideia(db, iid);
  const d = await dadosIdeia(db, b, true);
  const t = agora();
  const stmts = [];
  const up = stmtAtualizar(db, "ideias", iid, d);
  if (up) stmts.push(up);
  if (d.etapa && d.etapa !== atual.etapa) stmts.push(histIdeia(db, iid, "etapa", atual.etapa, d.etapa, null, null, t));
  if (stmts.length) await db.batch(stmts);
  return { ideia: await ideia(db, iid) };
}

// Inclui a ideia em "O que oferecemos" do tipo dela (ou liga a uma opção que já existe com o mesmo nome).
async function ofertaDaIdeia(db, iid) {
  const i = await ideia(db, iid);
  if (!i.oferta) {
    const [nome] = await registrarModulos(db, i.tipo, [i.titulo.slice(0, 80)]);
    const m = await db.prepare("SELECT id FROM modulos WHERE tipo = ?1 AND nome = ?2").bind(i.tipo, nome).first();
    await db.prepare("UPDATE ideias SET modulo_id = ?1, atualizado_em = ?2 WHERE id = ?3").bind(m.id, agora(), iid).run();
  }
  return { ideia: await ideia(db, iid) };
}

// ---------- configuração ----------
const ORDEM_MODULOS = "ORDER BY CASE WHEN ordem = 0 THEN 1 ELSE 0 END, ordem, nome COLLATE NOCASE";

async function tipo(db, chave) {
  const t = await db.prepare("SELECT chave, nome, ordem, ativo FROM tipos WHERE chave = ?1").bind(chave).first();
  if (!t) throw new Erro(404, "Tipo de negócio não encontrado.");
  return t;
}

async function criarTipo(db, b) {
  const nome = txt(b.nome, 80);
  if (!nome) throw new Erro(400, "Informe o nome do tipo de negócio.");
  const base = slug(nome) || "tipo";
  let chave = base;
  for (let i = 2; await db.prepare("SELECT 1 AS ok FROM tipos WHERE chave = ?1").bind(chave).first(); i++) chave = `${base}-${i}`;
  await db.prepare("INSERT INTO tipos (chave, nome, ordem, ativo) VALUES (?1, ?2, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM tipos), 1)").bind(chave, nome).run();
  return { tipo: await tipo(db, chave) };
}

async function alterarTipo(db, chave, b) {
  await tipo(db, chave);
  const d = {};
  if ("nome" in b) { d.nome = txt(b.nome, 80); if (!d.nome) throw new Erro(400, "Informe o nome do tipo de negócio."); }
  if ("ativo" in b) d.ativo = b.ativo ? 1 : 0;
  const ks = Object.keys(d);
  if (ks.length) await db.prepare(`UPDATE tipos SET ${ks.map((k, i) => `${k} = ?${i + 1}`).join(", ")} WHERE chave = ?${ks.length + 1}`).bind(...ks.map((k) => d[k]), chave).run();
  return { tipo: await tipo(db, chave) };
}

async function reordenar(db, tabela, coluna, nova, atual, extra = "", extraArgs = []) {
  validarOrdem(nova, atual);
  await db.batch(nova.map((v, i) => db.prepare(`UPDATE ${tabela} SET ordem = ?1 WHERE ${coluna} = ?2 ${extra}`).bind(i + 1, v, ...extraArgs)));
}

async function modulo(db, mid) {
  const m = await db.prepare("SELECT id, tipo, nome, fixo, ordem FROM modulos WHERE id = ?1").bind(mid).first();
  if (!m) throw new Erro(404, "Oferta não encontrada.");
  return m;
}

async function nomeModuloLivre(db, tipoChave, nome, mid = 0) {
  if (!nome) throw new Erro(400, "Informe o nome da oferta.");
  const ja = await db.prepare("SELECT id FROM modulos WHERE tipo = ?1 AND nome = ?2 COLLATE NOCASE AND id <> ?3").bind(tipoChave, nome, mid).first();
  if (ja) throw new Erro(409, "Essa oferta já existe nesse tipo.");
}

async function oportunidade(db, oid) {
  const o = await db.prepare("SELECT * FROM oportunidades WHERE id = ?1").bind(oid).first();
  if (!o) throw new Erro(404, "Item do catálogo não encontrado.");
  return o;
}

// ---------- leads ----------
const SITUACOES_LEAD = ["aberto", "convertido", "descartado"];
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const SQL_LEAD = `SELECT l.*, c.nome AS cliente_nome, o.nome AS origem_nome, k.nome AS contato_nome, p.nome AS pessoa_nome
  FROM leads l JOIN clientes c ON c.id = l.cliente_id JOIN origens o ON o.id = l.origem_id
  LEFT JOIN contatos k ON k.id = l.contato_id LEFT JOIN pessoas p ON p.id = l.pessoa_id`;

async function comNegocios(db, leads) {
  if (!leads.length) return leads;
  const ids = leads.map((l) => l.id);
  const { results } = await db.prepare(`SELECT id, titulo, lead_id FROM negocios WHERE lead_id IN (${ids.map((_, i) => "?" + (i + 1)).join(", ")}) ORDER BY id`).bind(...ids).all();
  return leads.map((l) => ({ ...l, negocios: results.filter((n) => n.lead_id === l.id).map(({ id, titulo }) => ({ id, titulo })) }));
}

async function lead(db, lid) {
  const l = await db.prepare(`${SQL_LEAD} WHERE l.id = ?1`).bind(lid).first();
  if (!l) throw new Erro(404, "Lead não encontrado.");
  return (await comNegocios(db, [l]))[0];
}

const inteiro = (v) => (Number.isInteger(v) ? v : id(String(v ?? "")));

// atual = linha do lead (PATCH) ou null (POST). Devolve so as colunas a gravar.
async function dadosLead(db, b, atual) {
  const tem = (k) => !atual || k in b;
  const d = {};
  if (tem("cliente_id")) {
    const cid = inteiro(b.cliente_id);
    if (!cid || !(await db.prepare("SELECT 1 AS ok FROM clientes WHERE id = ?1").bind(cid).first())) throw new Erro(400, "Escolha a empresa.");
    d.cliente_id = cid;
  }
  if (tem("origem_id")) {
    const oid = inteiro(b.origem_id);
    const o = oid && (await db.prepare("SELECT ativo FROM origens WHERE id = ?1").bind(oid).first());
    if (!o || (!o.ativo && oid !== atual?.origem_id)) throw new Erro(400, "Escolha a origem.");
    d.origem_id = oid;
  }
  if (tem("data_contato")) {
    const v = b.data_contato;
    if (!atual && (v == null || v === "")) d.data_contato = agora().slice(0, 10);
    else if (typeof v === "string" && DIA.test(v) && !isNaN(Date.parse(v))) d.data_contato = v;
    else throw new Erro(400, "Data do contato inválida.");
  }
  const cliente = d.cliente_id ?? atual?.cliente_id;
  if ("contato_id" in b) {
    const kid = b.contato_id == null || b.contato_id === "" ? null : inteiro(b.contato_id);
    if (kid !== null && !(await db.prepare("SELECT 1 AS ok FROM contatos WHERE id = ?1 AND cliente_id = ?2").bind(kid, cliente).first()))
      throw new Erro(400, "Esse contato não é dessa empresa.");
    d.contato_id = kid;
  } else if (atual && d.cliente_id && d.cliente_id !== atual.cliente_id) d.contato_id = null;
  if ("pessoa_id" in b) {
    const pid = b.pessoa_id == null || b.pessoa_id === "" ? null : inteiro(b.pessoa_id);
    if (pid !== null && !(await db.prepare("SELECT 1 AS ok FROM pessoas WHERE id = ?1").bind(pid).first())) throw new Erro(400, "Pessoa da equipe inválida.");
    d.pessoa_id = pid;
  }
  if ("observacao" in b) d.observacao = opcional(b.observacao, 4000);
  if ("motivo_descarte" in b) d.motivo_descarte = opcional(b.motivo_descarte, 500);
  if ("situacao" in b) {
    if (!SITUACOES_LEAD.includes(b.situacao)) throw new Erro(400, "Situação do lead inválida.");
    d.situacao = b.situacao;
    if (b.situacao !== "descartado") d.motivo_descarte = null;
  }
  return d;
}

async function listarLeads(db, sp) {
  const conds = [], args = [];
  const origemId = sp.get("origem");
  if (origemId) { conds.push(`l.origem_id = ?${args.length + 1}`); args.push(id(origemId) ?? 0); }
  const q = txt(sp.get("q"), 100);
  if (q) { conds.push(`c.nome LIKE ?${args.length + 1}`); args.push(`%${q}%`); }
  const filtro = conds.length ? " WHERE " + conds.join(" AND ") : "";
  const { results: grupos } = await db.prepare(`SELECT l.situacao, COUNT(*) AS n FROM leads l JOIN clientes c ON c.id = l.cliente_id${filtro} GROUP BY l.situacao`).bind(...args).all();
  const contagem = Object.fromEntries(SITUACOES_LEAD.map((s) => [s, grupos.find((g) => g.situacao === s)?.n ?? 0]));
  const sit = sp.get("situacao");
  if (sit) {
    if (!SITUACOES_LEAD.includes(sit)) throw new Erro(400, "Situação do lead inválida.");
    conds.push(`l.situacao = ?${args.length + 1}`); args.push(sit);
  }
  const where = conds.length ? " WHERE " + conds.join(" AND ") : "";
  const { results } = await db.prepare(`${SQL_LEAD}${where} ORDER BY l.data_contato DESC, l.id DESC`).bind(...args).all();
  return { leads: await comNegocios(db, results), contagem };
}

async function criarLead(db, b) {
  const d = await dadosLead(db, b, null);
  const t = agora();
  const cols = [...Object.keys(d), "criado_em", "atualizado_em"];
  const r = await db.prepare(`INSERT INTO leads (${cols.join(", ")}) VALUES (${cols.map((_, i) => "?" + (i + 1)).join(", ")})`).bind(...Object.values(d), t, t).run();
  return { lead: await lead(db, r.meta.last_row_id) };
}

async function alterarLead(db, lid, b) {
  const atual = await lead(db, lid);
  await atualizar(db, "leads", lid, await dadosLead(db, b, atual));
  return { lead: await lead(db, lid) };
}

// ---------- origens dos leads ----------
const ORDEM_ORIGENS = "SELECT id, nome, ordem, ativo FROM origens ORDER BY ordem, id";
const origens = async (db) => (await db.prepare(ORDEM_ORIGENS).all()).results;

async function origem(db, oid) {
  const o = await db.prepare("SELECT id, nome, ordem, ativo FROM origens WHERE id = ?1").bind(oid).first();
  if (!o) throw new Erro(404, "Origem não encontrada.");
  return o;
}

async function salvarOrigem(db, oid, b) {
  const d = {};
  if (oid === null || "nome" in b) {
    d.nome = txt(b.nome, 60);
    if (!d.nome) throw new Erro(400, "Informe o nome da origem.");
    if (await db.prepare("SELECT 1 AS ok FROM origens WHERE nome = ?1 COLLATE NOCASE AND id <> ?2").bind(d.nome, oid ?? 0).first())
      throw new Erro(409, "Já existe uma origem com esse nome.");
  }
  if ("ativo" in b) {
    if (b.ativo !== 0 && b.ativo !== 1) throw new Erro(400, "Valor inválido para ativo.");
    d.ativo = b.ativo;
  }
  if (oid === null) {
    const r = await db.prepare("INSERT INTO origens (nome, ordem, ativo) VALUES (?1, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM origens), ?2)").bind(d.nome, d.ativo ?? 1).run();
    return { origem: await origem(db, r.meta.last_row_id) };
  }
  await origem(db, oid);
  await atualizar(db, "origens", oid, d, false);
  return { origem: await origem(db, oid) };
}

async function config(db) {
  const L = await listas(db);
  const modulos = (await db.prepare(`SELECT id, tipo, nome, fixo, ordem FROM modulos ${ORDEM_MODULOS}`).all()).results;
  const ops = (await db.prepare("SELECT * FROM oportunidades ORDER BY tipo, etapa, ordem, id").all()).results;
  const pessoas = (await db.prepare("SELECT id, nome, email FROM pessoas ORDER BY nome COLLATE NOCASE, id").all()).results;
  return { tipos: L.tipos, etapas: L.etapas, fluxo: L.fluxo, ideiaEtapas: await ideiaEtapas(db), modulos, oportunidades: ops, pessoas, origens: await origens(db) };
}

// ---------- roteador ----------
// Cada rota: [metodo, padrao, handler(db, params, request, url)]. Padrao com :id casa um numero.
const ROTAS = [
  ["GET", "meta", async (db) => { const L = await listas(db); return { tipos: L.tipos, etapas: L.etapas, fluxo: L.fluxo, ideiaEtapas: await ideiaEtapas(db), situacoes: SITUACOES, categorias: CATEGORIAS, origens: await origens(db) }; }],
  ["GET", "config", (db) => config(db)],
  ["GET", "ideias", (db, p, req, url) => listarIdeias(db, url.searchParams)],
  ["POST", "ideias", async (db, p, req) => [201, await criarIdeia(db, await lerCorpo(req))]],
  ["GET", "ideias/:id", async (db, p) => {
    const i = await ideia(db, p.id);
    const historico = (await db.prepare(
      "SELECT h.*, p.nome AS autor_nome FROM ideia_historico h LEFT JOIN pessoas p ON p.id = h.autor_id WHERE h.ideia_id = ?1 ORDER BY h.quando DESC, h.id DESC"
    ).bind(p.id).all()).results;
    return { ideia: i, historico };
  }],
  ["PATCH", "ideias/:id", async (db, p, req) => alterarIdeia(db, p.id, await lerCorpo(req))],
  ["DELETE", "ideias/:id", async (db, p) => {
    await ideia(db, p.id);
    await db.batch([db.prepare("DELETE FROM ideia_historico WHERE ideia_id = ?1").bind(p.id), db.prepare("DELETE FROM ideias WHERE id = ?1").bind(p.id)]);
    return [204, null];
  }],
  ["POST", "ideias/:id/notas", async (db, p, req) => {
    await ideia(db, p.id);
    const b = await lerCorpo(req);
    const texto = txt(b.texto, 4000);
    if (!texto) throw new Erro(400, "Escreva o comentário.");
    const autor = Number.isInteger(b.autor_id) && (await db.prepare("SELECT 1 AS ok FROM pessoas WHERE id = ?1").bind(b.autor_id).first()) ? b.autor_id : null;
    const t = agora();
    const r = await histIdeia(db, p.id, "nota", null, null, texto, autor, t).run();
    await db.prepare("UPDATE ideias SET atualizado_em = ?1 WHERE id = ?2").bind(t, p.id).run();
    return [201, { item: await db.prepare("SELECT * FROM ideia_historico WHERE id = ?1").bind(r.meta.last_row_id).first() }];
  }],
  ["POST", "ideias/:id/oferta", (db, p) => ofertaDaIdeia(db, p.id)],
  ["POST", "ideia-etapas", async (db, p, req) => {
    const nome = txt((await lerCorpo(req)).nome, 60);
    if (!nome) throw new Erro(400, "Informe o nome da etapa.");
    const base = slug(nome) || "etapa";
    let chave = base;
    for (let i = 2; await db.prepare("SELECT 1 AS ok FROM ideia_etapas WHERE chave = ?1").bind(chave).first(); i++) chave = `${base}-${i}`;
    await db.prepare("INSERT INTO ideia_etapas (chave, nome, ordem) VALUES (?1, ?2, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM ideia_etapas))").bind(chave, nome).run();
    return [201, { etapa: await db.prepare("SELECT chave, nome, ordem FROM ideia_etapas WHERE chave = ?1").bind(chave).first() }];
  }],
  ["POST", "ideia-etapas/ordem", async (db, p, req) => {
    await reordenar(db, "ideia_etapas", "chave", (await lerCorpo(req)).chaves, (await ideiaEtapas(db)).map((e) => e.chave));
    return { ok: true };
  }],
  ["PATCH", "ideia-etapas/:chave", async (db, p, req) => {
    if (!(await db.prepare("SELECT 1 AS ok FROM ideia_etapas WHERE chave = ?1").bind(p.chave).first())) throw new Erro(404, "Etapa não encontrada.");
    const nome = txt((await lerCorpo(req)).nome, 60);
    if (!nome) throw new Erro(400, "Informe o nome da etapa.");
    await db.prepare("UPDATE ideia_etapas SET nome = ?1 WHERE chave = ?2").bind(nome, p.chave).run();
    return { etapa: await db.prepare("SELECT chave, nome, ordem FROM ideia_etapas WHERE chave = ?1").bind(p.chave).first() };
  }],
  ["DELETE", "ideia-etapas/:chave", async (db, p) => {
    if (!(await db.prepare("SELECT 1 AS ok FROM ideia_etapas WHERE chave = ?1").bind(p.chave).first())) throw new Erro(404, "Etapa não encontrada.");
    const n = await db.prepare("SELECT COUNT(*) AS n FROM ideias WHERE etapa = ?1").bind(p.chave).first();
    if (n.n) throw new Erro(409, `Há ${n.n} ${n.n === 1 ? "ideia" : "ideias"} nessa etapa. Mova antes de apagar.`);
    if ((await db.prepare("SELECT COUNT(*) AS n FROM ideia_etapas").first()).n <= 1) throw new Erro(400, "O quadro de ideias precisa de ao menos uma etapa.");
    await db.prepare("DELETE FROM ideia_etapas WHERE chave = ?1").bind(p.chave).run();
    return [204, null];
  }],
  ["GET", "leads", (db, p, req, url) => listarLeads(db, url.searchParams)],
  ["POST", "leads", async (db, p, req) => [201, await criarLead(db, await lerCorpo(req))]],
  ["GET", "leads/:id", async (db, p) => ({ lead: await lead(db, p.id) })],
  ["PATCH", "leads/:id", async (db, p, req) => alterarLead(db, p.id, await lerCorpo(req))],
  ["DELETE", "leads/:id", async (db, p) => {
    const l = await lead(db, p.id);
    if (l.negocios.length) throw new Erro(409, "Esse lead já virou negócio. Descarte em vez de apagar.");
    await db.prepare("DELETE FROM leads WHERE id = ?1").bind(p.id).run();
    return [204, null];
  }],
  ["POST", "origens", async (db, p, req) => [201, await salvarOrigem(db, null, await lerCorpo(req))]],
  ["POST", "origens/ordem", async (db, p, req) => {
    await reordenar(db, "origens", "id", (await lerCorpo(req)).ids, (await origens(db)).map((o) => o.id));
    return { ok: true };
  }],
  ["PATCH", "origens/:id", async (db, p, req) => salvarOrigem(db, p.id, await lerCorpo(req))],
  ["DELETE", "origens/:id", async (db, p) => {
    await origem(db, p.id);
    if ((await db.prepare("SELECT COUNT(*) AS n FROM leads WHERE origem_id = ?1").bind(p.id).first()).n)
      throw new Erro(409, "Há leads com essa origem. Desative em vez de apagar.");
    await db.prepare("DELETE FROM origens WHERE id = ?1").bind(p.id).run();
    return [204, null];
  }],
  ["POST", "tipos", async (db, p, req) => [201, await criarTipo(db, await lerCorpo(req))]],
  ["POST", "tipos/ordem", async (db, p, req) => { const L = await listas(db); await reordenar(db, "tipos", "chave", (await lerCorpo(req)).chaves, L.chaves.tipos); return { ok: true }; }],
  ["PATCH", "tipos/:chave", async (db, p, req) => alterarTipo(db, p.chave, await lerCorpo(req))],
  ["DELETE", "tipos/:chave", async (db, p) => {
    await tipo(db, p.chave);
    const n = await db.prepare("SELECT (SELECT COUNT(*) FROM negocios WHERE tipo = ?1) + (SELECT COUNT(*) FROM ideias WHERE tipo = ?1) AS n").bind(p.chave).first();
    if (n.n) throw new Erro(409, "Há negócios ou ideias com esse tipo. Desative em vez de apagar.");
    await db.batch([
      db.prepare("DELETE FROM oportunidades WHERE tipo = ?1").bind(p.chave),
      db.prepare("DELETE FROM modulos WHERE tipo = ?1").bind(p.chave),
      db.prepare("DELETE FROM fluxo WHERE tipo = ?1").bind(p.chave),
      db.prepare("DELETE FROM tipos WHERE chave = ?1").bind(p.chave),
    ]);
    return [204, null];
  }],
  ["POST", "etapas", async (db, p, req) => {
    const nome = txt((await lerCorpo(req)).nome, 60);
    if (!nome) throw new Erro(400, "Informe o nome da etapa.");
    const base = slug(nome) || "etapa";
    let chave = base;
    for (let i = 2; await db.prepare("SELECT 1 AS ok FROM etapas WHERE chave = ?1").bind(chave).first(); i++) chave = `${base}-${i}`;
    await db.prepare("INSERT INTO etapas (chave, nome, ordem) VALUES (?1, ?2, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM etapas))").bind(chave, nome).run();
    return [201, { etapa: await db.prepare("SELECT chave, nome, ordem FROM etapas WHERE chave = ?1").bind(chave).first() }];
  }],
  ["DELETE", "etapas/:chave", async (db, p) => {
    const e = await db.prepare("SELECT chave FROM etapas WHERE chave = ?1").bind(p.chave).first();
    if (!e) throw new Erro(404, "Etapa não encontrada.");
    const n = await db.prepare("SELECT COUNT(*) AS n FROM negocios WHERE etapa = ?1").bind(p.chave).first();
    if (n.n) throw new Erro(409, `Há ${n.n} ${n.n === 1 ? "negócio" : "negócios"} nessa etapa. Mova antes de apagar.`);
    const total = await db.prepare("SELECT COUNT(*) AS n FROM etapas").first();
    if (total.n <= 1) throw new Erro(400, "O quadro precisa de ao menos uma etapa.");
    await db.batch([
      db.prepare("DELETE FROM oportunidades WHERE etapa = ?1").bind(p.chave),
      db.prepare("DELETE FROM fluxo WHERE etapa = ?1").bind(p.chave),
      db.prepare("DELETE FROM etapas WHERE chave = ?1").bind(p.chave),
    ]);
    return [204, null];
  }],
  ["PUT", "fluxo", async (db, p, req) => {
    const b = await lerCorpo(req);
    const L = await listas(db);
    if (!L.chaves.tipos.includes(b.tipo) || !L.chaves.etapas.includes(b.etapa) || !REGRAS.includes(b.regra)) throw new Erro(400, "Tipo, etapa ou regra inválidos.");
    if (b.regra === "bloqueada") {
      const n = await db.prepare("SELECT COUNT(*) AS n FROM negocios WHERE tipo = ?1 AND etapa = ?2").bind(b.tipo, b.etapa).first();
      if (n.n) throw new Erro(409, `Há ${n.n} ${n.n === 1 ? "negócio" : "negócios"} desse tipo nessa etapa. Mova antes de bloquear.`);
      const livres = L.chaves.etapas.filter((e) => e !== b.etapa && L.fluxo[b.tipo][e] !== "bloqueada");
      if (!livres.length) throw new Erro(400, "O tipo precisa de ao menos uma etapa que não esteja bloqueada.");
    }
    await db.prepare("INSERT INTO fluxo (tipo, etapa, regra) VALUES (?1, ?2, ?3) ON CONFLICT(tipo, etapa) DO UPDATE SET regra = ?3").bind(b.tipo, b.etapa, b.regra).run();
    return { tipo: b.tipo, etapa: b.etapa, regra: b.regra };
  }],
  ["POST", "etapas/ordem", async (db, p, req) => { const L = await listas(db); await reordenar(db, "etapas", "chave", (await lerCorpo(req)).chaves, L.chaves.etapas); return { ok: true }; }],
  ["PATCH", "etapas/:chave", async (db, p, req) => {
    const e = await db.prepare("SELECT chave FROM etapas WHERE chave = ?1").bind(p.chave).first();
    if (!e) throw new Erro(404, "Etapa não encontrada.");
    const nome = txt((await lerCorpo(req)).nome, 60);
    if (!nome) throw new Erro(400, "Informe o nome da etapa.");
    await db.prepare("UPDATE etapas SET nome = ?1 WHERE chave = ?2").bind(nome, p.chave).run();
    return { etapa: await db.prepare("SELECT chave, nome, ordem FROM etapas WHERE chave = ?1").bind(p.chave).first() };
  }],
  ["POST", "modulos", async (db, p, req) => {
    const b = await lerCorpo(req);
    const L = await listas(db);
    if (!L.chaves.tipos.includes(b.tipo)) throw new Erro(400, "Tipo de negócio inválido.");
    const nome = txt(b.nome, 80);
    await nomeModuloLivre(db, b.tipo, nome);
    const r = await db.prepare("INSERT INTO modulos (tipo, nome, fixo, ordem, criado_em) VALUES (?1, ?2, 1, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM modulos WHERE tipo = ?1), ?3)").bind(b.tipo, nome, agora()).run();
    return [201, { modulo: await modulo(db, r.meta.last_row_id) }];
  }],
  ["POST", "modulos/ordem", async (db, p, req) => {
    const b = await lerCorpo(req);
    const atuais = (await db.prepare("SELECT id FROM modulos WHERE tipo = ?1").bind(String(b.tipo || "")).all()).results.map((m) => m.id);
    await reordenar(db, "modulos", "id", b.ids, atuais);
    return { ok: true };
  }],
  ["PATCH", "modulos/:id", async (db, p, req) => {
    const m = await modulo(db, p.id);
    const nome = txt((await lerCorpo(req)).nome, 80);
    await nomeModuloLivre(db, m.tipo, nome, m.id);
    await db.prepare("UPDATE modulos SET nome = ?1 WHERE id = ?2").bind(nome, m.id).run();
    return { modulo: await modulo(db, m.id) };
  }],
  ["DELETE", "modulos/:id", async (db, p) => { await modulo(db, p.id); await db.prepare("DELETE FROM modulos WHERE id = ?1").bind(p.id).run(); return [204, null]; }],
  ["POST", "oportunidades", async (db, p, req) => {
    const b = await lerCorpo(req);
    const L = await listas(db);
    if (!L.chaves.tipos.includes(b.tipo) || !L.chaves.etapas.includes(b.etapa)) throw new Erro(400, "Tipo ou etapa inválidos.");
    const texto = txt(b.texto, 200);
    if (!texto) throw new Erro(400, "Escreva o item do catálogo.");
    const r = await db.prepare("INSERT INTO oportunidades (tipo, etapa, texto, ordem) VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM oportunidades WHERE tipo = ?1 AND etapa = ?2))").bind(b.tipo, b.etapa, texto).run();
    return [201, { oportunidade: await oportunidade(db, r.meta.last_row_id) }];
  }],
  ["PATCH", "oportunidades/:id", async (db, p, req) => {
    await oportunidade(db, p.id);
    const texto = txt((await lerCorpo(req)).texto, 200);
    if (!texto) throw new Erro(400, "Escreva o item do catálogo.");
    await db.prepare("UPDATE oportunidades SET texto = ?1 WHERE id = ?2").bind(texto, p.id).run();
    return { oportunidade: await oportunidade(db, p.id) };
  }],
  ["DELETE", "oportunidades/:id", async (db, p) => { await oportunidade(db, p.id); await db.prepare("DELETE FROM oportunidades WHERE id = ?1").bind(p.id).run(); return [204, null]; }],
  ["DELETE", "pessoas/:id", async (db, p) => {
    await pessoa(db, p.id);
    const n = await db.prepare("SELECT COUNT(*) AS n FROM negocio_responsaveis WHERE pessoa_id = ?1").bind(p.id).first();
    if (n.n) throw new Erro(409, "Essa pessoa é responsável por negócios. Tire-a dos negócios antes.");
    await db.prepare("DELETE FROM pessoas WHERE id = ?1").bind(p.id).run();
    return [204, null];
  }],
  ["GET", "pessoas", async (db) => ({ pessoas: (await db.prepare("SELECT id, nome, email FROM pessoas ORDER BY nome COLLATE NOCASE, id").all()).results })],
  ["POST", "pessoas", async (db, p, req) => [201, await salvarPessoa(db, null, await lerCorpo(req))]],
  ["PATCH", "pessoas/:id", async (db, p, req) => salvarPessoa(db, p.id, await lerCorpo(req))],
  ["GET", "modulos", async (db, p, req, url) => {
    const tipo = url.searchParams.get("tipo") || "treinamento";
    const { results } = await db.prepare(`SELECT id, nome, fixo FROM modulos WHERE tipo = ?1 ${ORDEM_MODULOS}`).bind(tipo).all();
    return { modulos: results };
  }],
  ["POST", "negocios/:id/materiais", async (db, p, req) => { await negocio(db, p.id); return [201, await criarMaterial(db, "negocio_id", p.id, await lerCorpo(req))]; }],
  ["POST", "clientes/:id/materiais", async (db, p, req) => { await cliente(db, p.id); return [201, await criarMaterial(db, "cliente_id", p.id, await lerCorpo(req))]; }],
  ["PATCH", "materiais/:id", async (db, p, req) => {
    await material(db, p.id);
    await atualizar(db, "materiais", p.id, validarMaterial(await lerCorpo(req), true), false);
    return { material: await material(db, p.id) };
  }],
  ["DELETE", "materiais/:id", async (db, p) => {
    await material(db, p.id);
    await db.prepare("DELETE FROM materiais WHERE id = ?1").bind(p.id).run();
    return [204, null];
  }],
  ["GET", "clientes", (db) => listarClientes(db)],
  ["POST", "clientes", async (db, p, req) => [201, await criarCliente(db, await lerCorpo(req))]],
  ["GET", "clientes/:id", (db, p) => verCliente(db, p.id)],
  ["PATCH", "clientes/:id", async (db, p, req) => {
    await cliente(db, p.id);
    await atualizar(db, "clientes", p.id, dadosCliente(await lerCorpo(req), true));
    return { cliente: await cliente(db, p.id) };
  }],
  ["DELETE", "clientes/:id", async (db, p) => { await excluirCliente(db, p.id); return [204, null]; }],
  ["POST", "clientes/:id/contatos", async (db, p, req) => [201, await criarContato(db, p.id, await lerCorpo(req))]],
  ["PATCH", "contatos/:id", async (db, p, req) => {
    await contato(db, p.id);
    await atualizar(db, "contatos", p.id, dadosContato(await lerCorpo(req), true), false);
    return { contato: await contato(db, p.id) };
  }],
  ["DELETE", "contatos/:id", async (db, p) => {
    await contato(db, p.id);
    await db.batch([
      db.prepare("DELETE FROM negocio_contatos WHERE contato_id = ?1").bind(p.id),
      db.prepare("DELETE FROM contatos WHERE id = ?1").bind(p.id),
    ]);
    return [204, null];
  }],
  ["GET", "resumo", (db) => resumo(db)],
  ["GET", "oportunidades", (db, p, req, url) => oportunidades(db, url.searchParams)],
  ["GET", "negocios", (db, p, req, url) => listarNegocios(db, url.searchParams)],
  ["POST", "negocios", async (db, p, req) => [201, await criarNegocio(db, await lerCorpo(req))]],
  ["GET", "negocios/:id", (db, p) => verNegocio(db, p.id)],
  ["PATCH", "negocios/:id", async (db, p, req) => alterarNegocio(db, p.id, await lerCorpo(req))],
  ["DELETE", "negocios/:id", async (db, p) => {
    const n = await negocio(db, p.id);
    await db.batch([
      db.prepare("DELETE FROM historico WHERE negocio_id = ?1").bind(p.id),
      db.prepare("DELETE FROM materiais WHERE negocio_id = ?1").bind(p.id),
      db.prepare("DELETE FROM negocio_responsaveis WHERE negocio_id = ?1").bind(p.id),
      db.prepare("DELETE FROM negocio_contatos WHERE negocio_id = ?1").bind(p.id),
      db.prepare("DELETE FROM negocios WHERE id = ?1").bind(p.id),
      // Lead convertido que fica sem nenhum negócio volta a ficar em aberto.
      db.prepare("UPDATE leads SET situacao = 'aberto', atualizado_em = ?2 WHERE id = ?1 AND situacao = 'convertido' AND NOT EXISTS (SELECT 1 FROM negocios WHERE lead_id = ?1)").bind(n.lead_id ?? 0, agora()),
    ]);
    return [204, null];
  }],
  ["POST", "negocios/:id/notas", async (db, p, req) => {
    await negocio(db, p.id);
    const texto = txt((await lerCorpo(req)).texto, 4000);
    if (!texto) throw new Erro(400, "Escreva a anotação.");
    const r = await hist(db, p.id, "nota", null, null, texto, agora()).run();
    return [201, { item: await db.prepare("SELECT * FROM historico WHERE id = ?1").bind(r.meta.last_row_id).first() }];
  }],
];

function casar(padrao, partes) {
  const ps = padrao.split("/");
  if (ps.length !== partes.length) return null;
  const params = {};
  for (let i = 0; i < ps.length; i++) {
    if (ps[i] === ":id") { const n = id(partes[i]); if (n === null) return null; params.id = n; }
    else if (ps[i] === ":chave") { if (!/^[a-z0-9-]{1,60}$/.test(partes[i])) return null; params.chave = partes[i]; }
    else if (ps[i] !== partes[i]) return null;
  }
  return params;
}


export async function onRequest({ request, env }) {
  try {
    const url = new URL(request.url);
    const caminho = url.pathname.replace(/^\/pipeline\/api\/?/, "").replace(/\/+$/, "");
    const partes = caminho.split("/");
    let algumCaminho = false;
    for (const [metodo, padrao, h] of ROTAS) {
      const params = casar(padrao, partes);
      if (!params) continue;
      algumCaminho = true;
      if (metodo !== request.method) continue;
      const out = await h(env.PIPELINE, params, request, url);
      return Array.isArray(out) ? json(out[1], out[0]) : json(out);
    }
    throw new Erro(algumCaminho ? 405 : 404, algumCaminho ? "Método não permitido." : "Rota não encontrada.");
  } catch (e) {
    if (e instanceof Erro) return json({ erro: e.message }, e.status);
    console.error(e);
    return json({ erro: "Erro interno" }, 500);
  }
}
