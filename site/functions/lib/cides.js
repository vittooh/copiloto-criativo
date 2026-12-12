// Utilitarios do treinamento IA no CIDES (fredparreira.me/IAnoCIDES). Nao exporta onRequest*, entao nao vira rota.
// Dados no D1 (binding DB, banco "cides-ia"; esquema em db/cides-schema.sql):
//   inscricoes -> uma linha por inscricao (respostas completas em JSON)
//   cfg        -> chave "cfg" com {config, cidades, perguntas} (o que o painel edita)
// Tabela rl = contador de tentativas por IP (limitador). O KV (binding QR) nao e mais usado aqui.
// Acesso ao painel: segredo CIDES_USERS (JSON usuario->senha; wrangler pages secret). Nada disso vai para o navegador.

const CIDADES = ["Araporã", "Cachoeira Dourada", "Campina Verde", "Canápolis", "Capinópolis", "Cascalho Rico", "Centralina", "Douradoquara", "Estrela do Sul", "Fronteira", "Frutal", "Gurinhatã", "Indianópolis", "Ipiaçu", "Ituiutaba", "Limeira do Oeste", "Monte Alegre de Minas", "Prata", "Romaria", "Santa Vitória", "Tupaciguara"];

export const CFG_PADRAO = {
  config: { data: "2026-11-04", inicio: "13:30", fim: "17:30", local: "Sede do CIDES · Uberlândia", endereco: "Av. Cesário Alvim, 4610, Custódio Pereira", abertas: true, limite: "", vagasPadrao: 3 },
  cidades: CIDADES.map((nome) => ({ nome, vagas: nome === "Ituiutaba" || nome === "Tupaciguara" ? 5 : 3, ativa: true })),
  perguntas: [
    { id: "nome", ordem: 1, rotulo: "Nome completo", tipo: "texto", obrigatoria: true, ativa: true, opcoes: "", ajuda: "" },
    { id: "whatsapp", ordem: 2, rotulo: "WhatsApp", tipo: "telefone", obrigatoria: true, ativa: true, opcoes: "", ajuda: "" },
    { id: "email", ordem: 3, rotulo: "E-mail", tipo: "email", obrigatoria: true, ativa: true, opcoes: "", ajuda: "" },
    { id: "cidade", ordem: 4, rotulo: "Prefeitura / Município", tipo: "cidade", obrigatoria: true, ativa: true, opcoes: "", ajuda: "" },
    { id: "cargo", ordem: 5, rotulo: "Cargo", tipo: "texto", obrigatoria: true, ativa: true, opcoes: "", ajuda: "" },
    { id: "nivel", ordem: 6, rotulo: "Qual o seu nível de conhecimento em IA?", tipo: "escolha", obrigatoria: true, ativa: true, opcoes: "Nunca utilizei|Já testei algumas vezes|Utilizo eventualmente no trabalho|Utilizo com frequência no trabalho", ajuda: "" },
    { id: "dificuldade", ordem: 7, rotulo: "Qual sua maior dificuldade em usar IA hoje?", tipo: "multipla_outra", obrigatoria: true, ativa: true, opcoes: "Não sei por onde começar|Não sei formular as solicitações|Não confio nas respostas|Receio quanto a dados e LGPD|Falta de tempo para aprender", ajuda: "Marque quantas opções quiser." },
    { id: "problema", ordem: 8, rotulo: "Qual problema do seu trabalho você gostaria de resolver com IA?", tipo: "texto_longo", obrigatoria: true, ativa: true, opcoes: "", ajuda: "Exemplos: responder demandas de cidadãos, redigir ofícios, resumir legislação." },
  ],
};

export const TIPOS = ["texto", "texto_longo", "email", "telefone", "cidade", "escolha", "escolha_outra", "multipla", "multipla_outra"];
export const FIXAS = ["nome", "email", "whatsapp", "cidade"]; // o controle de vagas e a duplicidade dependem delas

export const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", ...extra },
  });

export const digits = (s) => String(s || "").replace(/\D/g, "");
const txt = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);

// ---------- configuracao ----------
export function limpaCfg(c) {
  const base = CFG_PADRAO;
  const cf = { ...base.config, ...(c && c.config) };
  const config = {
    data: /^\d{4}-\d{2}-\d{2}$/.test(cf.data) ? cf.data : base.config.data,
    inicio: /^\d{1,2}:\d{2}$/.test(cf.inicio) ? cf.inicio : base.config.inicio,
    fim: /^\d{1,2}:\d{2}$/.test(cf.fim) ? cf.fim : base.config.fim,
    local: txt(cf.local, 120),
    endereco: txt(cf.endereco, 160),
    abertas: cf.abertas !== false,
    limite: /^\d{4}-\d{2}-\d{2}$/.test(cf.limite) ? cf.limite : "",
    vagasPadrao: Math.min(99, Math.max(0, parseInt(cf.vagasPadrao, 10) || 3)),
  };
  const vistos = new Set();
  const cidades = (Array.isArray(c && c.cidades) ? c.cidades : base.cidades)
    .map((x) => ({ nome: txt(x.nome, 60), vagas: Math.min(99, Math.max(0, parseInt(x.vagas, 10) || 0)), ativa: x.ativa !== false }))
    .filter((x) => x.nome && !vistos.has(x.nome.toLowerCase()) && vistos.add(x.nome.toLowerCase()));
  const ids = new Set();
  let perguntas = (Array.isArray(c && c.perguntas) ? c.perguntas : base.perguntas)
    .map((p, i) => ({
      id: txt(p.id, 40).replace(/[^a-zA-Z0-9_]/g, "") || "pergunta_" + (i + 1),
      ordem: Math.min(999, Math.max(1, parseInt(p.ordem, 10) || i + 1)),
      rotulo: txt(p.rotulo, 200) || "Pergunta",
      tipo: TIPOS.includes(p.tipo) ? p.tipo : "texto",
      obrigatoria: !!p.obrigatoria,
      ativa: p.ativa !== false,
      opcoes: txt(p.opcoes, 600),
      ajuda: txt(p.ajuda, 240),
    }))
    .filter((p) => !ids.has(p.id) && ids.add(p.id));
  // as quatro fixas nunca somem nem mudam de tipo; ficam ativas e obrigatorias
  for (const id of FIXAS) {
    const orig = base.perguntas.find((p) => p.id === id);
    const i = perguntas.findIndex((p) => p.id === id);
    if (i < 0) perguntas.push({ ...orig });
    else perguntas[i] = { ...perguntas[i], tipo: orig.tipo, ativa: true, obrigatoria: true };
  }
  return { config, cidades, perguntas: perguntas.sort((a, b) => a.ordem - b.ordem) };
}

export async function lerCfg(env) {
  let salvo = null;
  try {
    const r = await env.DB.prepare("SELECT valor FROM cfg WHERE chave = 'cfg'").first();
    if (r) salvo = JSON.parse(r.valor);
  } catch (e) { /* banco fora ou vazio: cai no padrao */ }
  return limpaCfg(salvo || CFG_PADRAO);
}
export async function salvaCfg(env, cfg) {
  await env.DB.prepare("INSERT INTO cfg (chave, valor) VALUES ('cfg', ?1) ON CONFLICT(chave) DO UPDATE SET valor = ?1").bind(JSON.stringify(cfg)).run();
}

export const estaAberta = (config) => {
  if (!config.abertas) return false;
  if (config.limite) {
    // ate o fim do dia, horario de Brasilia (UTC-3)
    const fim = Date.parse(config.limite + "T23:59:59-03:00");
    if (!isNaN(fim) && Date.now() > fim) return false;
  }
  return true;
};

// ---------- inscricoes ----------
export async function listaInscricoes(env) {
  const { results } = await env.DB.prepare("SELECT id, data, status, respostas FROM inscricoes ORDER BY data, id").all();
  return results.map((r) => ({ id: r.id, data: r.data, status: r.status, respostas: JSON.parse(r.respostas) }));
}

// Vagas ocupadas por municipio (so confirmadas), direto do banco.
export async function ocupacaoBanco(env) {
  const { results } = await env.DB.prepare("SELECT cidade, COUNT(*) AS n FROM inscricoes WHERE status = 'confirmada' GROUP BY cidade").all();
  const o = {};
  for (const r of results) o[r.cidade] = r.n;
  return o;
}

// Grava a inscricao num UNICO comando SQL: checa duplicidade, conta as vagas e decide confirmada/espera
// na mesma operacao. O SQLite do D1 executa um comando por vez, entao dois envios simultaneos nao estouram a vaga.
// Retorna {duplicada:true} ou {status}.
export async function criaInscricao(env, { id, data, cidade, vagas, email, tel, respostas }) {
  const r = await env.DB.prepare(
    `INSERT INTO inscricoes (id, data, status, cidade, email, tel, respostas)
     SELECT ?1, ?2,
            CASE WHEN (SELECT COUNT(*) FROM inscricoes WHERE cidade = ?3 AND status = 'confirmada') < ?4 THEN 'confirmada' ELSE 'espera' END,
            ?3, ?5, ?6, ?7
     WHERE NOT EXISTS (SELECT 1 FROM inscricoes WHERE status <> 'cancelada' AND ((?5 <> '' AND email = ?5) OR (?6 <> '' AND tel = ?6)))
     RETURNING status`
  ).bind(id, data, cidade, vagas, email, tel, JSON.stringify(respostas)).first();
  return r ? { status: r.status } : { duplicada: true };
}

// ---------- copia na planilha Google ----------
// Segredos: SHEETS_URL (endereco do app da web do Apps Script) e SHEETS_TOKEN (combinado com o script).
// O D1 e a fonte oficial; a planilha e a copia. Falha na planilha nunca derruba a inscricao:
// a linha fica com espelhado = 0 e o painel mostra o botao "Reenviar".
export const planilhaConfigurada = (env) => !!(env.SHEETS_URL && env.SHEETS_TOKEN);

async function enviaPlanilha(env, itens) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(env.SHEETS_URL, {
      method: "POST", redirect: "follow", signal: ctrl.signal,
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ token: env.SHEETS_TOKEN, acao: "lote", itens }),
    });
    const j = await r.json();
    return !!j.ok;
  } catch (e) { return false; } finally { clearTimeout(t); }
}

// Copia (ou atualiza) as inscricoes `ids` na planilha. Retorna quantas ficaram sincronizadas.
export async function espelha(env, ids) {
  if (!planilhaConfigurada(env) || !ids.length) return 0;
  try {
    const marcas = ids.map((_, i) => "?" + (i + 1)).join(",");
    const [cfg, { results }] = await Promise.all([
      lerCfg(env),
      env.DB.prepare(`SELECT id, data, status, respostas FROM inscricoes WHERE id IN (${marcas}) ORDER BY data, id`).bind(...ids).all(),
    ]);
    if (!results.length) return 0;
    const rot = Object.fromEntries(cfg.perguntas.map((p) => [p.id, p.rotulo]));
    const itens = results.map((r) => {
      const resp = JSON.parse(r.respostas), campos = {};
      for (const [k, v] of Object.entries(resp)) campos[rot[k] || k] = v;
      return { id: r.id, data: r.data, status: r.status, campos };
    });
    if (!(await enviaPlanilha(env, itens))) return 0;
    const m2 = results.map((_, i) => "?" + (i + 1)).join(",");
    await env.DB.prepare(`UPDATE inscricoes SET espelhado = 1 WHERE id IN (${m2})`).bind(...results.map((r) => r.id)).run();
    return results.length;
  } catch (e) { return 0; }
}

export async function pendentesPlanilha(env) {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM inscricoes WHERE espelhado = 0").first();
  return r ? r.n : 0;
}

// Limite de tentativas por IP, no D1 (um UPSERT atomico). Se o banco falhar, libera: o limitador nunca derruba a inscricao.
export async function limite(env, tipo, ip, max, janelaSeg) {
  const k = tipo + ":" + ip;
  const agora = Math.floor(Date.now() / 1000);
  try {
    const r = await env.DB.prepare(
      `INSERT INTO rl (k, n, exp) VALUES (?1, 1, ?2)
       ON CONFLICT(k) DO UPDATE SET n = CASE WHEN exp < ?3 THEN 1 ELSE n + 1 END, exp = CASE WHEN exp < ?3 THEN ?2 ELSE exp END
       RETURNING n`
    ).bind(k, agora + janelaSeg, agora).first();
    if (Math.random() < 0.02) env.DB.prepare("DELETE FROM rl WHERE exp < ?1").bind(agora).run().catch(() => {});
    return r.n <= max;
  } catch (e) { return true; }
}

// ---------- sessao do painel ----------
// Cookie HttpOnly "cides_sess" = exp.usuario.assinatura (HMAC-SHA256).
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function hmac(chave, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(chave + "|cides-v1"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}
function igual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
// Usuarios: segredo CIDES_USERS = JSON {"usuario":"senha", ...}. Nomes comparados em minusculo.
// Sessao = exp.usuario.assinatura, assinada com o segredo inteiro + a senha DAQUELE usuario:
// trocar a senha de alguem derruba so as sessoes dessa pessoa.
function usuarios(env) {
  try {
    const o = JSON.parse(env.CIDES_USERS || "{}");
    const m = {};
    for (const [u, senha] of Object.entries(o)) if (/^[a-z0-9_-]{1,40}$/.test(u.toLowerCase()) && typeof senha === "string" && senha) m[u.toLowerCase()] = senha;
    return m;
  } catch (e) { return {}; }
}
export const painelConfigurado = (env) => Object.keys(usuarios(env)).length > 0;

// Retorna o nome do usuario (minusculo) se usuario+senha conferem, senao null.
export async function credenciaisConferem(env, usuario, senha) {
  const m = usuarios(env);
  const u = String(usuario).trim().toLowerCase();
  const esperada = Object.prototype.hasOwnProperty.call(m, u) ? m[u] : null;
  const k = env.CIDES_USERS || "";
  const a = await hmac(k, "cmp:" + u + "\u0000" + senha);
  const b = await hmac(k, "cmp:" + u + "\u0000" + (esperada == null ? "\u0001sem-usuario" : esperada));
  return igual(a, b) && esperada != null ? u : null;
}
export async function criaSessao(env, usuario, horas = 12) {
  const exp = Date.now() + horas * 3600000;
  const senha = usuarios(env)[usuario];
  return exp + "." + usuario + "." + (await hmac((env.CIDES_USERS || "") + senha, "sess:" + exp + ":" + usuario));
}
// Retorna o usuario logado (string) ou null.
export async function sessaoValida(env, request) {
  const m = /(?:^|;\s*)cides_sess=([^;]+)/.exec(request.headers.get("cookie") || "");
  if (!m) return null;
  const [exp, usuario, sig] = decodeURIComponent(m[1]).split(".");
  if (!exp || !usuario || !sig || Number(exp) < Date.now()) return null;
  const senha = usuarios(env)[usuario];
  if (!senha) return null;
  return igual(sig, await hmac((env.CIDES_USERS || "") + senha, "sess:" + exp + ":" + usuario)) ? usuario : null;
}
export const cookieSessao = (valor, horas = 12) =>
  `cides_sess=${encodeURIComponent(valor)}; Path=/; Max-Age=${horas * 3600}; HttpOnly; Secure; SameSite=Strict`;
export const cookieLimpo = "cides_sess=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict";
