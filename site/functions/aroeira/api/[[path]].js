// API da Trilha IA Aroeira (fredparreira.me/aroeira), plataforma copiloto crIAtivo. Copia da API do /decoding (02/11/2026)
// com banco proprio (binding AROEIRA, banco aroeira-copiloto; esquema em db/aroeira-schema.sql).
// Diferenca principal: cadastro aberto. Quem sabe a senha da turma cria o proprio acesso no primeiro login (nome, e-mail, aceite LGPD)
// e escolhe um PIN de 4 numeros. Das proximas vezes entra com e-mail + PIN.
// Uma rota so: /aroeira/api/<qualquer coisa>. Dois papeis: participante (so a trilha) e organizador (trilha + painel).
// Permissoes checadas aqui, a cada chamada. Senhas: PBKDF2-SHA256 com salt. Sessao: cookie HttpOnly, guardamos so o hash do token.
import ETAPAS_DEF from "../../lib/aroeira-etapas.json";

const ETAPAS = ETAPAS_DEF.map((e) => e.key);
// Arquivos enviados pelos participantes: so nos campos abaixo. Os bytes ficam no KV (binding QR, chave dpap:arq:<id>, ate 25 MB por valor);
// o indice (quem, onde, nome, tamanho) fica no D1, tabela arquivos.
const UPLOADS = {}; // a trilha nao tem upload por enquanto (o codigo fica pronto: chave aroeira:arq:<id> no KV)
const ARQ_MAX = 20 * 1024 * 1024; // 20 MB por arquivo
const ARQ_QTD = 5; // por pessoa e campo
const ARQ_BLOQUEADOS = /\.(exe|msi|bat|cmd|com|scr|ps1|vbs|dll|apk|dmg|app|pif|lnk|reg|hta|cpl|jse|wsf)$/i;
const nomeSeguro = (n) => String(n || "arquivo").replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, "_").replace(/^\.+/, "").trim().slice(0, 120) || "arquivo";
const AULAS = ["encontro1", "encontro2"]; // aulas que recebem link de vídeo e apresentação
const COOKIE = "aroeira_sessao";
const SESSION_DAYS = 30;
const SENHA_MIN = 10;
const ITER = 100000; // maximo que o Workers aceita no PBKDF2
const CAMPOS = ["dados", "status", "iniciadaEm", "concluidaEm", "atualizadaEm"];

const norm = (e) => String(e || "").trim().toLowerCase();
const agora = () => new Date().toISOString();
const emailValido = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 254;
const txt = (v, n = 200) => String(v == null ? "" : v).trim().slice(0, n);

class Erro extends Error { constructor(status, erro) { super(erro); this.status = status; } }

const resp = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", ...extra },
  });

// ---------------------------------------------------------------- senhas
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
async function pbkdf2(senha, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(senha)), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITER }, k, 256));
}
async function hashSenha(s) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return "pbkdf2$" + hex(salt) + "$" + hex(await pbkdf2(s, salt));
}
async function confere(s, h) {
  if (!h || !h.startsWith("pbkdf2$")) return false;
  const [, salt, hash] = h.split("$");
  const a = await pbkdf2(s, unhex(salt)); const b = unhex(hash);
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ (b[i] || 0);
  return d === 0;
}
const sha = async (t) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
const tokenNovo = () => { const b = crypto.getRandomValues(new Uint8Array(32)); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };

// ---------------------------------------------------------------- banco
const getCfg = async (db, k, d) => { const r = await db.prepare("SELECT valor FROM config WHERE chave = ?1").bind(k).first(); return r ? JSON.parse(r.valor) : d; };
// Le, calcula e grava so se ninguem mexeu no meio (compare-and-swap). Dois organizadores salvando ao mesmo tempo nunca se atropelam:
// quem chega segundo relê o valor novo e aplica a sua mudança em cima dele. fn pode lançar Erro para recusar (ex.: conflito).
async function mutarCfg(db, k, padrao, fn) {
  for (let tent = 0; tent < 10; tent++) {
    const r = await db.prepare("SELECT valor FROM config WHERE chave = ?1").bind(k).first();
    const atual = r ? JSON.parse(r.valor) : padrao;
    const novo = JSON.stringify(fn(atual));
    const res = r
      ? await db.prepare("UPDATE config SET valor = ?1 WHERE chave = ?2 AND valor = ?3").bind(novo, k, r.valor).run()
      : await db.prepare("INSERT OR IGNORE INTO config (chave, valor) VALUES (?1, ?2)").bind(k, novo).run();
    if (res.meta.changes === 1) return JSON.parse(novo);
  }
  throw new Erro(409, "Muita gente salvando ao mesmo tempo. Tente de novo.");
}
const setCfg = (db, k, v) => db.prepare("INSERT INTO config (chave, valor) VALUES (?1, ?2) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").bind(k, JSON.stringify(v)).run();
const LGPD_VERSAO = "2026-11-03";
const areaDe = (p) => { try { return String(JSON.parse(p.extra || "{}").area || ""); } catch (e) { return ""; } };
const pessoa = (db, email) => db.prepare("SELECT * FROM pessoas WHERE email = ?1").bind(email).first();
const FRASES_PADRAO = [
  "Eu saí do problema e cheguei ao plano.",
  "Antes eu tinha um incômodo. Agora tenho um plano.",
  "Um problema bem definido já é meio caminho andado.",
  "Da dor à solução em três encontros.",
  "Meu problema agora tem nome, prioridade e próximo passo.",
  "Entendi o problema antes de correr atrás da solução.",
];
// agenda padrao dos encontros (data ISO, horario HH:MM). O painel pode trocar tudo.
const AGENDA_PADRAO = {
  encontro1: { data: "2026-11-03", inicio: "14:00", fim: "" },
  encontro2: { data: "2026-11-10", inicio: "14:00", fim: "" },
};
// agenda (publica: so datas e horarios) e links (so para quem esta logado)
const agendaDe = (aulas) => {
  const out = {};
  for (const k of AULAS) { const a = aulas[k] || {}; const d = AGENDA_PADRAO[k]; out[k] = { data: a.data ? String(a.data) : d.data, inicio: a.inicio !== undefined ? String(a.inicio) : d.inicio, fim: a.fim !== undefined ? String(a.fim) : d.fim }; }
  return out;
};
// etapas de cada aula: o link da aula, o video e a apresentacao so saem do servidor depois que alguma delas e liberada para a turma
const AULA_ETAPAS = { encontro1: ["canvas01", "canvas02", "canvas03"], encontro2: ["canvas04", "canvas05"] };
// links que so quem esta logado ve: grupo do WhatsApp, link da aula online e material das aulas (organizador ve tudo)
const extrasLogado = async (db, papel) => {
  const aulas = await getCfg(db, "aulas", {});
  const lib = papel === "organizador" ? null : await getCfg(db, "liberadas", []);
  const dias = await getCfg(db, "dias", []); // dia aberto = link, vídeo e apresentação visíveis, mesmo sem nenhuma atividade liberada
  const out = {};
  for (const k of AULAS) {
    const aberta = lib === null || dias.includes(k) || AULA_ETAPAS[k].some((e) => lib.includes(e));
    out[k] = aberta ? { link: String((aulas[k] || {}).link || ""), video: String((aulas[k] || {}).video || ""), apresentacao: String((aulas[k] || {}).apresentacao || "") } : { link: "", video: "", apresentacao: "", fechada: true };
  }
  return { aulas: out, grupo: await getCfg(db, "grupo", "") };
};
// Ranking: pontos por pagina concluida e por avaliacao respondida. A equipe define tudo no Painel > Ranking (config "ranking"):
// quem ve (equipe | top | todos), quantos aparecem no top e uma tabela de pontos: chave da etapa (canvas01...), aval_<encontro> e nps.
// Etapa nova que entrar no STEPS aparece sozinha na tabela do painel, valendo 0 ate a equipe definir.
const RANK_PADRAO = { quem: "top", top: 5, pontos: { canvas01: 100, canvas02: 100, canvas03: 100, tarefa1: 150, canvas04: 100, canvas05: 100, aval_encontro1: 50, aval_encontro2: 50, nps: 50 } };
const RANK_ETAPAS = ETAPAS_DEF.filter((e) => e.key !== "certificado");
const RANK_CHAVES = [...RANK_ETAPAS.map((e) => e.key), ...AULAS.map((x) => "aval_" + x), "nps"];
const ROT_AULA = { encontro1: "Encontro 1", encontro2: "Encontro 2" };
async function rankCfg(db) {
  const c = await getCfg(db, "ranking", {});
  return { ...RANK_PADRAO, ...c, pontos: { ...RANK_PADRAO.pontos, ...(c.pontos || {}) } };
}
const regrasDe = (c) => [...RANK_ETAPAS.map((e) => [e.title, c.pontos[e.key]]), ...AULAS.map((x) => ["Avaliação do " + ROT_AULA[x], c.pontos["aval_" + x]]), ["Avaliação final da trilha", c.pontos.nps]].filter((x) => x[1] > 0);
const primeiroNome = (n) => String(n || "").trim().split(/\s+/)[0] || "";
async function ranking(db, c) {
  const ps = (await db.prepare("SELECT email, nome, extra FROM pessoas WHERE papel = 'participante' AND ativo = 1").all()).results;
  const js = Object.fromEntries((await db.prepare("SELECT email, etapas FROM jornadas").all()).results.map((j) => [j.email, JSON.parse(j.etapas)]));
  const av = {};
  for (const x of (await db.prepare("SELECT email, tipo, atualizado_em FROM avaliacoes").all()).results) (av[x.email] = av[x.email] || []).push(x);
  const lista = ps.map((p) => {
    const et = js[p.email] || {}; let pontos = 0, ult = "";
    for (const [k, v] of Object.entries(c.pontos)) { const e = et[k]; if (e && e.status === "concluida") { pontos += v; if ((e.concluidaEm || "") > ult) ult = e.concluidaEm || ""; } }
    for (const x of av[p.email] || []) { const v = c.pontos[x.tipo === "nps" ? "nps" : "aval_" + x.tipo] || 0; if (!v) continue; pontos += v; if (x.atualizado_em > ult) ult = x.atualizado_em; }
    const ar = ((et.canvas02 || {}).dados || {}).area; const area = areaDe(p) || (ar && ar !== "Outra" ? String(ar) : "");
    return { email: p.email, nome: primeiroNome(p.nome) || p.email.split("@")[0], area, pontos, ult };
  });
  // empate: na frente quem chegou primeiro (ultima pontuacao mais antiga); quem tem zero fica no fim
  lista.sort((x, y) => y.pontos - x.pontos || (x.ult || "~").localeCompare(y.ult || "~") || x.nome.localeCompare(y.nome, "pt"));
  return lista.map((x, i) => ({ ...x, pos: i + 1 }));
}
const configPub = async (db) => ({ rankingVisivel: (await rankCfg(db)).quem !== "equipe", rankPontos: (await rankCfg(db)).pontos, liberadas: await getCfg(db, "liberadas", []), dias: await getCfg(db, "dias", []), senhaAtiva: !!(await getCfg(db, "senha_turma", "")), video: await getCfg(db, "video", ""), frases: await getCfg(db, "frases", FRASES_PADRAO), agenda: agendaDe(await getCfg(db, "aulas", {})) });

async function jornada(db, email) {
  const t = agora();
  await db.prepare("INSERT OR IGNORE INTO jornadas (email, criado_em, ultimo_acesso, historico) VALUES (?1, ?2, ?2, ?3)")
    .bind(email, t, JSON.stringify([{ e: "Primeiro acesso", em: t }])).run();
  return db.prepare("SELECT * FROM jornadas WHERE email = ?1").bind(email).first();
}
const jornadaPub = (j) => j && ({ email: j.email, criadoEm: j.criado_em, ultimoAcesso: j.ultimo_acesso, atualizadoEm: j.atualizado_em, etapas: JSON.parse(j.etapas), historico: JSON.parse(j.historico) });
const pessoaPub = (p, j) => ({ email: p.email, papel: p.papel, nome: p.nome, empresa: p.empresa, cargo: p.cargo, telefone: p.telefone, extra: JSON.parse(p.extra), pin: p.papel === "participante" ? !!p.senha_hash : undefined, ativo: !!p.ativo, adicionadoEm: p.adicionado_em, jornada: jornadaPub(j) || null });

async function todasPessoas(db) {
  const js = Object.fromEntries((await db.prepare("SELECT * FROM jornadas").all()).results.map((j) => [j.email, j]));
  const ps = (await db.prepare("SELECT * FROM pessoas ORDER BY papel, nome, email").all()).results;
  return { js, ps };
}

// ---------------------------------------------------------------- sessao
function lerCookie(request) {
  const m = (request.headers.get("cookie") || "").split(/;\s*/).find((p) => p.startsWith(COOKIE + "="));
  return m ? decodeURIComponent(m.slice(COOKIE.length + 1)) : null;
}
const cookieSessao = (token, expira) => `${COOKIE}=${encodeURIComponent(token)}; Path=/aroeira; HttpOnly; Secure; SameSite=Lax; Expires=${expira.toUTCString()}`;
const cookieLimpo = `${COOKIE}=; Path=/aroeira; HttpOnly; Secure; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;

async function sessao(db, request) {
  const t = lerCookie(request);
  if (!t) return null;
  const s = await db.prepare("SELECT * FROM sessoes WHERE token_hash = ?1").bind(await sha(t)).first();
  if (!s || s.expira_em < agora()) return null;
  const p = await pessoa(db, s.email);
  if (!p || !p.ativo) return null; // removido ou bloqueado perde o acesso na hora
  return { email: p.email, papel: p.papel, token: t };
}

// Limite de tentativas de login: 5 erros por e-mail+IP em 15 minutos (so erros contam), e 40 erros por IP
// (uma sala inteira no mesmo wifi nao se bloqueia sozinha). Tabela rl: ip = chave, t = instante do erro.
const JANELA = 15 * 60e3, MAX_EMAIL = 5, MAX_IP = 40, MAX_CONTA = 20;
async function tentativas(db, ip, email) {
  const desde = Date.now() - JANELA;
  const [e, i, c] = await db.batch([
    db.prepare("SELECT COUNT(*) n, MIN(t) primeiro FROM rl WHERE ip = ?1 AND t >= ?2").bind(ip + "|" + email, desde),
    db.prepare("SELECT COUNT(*) n, MIN(t) primeiro FROM rl WHERE ip = ?1 AND t >= ?2").bind(ip, desde),
    db.prepare("SELECT COUNT(*) n, MIN(t) primeiro FROM rl WHERE ip = ?1 AND t >= ?2").bind("*|" + email, desde),
  ]);
  return { e: e.results[0], i: i.results[0], c: c.results[0] };
}
const minutos = (primeiro) => Math.max(1, Math.ceil((primeiro + JANELA - Date.now()) / 60e3));
async function bloqueio(db, ip, email) {
  const { e, i, c } = await tentativas(db, ip, email);
  if (c.n >= MAX_CONTA) return `Muitas tentativas erradas nesta conta. Tente de novo em ${minutos(c.primeiro)} min ou fale com a equipe.`;
  if (e.n >= MAX_EMAIL) return `Você errou ${MAX_EMAIL} vezes. Tente de novo em ${minutos(e.primeiro)} min.`;
  if (i.n >= MAX_IP) return `Muitas tentativas erradas neste acesso. Tente de novo em ${minutos(i.primeiro)} min.`;
  return null;
}
// registra o erro e devolve a mensagem com quantas tentativas restam
async function falhaLogin(db, ip, email, msg) {
  const agoraMs = Date.now();
  await db.batch([
    db.prepare("DELETE FROM rl WHERE t < ?1").bind(agoraMs - JANELA),
    db.prepare("INSERT INTO rl (ip, t) VALUES (?1, ?2), (?3, ?2), (?4, ?2)").bind(ip + "|" + email, agoraMs, ip, "*|" + email),
  ]);
  const { e } = await tentativas(db, ip, email);
  const rest = Math.max(0, MAX_EMAIL - e.n);
  const fim = rest === 0 ? ` Foram ${MAX_EMAIL} erros: tente de novo em ${minutos(e.primeiro)} min.` : ` Tentativa ${e.n} de ${MAX_EMAIL}: ${rest === 1 ? "resta 1 tentativa" : "restam " + rest + " tentativas"}.`;
  return new Erro(msg.status, msg.erro + fim);
}

// ---------------------------------------------------------------- rotas
async function rotear(ctx, request, env, metodo, rota, url) {
  const db = env.AROEIRA;
  if (!db) throw new Erro(500, "Banco não configurado.");
  const corpo = async () => { try { return await request.json(); } catch (e) { return {}; } };
  let s = null;
  const auth = async () => { s = await sessao(db, request); if (!s) throw new Erro(401, "Entre de novo para continuar."); };
  const org = async () => { await auth(); if (s.papel !== "organizador") throw new Erro(403, "Só organizadores acessam esta área."); };
  const rt = (m, re) => (metodo === m ? rota.match(re) : null);
  let m;

  if (rt("GET", /^\/saude$/)) return resp({ ok: true });
  if (rt("GET", /^\/config$/)) {
    const sx = await sessao(db, request);
    return resp(sx ? { ...(await configPub(db)), ...(await extrasLogado(db, sx.papel)) } : await configPub(db));
  }

  if (rt("GET", /^\/ranking$/)) {
    await auth();
    const c = await rankCfg(db); const lista = await ranking(db, c); const regras = regrasDe(c);
    const pub = (x) => ({ pos: x.pos, nome: x.nome, area: x.area, pontos: x.pontos, eu: x.email === s.email });
    if (s.papel === "organizador") return resp({ org: true, cfg: c, visivel: c.quem !== "equipe", regras, lista: lista.map((x) => ({ ...pub(x), email: x.email })) });
    const eu = lista.find((x) => x.email === s.email) || { pos: 0, pontos: 0 };
    if (c.quem === "equipe") return resp({ visivel: false, regras, eu: { pontos: eu.pontos } });
    const top = c.quem === "todos" ? lista : lista.slice(0, c.top);
    return resp({ visivel: true, quem: c.quem, n: top.length, regras, top: top.map(pub), eu: { pos: eu.pos, pontos: eu.pontos, total: lista.length } });
  }
  if (rt("PUT", /^\/org\/ranking$/)) {
    await org();
    const b = await corpo(); const atual = await rankCfg(db);
    const n = (v, min, max, d) => { const x = Number(v); return Number.isInteger(x) && x >= min && x <= max ? x : d; };
    const novo = { ...atual };
    if (b.quem !== undefined) { if (!["equipe", "top", "todos"].includes(b.quem)) throw new Erro(400, "Escolha quem vê o ranking."); novo.quem = b.quem; }
    if (b.top !== undefined) novo.top = n(b.top, 1, 100, atual.top);
    if (b.pontos && typeof b.pontos === "object") for (const k of RANK_CHAVES) if (b.pontos[k] !== undefined) novo.pontos[k] = n(b.pontos[k], 0, 10000, atual.pontos[k] || 0);
    await setCfg(db, "ranking", novo);
    return resp({ ...(await configPub(db)), cfg: novo });
  }

  if (rt("POST", /^\/login$/)) {
    const ip = request.headers.get("cf-connecting-ip") || "?";
    const b = await corpo();
    const email = norm(b.email); const senha = String(b.senha || "");
    if (!emailValido(email)) throw new Erro(400, "Escreva um e-mail completo, como voce@empresa.com.br.");
    const bloq = await bloqueio(db, ip, email);
    if (bloq) throw new Erro(429, bloq);
    const falha = (status, erro) => falhaLogin(db, ip, email, { status, erro });
    let p = await pessoa(db, email);
    if (p && !p.ativo) throw new Erro(403, "O seu acesso está pausado. Fale com a equipe.");
    if (!p || (p.papel === "participante" && !p.senha_hash)) {
      // primeiro acesso (ou PIN zerado pela equipe): senha da turma + nome + aceite LGPD, depois o PIN.
      // Sem senha da turma configurada, cadastro novo fica fechado.
      const turma = String(b.turma || "").trim();
      if (!turma) return resp({ cadastro: true, erro: p ? "O seu acesso ainda não tem PIN. Faça o primeiro acesso com a senha da turma para criar o seu." : "Este e-mail ainda não tem cadastro. Faça o primeiro acesso." }, 409);
      const h = await getCfg(db, "senha_turma", "");
      if (!h) throw new Erro(403, "Os cadastros ainda não abriram. A equipe passa a senha da turma no chat do Teams.");
      if (!(await confere(turma, h))) throw await falha(401, "A senha da turma não confere. Use a senha que a equipe passou no chat do Teams.");
      const nome = txt(b.nome, 120) || (p && p.nome) || "";
      if (nome.split(/\s+/).filter(Boolean).length < 2) throw new Erro(400, "Escreva nome e sobrenome.");
      if (b.lgpd !== true) throw new Erro(400, "Para criar o acesso, marque os dois aceites de privacidade.");
      const pin = String(b.pin || "");
      if (!pin) return resp({ pin: true }, 409);
      if (!/^\d{4}$/.test(pin)) throw new Erro(400, "O PIN tem exatamente 4 números.");
      const lgpd = { versao: LGPD_VERSAO, em: agora() };
      if (!p) {
        await db.prepare("INSERT OR IGNORE INTO pessoas (email, papel, nome, empresa, cargo, senha_hash, extra, adicionado_em) VALUES (?1, 'participante', ?2, 'Aroeira', '', ?3, ?4, ?5)")
          .bind(email, nome, await hashSenha(pin), JSON.stringify({ origem: "cadastro", lgpd }), agora()).run();
      } else {
        let ex = {}; try { ex = JSON.parse(p.extra || "{}"); } catch (e) {}
        await db.prepare("UPDATE pessoas SET senha_hash = ?1, nome = ?2, extra = ?3 WHERE email = ?4 AND senha_hash IS NULL")
          .bind(await hashSenha(pin), nome, JSON.stringify({ ...ex, lgpd }), email).run();
      }
      p = await pessoa(db, email);
    } else if (p.papel === "organizador") {
      if (!(await confere(senha, p.senha_hash))) throw await falha(401, "A senha não confere.");
    } else {
      if (!(await confere(senha.trim(), p.senha_hash))) throw await falha(401, "O PIN não confere. Esqueceu? Fale com a equipe no chat do Teams.");
    }
    // acertou: zera os erros deste e-mail neste IP
    await db.prepare("DELETE FROM rl WHERE ip = ?1").bind(ip + "|" + email).run();
    await jornada(db, email);
    const token = tokenNovo(); const expira = new Date(Date.now() + SESSION_DAYS * 864e5);
    await db.batch([
      db.prepare("UPDATE jornadas SET ultimo_acesso = ?1 WHERE email = ?2").bind(agora(), email),
      db.prepare("DELETE FROM sessoes WHERE expira_em < ?1").bind(agora()),
      db.prepare("INSERT INTO sessoes (token_hash, email, expira_em) VALUES (?1, ?2, ?3)").bind(await sha(token), email, expira.toISOString()),
    ]);
    const j = await db.prepare("SELECT * FROM jornadas WHERE email = ?1").bind(email).first();
    return resp({ email, papel: p.papel, nome: p.nome, area: areaDe(p), liberadas: (await configPub(db)).liberadas, ...(await extrasLogado(db, p.papel)), participante: jornadaPub(j) }, 200, { "set-cookie": cookieSessao(token, expira) });
  }
  if (rt("POST", /^\/logout$/)) {
    const t = lerCookie(request);
    if (t) await db.prepare("DELETE FROM sessoes WHERE token_hash = ?1").bind(await sha(t)).run();
    return resp({ ok: true }, 200, { "set-cookie": cookieLimpo });
  }
  if (rt("GET", /^\/me$/)) {
    await auth();
    const j = await jornada(db, s.email);
    await db.prepare("UPDATE jornadas SET ultimo_acesso = ?1 WHERE email = ?2").bind(agora(), s.email).run();
    const p = await pessoa(db, s.email);
    return resp({ email: p.email, papel: p.papel, nome: p.nome, area: areaDe(p), liberadas: (await configPub(db)).liberadas, ...(await extrasLogado(db, p.papel)), participante: jornadaPub(j) });
  }
  if (rt("POST", /^\/me\/senha$/)) {
    await org();
    const p = await pessoa(db, s.email); const { atual, nova } = await corpo();
    if (!(await confere(String(atual || ""), p.senha_hash))) throw new Erro(401, "A senha atual não confere.");
    if (String(nova || "").length < SENHA_MIN) throw new Erro(400, `A nova senha precisa ter ${SENHA_MIN} caracteres ou mais.`);
    await db.batch([
      db.prepare("UPDATE pessoas SET senha_hash = ?1 WHERE email = ?2").bind(await hashSenha(nova), p.email),
      db.prepare("DELETE FROM sessoes WHERE email = ?1 AND token_hash != ?2").bind(p.email, await sha(s.token)),
    ]);
    return resp({ ok: true });
  }

  // ---- respostas da propria jornada
  if ((m = rt("PATCH", /^\/me\/etapas\/([^/]+)$/))) {
    await auth();
    const k = decodeURIComponent(m[1]);
    if (!ETAPAS.includes(k)) throw new Erro(404, "Etapa desconhecida.");
    if (s.papel !== "organizador" && !(await configPub(db)).liberadas.includes(k)) throw new Erro(403, "Esta etapa ainda está fechada. A equipe libera na hora certa.");
    if (k === "certificado" && s.papel !== "organizador") {
      const j0 = await db.prepare("SELECT etapas FROM jornadas WHERE email = ?1").bind(s.email).first();
      const ent = j0 ? (JSON.parse(j0.etapas).canvas05 || {}) : {};
      if (ent.status !== "concluida") throw new Erro(403, "O certificado abre depois que você concluir o Canvas do Agente, no Encontro 2.");
      const nps = await db.prepare("SELECT 1 AS ok FROM avaliacoes WHERE email = ?1 AND tipo = 'nps'").bind(s.email).first();
      if (!nps) throw new Erro(403, "Responda a avaliação do bootcamp antes de gerar o certificado.");
    }
    const b = await corpo(); const campos = b.campos || {};
    const limpo = {};
    for (const c of CAMPOS) if (campos[c] !== undefined) limpo[c] = campos[c];
    if (limpo.status && !["em andamento", "concluida"].includes(limpo.status)) throw new Erro(400, "Status inválido.");
    if (limpo.dados !== undefined && (typeof limpo.dados !== "object" || limpo.dados === null || Array.isArray(limpo.dados))) throw new Erro(400, "Dados inválidos.");
    if (JSON.stringify(limpo).length > 200000) throw new Erro(413, "Resposta grande demais.");
    // leitura + escrita com trava otimista (coluna rev): dois salvamentos simultaneos nao se atropelam
    for (let tent = 0; tent < 8; tent++) {
      const t = agora();
      const j = await jornada(db, s.email);
      const etapas = JSON.parse(j.etapas);
      const atual = etapas[k] || {};
      const novo = { ...limpo };
      if (atual.status === "concluida" && novo.status === "em andamento") delete novo.status; // concluida continua concluida
      etapas[k] = { ...atual, ...novo };
      let hist = JSON.parse(j.historico);
      if (b.evento) hist = hist.concat([{ e: String(b.evento).slice(0, 200), em: t }]).slice(-200);
      const r = await db.prepare("UPDATE jornadas SET etapas = ?1, historico = ?2, atualizado_em = ?3, rev = rev + 1 WHERE email = ?4 AND rev = ?5")
        .bind(JSON.stringify(etapas), JSON.stringify(hist), t, s.email, j.rev).run();
      if (r.meta.changes === 1) return resp({ ok: true, etapa: etapas[k] });
    }
    throw new Erro(409, "Não deu para salvar agora. Tente de novo.");
  }

  // ---- avaliações: uma por aula (nota 1 a 5 + comentário) e o NPS final (0 a 10 + duas perguntas)
  if (rt("GET", /^\/me\/avaliacoes$/)) {
    await auth();
    const { results } = await db.prepare("SELECT tipo, nota, comentario, gostou, melhorar, atualizado_em FROM avaliacoes WHERE email = ?1").bind(s.email).all();
    return resp(results);
  }
  if ((m = rt("PUT", /^\/me\/avaliacoes\/([a-z0-9]+)$/))) {
    await auth();
    const tipo = m[1];
    if (![...AULAS, "nps"].includes(tipo)) throw new Erro(404, "Avaliação desconhecida.");
    const b = await corpo(); const nps = tipo === "nps";
    const nota = Number(b.nota);
    if (!Number.isInteger(nota) || nota < (nps ? 0 : 1) || nota > (nps ? 10 : 5)) throw new Erro(400, nps ? "Escolha uma nota de 0 a 10." : "Escolha uma nota de 1 a 5.");
    if (nps && s.papel !== "organizador") {
      const j0 = await db.prepare("SELECT etapas FROM jornadas WHERE email = ?1").bind(s.email).first();
      const ent = j0 ? (JSON.parse(j0.etapas).canvas05 || {}) : {};
      if (ent.status !== "concluida") throw new Erro(403, "Esta avaliação abre depois que você concluir o Canvas do Agente, no Encontro 2.");
    }
    const t = (v) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, 1000);
    const agoraIso = agora();
    await db.prepare(`INSERT INTO avaliacoes (email, tipo, nota, comentario, gostou, melhorar, criado_em, atualizado_em) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)
      ON CONFLICT(email, tipo) DO UPDATE SET nota = ?3, comentario = ?4, gostou = ?5, melhorar = ?6, atualizado_em = ?7`)
      .bind(s.email, tipo, nota, nps ? "" : t(b.comentario), nps ? t(b.gostou) : "", nps ? t(b.melhorar) : "", agoraIso).run();
    return resp({ ok: true });
  }
  if (rt("GET", /^\/org\/avaliacoes$/)) {
    await org();
    const { results } = await db.prepare(`SELECT a.email, a.tipo, a.nota, a.comentario, a.gostou, a.melhorar, a.atualizado_em, p.nome, p.empresa, p.cargo
      FROM avaliacoes a JOIN pessoas p ON p.email = a.email WHERE p.papel = 'participante' ORDER BY a.atualizado_em DESC`).all();
    const tot = await db.prepare("SELECT COUNT(*) n FROM pessoas WHERE papel = 'participante' AND ativo = 1").first();
    return resp({ participantes: tot.n, avaliacoes: results });
  }
  if (rt("GET", /^\/org\/avaliacoes\.csv$/)) {
    await org();
    const { results } = await db.prepare(`SELECT a.email, a.tipo, a.nota, a.comentario, a.gostou, a.melhorar, a.atualizado_em, p.nome, p.empresa, p.cargo
      FROM avaliacoes a JOIN pessoas p ON p.email = a.email WHERE p.papel = 'participante' ORDER BY a.tipo, p.nome`).all();
    const rot = { encontro1: "Encontro 1", encontro2: "Encontro 2", nps: "NPS final" };
    const q = (v) => { v = String(v == null ? "" : v); if (/^[=+@\t\r]/.test(v) || /^-(?!\d+([.,]\d+)?$)/.test(v)) v = "'" + v; /* anti injeção de fórmula no Excel/Sheets */ return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const rows = [["avaliacao", "nome", "email", "empresa", "cargo", "nota", "comentario", "o_que_mais_gostou", "o_que_melhorar", "data"]];
    for (const r of results) rows.push([rot[r.tipo] || r.tipo, r.nome, r.email, r.empresa, r.cargo, r.nota, r.comentario, r.gostou, r.melhorar, r.atualizado_em]);
    return new Response("﻿" + rows.map((r) => r.map(q).join(",")).join("\n"), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="trilha-ia-aroeira-avaliacoes.csv"', "cache-control": "no-store", "x-robots-tag": "noindex" },
    });
  }

  // ---- arquivos (upload do protótipo na Entrega)
  if (rt("POST", /^\/me\/arquivos$/)) {
    await auth();
    const etapa = url.searchParams.get("etapa") || ""; const campo = url.searchParams.get("campo") || "";
    if (!UPLOADS[etapa] || !UPLOADS[etapa].includes(campo)) throw new Erro(400, "Este campo não aceita arquivos.");
    if (s.papel !== "organizador" && !(await configPub(db)).liberadas.includes(etapa)) throw new Erro(403, "Esta etapa ainda está fechada.");
    const nome = nomeSeguro(url.searchParams.get("nome"));
    if (ARQ_BLOQUEADOS.test(nome)) throw new Erro(400, "Este tipo de arquivo (programa executável) não pode ser enviado. Compacte em .zip ou envie um link.");
    const declarado = Number(request.headers.get("content-length") || 0);
    if (declarado > ARQ_MAX + 4096) throw new Erro(413, "O arquivo passa de 20 MB. Envie um link (Drive, WeTransfer, Lovable...) no campo acima.");
    const n = await db.prepare("SELECT COUNT(*) n FROM arquivos WHERE email = ?1 AND etapa = ?2 AND campo = ?3").bind(s.email, etapa, campo).first();
    if (n.n >= ARQ_QTD) throw new Erro(400, `Você já enviou ${ARQ_QTD} arquivos. Remova um para enviar outro.`);
    const bytes = await request.arrayBuffer();
    if (!bytes.byteLength) throw new Erro(400, "O arquivo está vazio.");
    if (bytes.byteLength > ARQ_MAX) throw new Erro(413, "O arquivo passa de 20 MB. Envie um link (Drive, WeTransfer, Lovable...) no campo acima.");
    const id = tokenNovo().slice(0, 22);
    const tipo = String(request.headers.get("content-type") || "").slice(0, 100);
    await env.QR.put("aroeira:arq:" + id, bytes);
    await db.prepare("INSERT INTO arquivos (id, email, etapa, campo, nome, tipo, tamanho, criado_em) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)").bind(id, s.email, etapa, campo, nome, tipo, bytes.byteLength, agora()).run();
    return resp({ ok: true, arquivo: { id, nome, tamanho: bytes.byteLength, tipo } });
  }
  if (rt("GET", /^\/me\/arquivos$/)) {
    await auth();
    const etapa = url.searchParams.get("etapa") || ""; const campo = url.searchParams.get("campo") || "";
    const { results } = await db.prepare("SELECT id, nome, tipo, tamanho, criado_em FROM arquivos WHERE email = ?1 AND etapa = ?2 AND campo = ?3 ORDER BY criado_em").bind(s.email, etapa, campo).all();
    return resp(results);
  }
  if ((m = rt("DELETE", /^\/me\/arquivos\/([A-Za-z0-9_-]+)$/))) {
    await auth();
    const a = await db.prepare("SELECT id FROM arquivos WHERE id = ?1 AND email = ?2").bind(m[1], s.email).first();
    if (!a) throw new Erro(404, "Arquivo não encontrado.");
    await env.QR.delete("aroeira:arq:" + a.id);
    await db.prepare("DELETE FROM arquivos WHERE id = ?1").bind(a.id).run();
    return resp({ ok: true });
  }
  if ((m = rt("GET", /^\/arquivos\/([A-Za-z0-9_-]+)$/))) { // baixa: so o dono do arquivo ou um organizador
    await auth();
    const a = await db.prepare("SELECT id, email, nome, tamanho FROM arquivos WHERE id = ?1").bind(m[1]).first();
    if (!a || (a.email !== s.email && s.papel !== "organizador")) throw new Erro(404, "Arquivo não encontrado.");
    const bytes = await env.QR.get("aroeira:arq:" + a.id, "arrayBuffer");
    if (!bytes) throw new Erro(404, "O arquivo ainda não está disponível. Tente de novo em alguns segundos.");
    const ascii = a.nome.replace(/[^\x20-\x7e]/g, "_");
    return new Response(bytes, { headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(a.nome)}`, "x-content-type-options": "nosniff", "content-security-policy": "sandbox", "cache-control": "private, no-store", "x-robots-tag": "noindex" } });
  }
  if (rt("GET", /^\/org\/arquivos$/)) {
    await org();
    const { results } = await db.prepare("SELECT a.id, a.email, a.etapa, a.campo, a.nome, a.tamanho, a.criado_em FROM arquivos a ORDER BY a.criado_em").all();
    return resp(results);
  }

  // ---- painel da equipe (so organizadores)
  if (rt("GET", /^\/org\/pessoas$/)) {
    await org();
    const { js, ps } = await todasPessoas(db);
    return resp(ps.map((p) => pessoaPub(p, js[p.email])));
  }
  if (rt("POST", /^\/org\/pessoas$/)) {
    await org();
    const b = await corpo();
    const lista = Array.isArray(b.pessoas) ? b.pessoas : [];
    if (lista.length > 5000) throw new Erro(400, "Planilha grande demais: máximo de 5.000 linhas.");
    const papeis = Object.fromEntries((await db.prepare("SELECT email, papel FROM pessoas").all()).results.map((r) => [r.email, r.papel]));
    const stmts = []; let n = 0;
    for (const x of lista) {
      const email = norm(x && x.email);
      if (!emailValido(email) || papeis[email] === "organizador") continue; // organizador nunca vira participante por importacao
      const extra = {};
      for (const [k, v] of Object.entries((x && x.extra) || {}).slice(0, 40)) extra[txt(k, 80)] = txt(v, 500);
      stmts.push(db.prepare(
        `INSERT INTO pessoas (email, papel, nome, empresa, cargo, telefone, extra, adicionado_em) VALUES (?1, 'participante', ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT(email) DO UPDATE SET nome = COALESCE(NULLIF(?2, ''), nome), empresa = COALESCE(NULLIF(?3, ''), empresa),
           cargo = COALESCE(NULLIF(?4, ''), cargo), telefone = COALESCE(NULLIF(?5, ''), telefone), extra = json_patch(extra, ?6)
         WHERE papel = 'participante'`).bind(email, txt(x.nome), txt(x.empresa), txt(x.cargo), txt(x.telefone, 40), JSON.stringify(extra), agora()));
      papeis[email] = "participante"; n++;
    }
    for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
    return resp({ importadas: n });
  }
  if ((m = rt("PATCH", /^\/org\/pessoas\/([^/]+)$/))) {
    await org();
    const p = await pessoa(db, norm(decodeURIComponent(m[1])));
    if (!p || p.papel !== "participante") throw new Erro(404, "Participante não encontrado.");
    const b = await corpo(); const st = [];
    if (b.ativo !== undefined) st.push(db.prepare("UPDATE pessoas SET ativo = ?1 WHERE email = ?2").bind(b.ativo ? 1 : 0, p.email));
    for (const c of ["nome", "empresa", "cargo", "telefone"]) if (typeof b[c] === "string") st.push(db.prepare(`UPDATE pessoas SET ${c} = ?1 WHERE email = ?2`).bind(b[c].trim().slice(0, 200), p.email));
    if (b.zerarPin === true) st.push(db.prepare("UPDATE pessoas SET senha_hash = NULL WHERE email = ?1").bind(p.email));
    if (b.ativo === false || b.zerarPin === true) st.push(db.prepare("DELETE FROM sessoes WHERE email = ?1").bind(p.email));
    if (st.length) await db.batch(st);
    return resp({ ok: true });
  }
  if ((m = rt("DELETE", /^\/org\/pessoas\/([^/]+)$/))) {
    await org();
    const p = await pessoa(db, norm(decodeURIComponent(m[1])));
    if (!p || p.papel !== "participante") throw new Erro(404, "Participante não encontrado.");
    // as respostas (jornadas) ficam guardadas
    await db.batch([db.prepare("DELETE FROM pessoas WHERE email = ?1").bind(p.email), db.prepare("DELETE FROM sessoes WHERE email = ?1").bind(p.email)]);
    return resp({ ok: true });
  }

  if (rt("POST", /^\/org\/organizadores$/)) {
    await org();
    const b = await corpo();
    const email = norm(b.email); const senha = String(b.senha || "");
    if (!emailValido(email)) throw new Erro(400, "Escreva um e-mail completo.");
    if (senha.length < SENHA_MIN) throw new Erro(400, `A senha provisória precisa ter ${SENHA_MIN} caracteres ou mais.`);
    const nome = txt(b.nome);
    const h = await hashSenha(senha);
    await db.batch([
      db.prepare(`INSERT INTO pessoas (email, papel, nome, senha_hash, adicionado_em) VALUES (?1, 'organizador', ?2, ?3, ?4)
                  ON CONFLICT(email) DO UPDATE SET papel = 'organizador', senha_hash = ?3, ativo = 1, nome = COALESCE(NULLIF(?2, ''), nome)`).bind(email, nome, h, agora()),
      db.prepare("DELETE FROM sessoes WHERE email = ?1").bind(email),
    ]);
    return resp({ ok: true });
  }
  if ((m = rt("POST", /^\/org\/organizadores\/([^/]+)\/senha$/))) {
    await org();
    const p = await pessoa(db, norm(decodeURIComponent(m[1]))); const b = await corpo(); const senha = String(b.senha || "");
    if (!p || p.papel !== "organizador") throw new Erro(404, "Organizador não encontrado.");
    if (senha.length < SENHA_MIN) throw new Erro(400, `A senha precisa ter ${SENHA_MIN} caracteres ou mais.`);
    await db.batch([db.prepare("UPDATE pessoas SET senha_hash = ?1 WHERE email = ?2").bind(await hashSenha(senha), p.email), db.prepare("DELETE FROM sessoes WHERE email = ?1").bind(p.email)]);
    return resp({ ok: true });
  }
  if ((m = rt("DELETE", /^\/org\/organizadores\/([^/]+)$/))) {
    await org();
    const email = norm(decodeURIComponent(m[1]));
    if (email === s.email) throw new Erro(400, "Você não pode remover a si mesmo.");
    const p = await pessoa(db, email);
    if (!p || p.papel !== "organizador") throw new Erro(404, "Organizador não encontrado.");
    await db.batch([db.prepare("DELETE FROM pessoas WHERE email = ?1").bind(email), db.prepare("DELETE FROM sessoes WHERE email = ?1").bind(email)]);
    return resp({ ok: true });
  }

  if (rt("PUT", /^\/org\/liberadas$/)) {
    await org();
    const b = await corpo();
    if (b.mudar && typeof b.mudar === "object") { // { mudar: { canvas01: true, canvas02: false } }: aplica só essas mudanças sobre o que está salvo
      const mud = Object.entries(b.mudar).filter(([k]) => ETAPAS.includes(k));
      await mutarCfg(db, "liberadas", [], (atual) => { const s = new Set(atual); for (const [k, v] of mud) v ? s.add(k) : s.delete(k); return ETAPAS.filter((k) => s.has(k)); });
    } else {
      const lib = (Array.isArray(b.liberadas) ? b.liberadas : []).filter((k) => ETAPAS.includes(k));
      await setCfg(db, "liberadas", ETAPAS.filter((k) => lib.includes(k)));
    }
    return resp(await configPub(db));
  }
  if (rt("PUT", /^\/org\/dias$/)) {
    await org();
    const b = await corpo();
    const mud = Object.entries(b.mudar && typeof b.mudar === "object" ? b.mudar : {}).filter(([k]) => AULAS.includes(k));
    await mutarCfg(db, "dias", [], (atual) => { const s = new Set(atual); for (const [k, v] of mud) v ? s.add(k) : s.delete(k); return AULAS.filter((k) => s.has(k)); });
    return resp({ ...(await configPub(db)), ...(await extrasLogado(db, "organizador")) });
  }
  if (rt("PUT", /^\/org\/video$/)) {
    await org();
    const b = await corpo(); const u = String(b.url || "").trim();
    if (u && !/^https:\/\/\S+$/.test(u)) throw new Erro(400, "Use um link que comece com https://");
    await setCfg(db, "video", u.slice(0, 500));
    return resp(await configPub(db));
  }
  if (rt("PUT", /^\/org\/aulas$/)) {
    await org();
    // Cada organizador manda so o que mudou: { aulas: { encontro1: { link: "..." } } }. O servidor junta campo a campo,
    // num unico comando SQL, entao duas pessoas editando aulas (ou campos) diferentes ao mesmo tempo nao se sobrescrevem.
    const b = await corpo(); const ent = b.aulas && typeof b.aulas === "object" ? b.aulas : {}; const patch = {};
    const u = (v) => { v = String(v == null ? "" : v).trim(); if (v && !/^https:\/\/\S+$/.test(v)) throw new Erro(400, "Use links que comecem com https://"); return v.slice(0, 500); };
    const hr = (v) => { v = String(v == null ? "" : v).trim(); if (v && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new Erro(400, "Horário inválido. Use o formato 19:00."); return v; };
    for (const k of AULAS) {
      const x = ent[k]; if (!x || typeof x !== "object") continue; const o = {};
      for (const campo of ["video", "apresentacao", "link"]) if (x[campo] !== undefined) o[campo] = u(x[campo]);
      for (const campo of ["inicio", "fim"]) if (x[campo] !== undefined) o[campo] = hr(x[campo]);
      if (x.data !== undefined) {
        const dt = String(x.data == null ? "" : x.data).trim();
        if (dt && (!/^\d{4}-\d{2}-\d{2}$/.test(dt) || isNaN(Date.parse(dt + "T12:00:00Z")))) throw new Erro(400, "Data inválida.");
        o.data = dt;
      }
      if (Object.keys(o).length) patch[k] = o;
    }
    if (Object.keys(patch).length) {
      const js = JSON.stringify(patch);
      await db.prepare("INSERT INTO config (chave, valor) VALUES ('aulas', ?1) ON CONFLICT(chave) DO UPDATE SET valor = json_patch(valor, ?1)").bind(js).run();
    }
    return resp({ ...(await configPub(db)), ...(await extrasLogado(db, "organizador")) });
  }
  if (rt("PUT", /^\/org\/grupo$/)) {
    await org();
    const b = await corpo(); const u = String(b.url || "").trim();
    if (u && !/^https:\/\/\S+$/.test(u)) throw new Erro(400, "Use um link que comece com https://");
    await setCfg(db, "grupo", u.slice(0, 500));
    return resp({ ...(await configPub(db)), ...(await extrasLogado(db, "organizador")) });
  }
  if (rt("PUT", /^\/org\/frases$/)) {
    await org();
    const b = await corpo(); const vistos = new Set();
    const lista = (Array.isArray(b.frases) ? b.frases : []).map((f) => String(f == null ? "" : f).replace(/\s+/g, " ").trim().slice(0, 110))
      .filter((f) => f && !vistos.has(f.toLowerCase()) && vistos.add(f.toLowerCase())).slice(0, 40);
    if (!lista.length) throw new Erro(400, "Deixe pelo menos uma frase.");
    if (Array.isArray(b.base)) { // a lista que a pessoa viu ao abrir: se mudou, outro organizador salvou antes e a gente avisa em vez de sobrescrever
      const base = JSON.stringify(b.base);
      try { await mutarCfg(db, "frases", FRASES_PADRAO, (atual) => { if (JSON.stringify(atual) !== base) throw Object.assign(new Erro(409, "Outra pessoa da equipe alterou as frases enquanto você editava."), { atual }); return lista; }); }
      catch (e) { if (e.atual) return resp({ erro: e.message, frases: e.atual }, 409); throw e; }
    } else await setCfg(db, "frases", lista);
    return resp(await configPub(db));
  }
  if (rt("PUT", /^\/org\/senha-turma$/)) {
    await org();
    const b = await corpo(); const sn = String(b.senha || "").trim();
    // o hash decide o login; o texto fica guardado so para o painel mostrar aos organizadores (senha compartilhada por desenho)
    const up = (k, v) => db.prepare("INSERT INTO config (chave, valor) VALUES (?1, ?2) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").bind(k, JSON.stringify(v));
    await db.batch([up("senha_turma", sn ? await hashSenha(sn) : ""), up("senha_turma_texto", sn)]); // uma transação: o hash e o texto mostrado nunca divergem
    return resp({ ...(await configPub(db)), senhaTexto: sn });
  }
  if (rt("GET", /^\/org\/senha-turma$/)) {
    await org();
    return resp({ senhaTexto: await getCfg(db, "senha_turma_texto", "") });
  }

  if (rt("GET", /^\/org\/export\.json$/)) {
    await org();
    const { js, ps } = await todasPessoas(db);
    return resp(ps.map((p) => pessoaPub(p, js[p.email])));
  }
  if (rt("GET", /^\/org\/export\.csv$/)) {
    await org();
    const ST = { "": "Não iniciada", "em andamento": "Em andamento", concluida: "Concluída" };
    const q = (v) => { v = String(v == null ? "" : v); if (/^[=+@\t\r]/.test(v) || /^-(?!\d+([.,]\d+)?$)/.test(v)) v = "'" + v; /* anti injeção de fórmula no Excel/Sheets */ return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const { js, ps } = await todasPessoas(db);
    const rows = [["nome", "email", "empresa", "cargo", "papel", "etapa", "status", "concluida_em", "bloco", "campo", "resposta"]];
    for (const p of ps) {
      const j = js[p.email] ? jornadaPub(js[p.email]) : { etapas: {} };
      for (const x of ETAPAS_DEF) {
        const e = j.etapas[x.key] || {}; const d = e.dados || {};
        const base = [p.nome, p.email, p.empresa, p.cargo, p.papel, x.title, ST[e.status || ""], e.concluidaEm || ""];
        if (!e.dados || !x.blocks.length) { rows.push(base.concat(["", "", ""])); continue; }
        for (const b of x.blocks) for (const f of b.fields) {
          let v = d[f.id]; if (Array.isArray(v)) v = v.filter(Boolean).join(" | ");
          rows.push(base.concat([b.n + ". " + b.title, f.label || b.title, v || ""]));
        }
      }
    }
    return new Response("﻿" + rows.map((r) => r.map(q).join(",")).join("\n"), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="trilha-ia-aroeira-respostas.csv"', "cache-control": "no-store", "x-robots-tag": "noindex" },
    });
  }

  throw new Erro(404, "Não encontrado.");
}

export async function onRequest(ctx) {
  const { request, env } = ctx;
  const url = new URL(request.url);
  const rota = url.pathname.replace(/^\/aroeira\/api/, "").replace(/\/+$/, "") || "/";
  try {
    // contra CSRF: escritas so com a origem do proprio site (o cookie tambem e SameSite=Lax)
    if (request.method !== "GET" && request.method !== "HEAD") {
      const o = request.headers.get("origin");
      if (o && o !== url.origin) throw new Erro(403, "Origem não permitida.");
    }
    return await rotear(ctx, request, env, request.method, rota, url);
  } catch (e) {
    if (e instanceof Erro) return resp({ erro: e.message }, e.status);
    console.error("aroeira api", e && e.stack || e);
    return resp({ erro: "Erro no servidor. Tente de novo em instantes." }, 500);
  }
}
