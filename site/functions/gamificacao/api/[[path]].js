// API da plataforma Copiloto crIAtivo (fredparreira.me/gamificacao). Pages Functions + D1 (binding GAME, banco copiloto-gamificacao;
// esquema em db/gamificacao-schema.sql). Uma rota so: /gamificacao/api/<qualquer coisa>.
// Duas camadas de permissao, checadas a cada chamada:
//   PLATAFORMA (usuarios.papel): dono (tudo) | admin (gestao da plataforma) | usuario (so os proprios cursos)
//   CURSO (matriculas.papel):    gestor (gere o curso) | instrutor (ve a turma) | aluno
// Senhas: PBKDF2-SHA256 com salt. Sessao: cookie HttpOnly, guardamos so o hash do token.

const COOKIE = "gm_sessao";
const SESSION_DAYS = 30;
const SENHA_MIN = 10; // senha pessoal (equipe, gestor, instrutor)
const SENHA_CURSO_MIN = 6; // senha de acesso de um curso (compartilhada pela turma)
const ITER = 100000; // maximo que o Workers aceita no PBKDF2
const MAX_IMPORT = 5000;
const STATUS_CURSO = ["rascunho", "ativo", "encerrado", "arquivado"];

const norm = (e) => String(e || "").trim().toLowerCase();
const agora = () => new Date().toISOString();
const emailValido = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 254;
const txt = (v, n = 200) => String(v == null ? "" : v).trim().slice(0, n);
const slugValido = (s) => /^[a-z0-9][a-z0-9-]{1,39}$/.test(s);
const slugDe = (nome) => String(nome || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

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
  if (!h || !String(h).startsWith("pbkdf2$")) return false;
  const [, salt, hash] = h.split("$");
  const a = await pbkdf2(s, unhex(salt)); const b = unhex(hash);
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ (b[i] || 0);
  return d === 0;
}
const sha = async (t) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
const tokenNovo = () => { const b = crypto.getRandomValues(new Uint8Array(32)); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const json = (v, d) => { try { return JSON.parse(v); } catch (e) { return d; } };

// ---------------------------------------------------------------- sessao
function lerCookie(request) {
  const m = (request.headers.get("cookie") || "").split(/;\s*/).find((p) => p.startsWith(COOKIE + "="));
  return m ? decodeURIComponent(m.slice(COOKIE.length + 1)) : null;
}
const cookieSessao = (token, expira) => `${COOKIE}=${encodeURIComponent(token)}; Path=/gamificacao; HttpOnly; Secure; SameSite=Lax; Expires=${expira.toUTCString()}`;
const cookieLimpo = `${COOKIE}=; Path=/gamificacao; HttpOnly; Secure; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;

async function sessao(db, request) {
  const t = lerCookie(request);
  if (!t) return null;
  const s = await db.prepare("SELECT * FROM sessoes WHERE token_hash = ?1").bind(await sha(t)).first();
  if (!s || s.expira_em < agora()) return null;
  const u = await db.prepare("SELECT id, email, nome, papel, ativo FROM usuarios WHERE id = ?1").bind(s.usuario_id).first();
  if (!u || !u.ativo) return null; // pausado ou removido perde o acesso na hora
  return { ...u, token: t };
}

// Limite de tentativas de login: 5 erros por e-mail+IP em 15 minutos (so erros contam), e 40 erros por IP.
const JANELA = 15 * 60e3, MAX_EMAIL = 5, MAX_IP = 40;
async function tentativas(db, ip, email) {
  const desde = Date.now() - JANELA;
  const [e, i] = await db.batch([
    db.prepare("SELECT COUNT(*) n, MIN(t) primeiro FROM rl WHERE ip = ?1 AND t >= ?2").bind(ip + "|" + email, desde),
    db.prepare("SELECT COUNT(*) n, MIN(t) primeiro FROM rl WHERE ip = ?1 AND t >= ?2").bind(ip, desde),
  ]);
  return { e: e.results[0], i: i.results[0] };
}
const minutos = (primeiro) => Math.max(1, Math.ceil((primeiro + JANELA - Date.now()) / 60e3));
async function bloqueio(db, ip, email) {
  const { e, i } = await tentativas(db, ip, email);
  if (e.n >= MAX_EMAIL) return `Você errou ${MAX_EMAIL} vezes. Tente de novo em ${minutos(e.primeiro)} min.`;
  if (i.n >= MAX_IP) return `Muitas tentativas erradas neste acesso. Tente de novo em ${minutos(i.primeiro)} min.`;
  return null;
}
async function falhaLogin(db, ip, email, msg) {
  const agoraMs = Date.now();
  await db.batch([
    db.prepare("DELETE FROM rl WHERE t < ?1").bind(agoraMs - JANELA),
    db.prepare("INSERT INTO rl (ip, t) VALUES (?1, ?2), (?3, ?2)").bind(ip + "|" + email, agoraMs, ip),
  ]);
  const { e } = await tentativas(db, ip, email);
  const rest = Math.max(0, MAX_EMAIL - e.n);
  const fim = rest === 0 ? ` Foram ${MAX_EMAIL} erros: tente de novo em ${minutos(e.primeiro)} min.` : ` Tentativa ${e.n} de ${MAX_EMAIL}: ${rest === 1 ? "resta 1 tentativa" : "restam " + rest + " tentativas"}.`;
  return new Erro(msg.status, msg.erro + fim);
}

// ---------------------------------------------------------------- consultas
const usuarioPorEmail = (db, email) => db.prepare("SELECT * FROM usuarios WHERE email = ?1").bind(email).first();
const cursoPorSlug = (db, slug) => db.prepare("SELECT * FROM cursos WHERE slug = ?1").bind(slug).first();
const ehEquipe = (u) => u.papel === "dono" || u.papel === "admin";
const cursoPub = (c, papel) => ({ slug: c.slug, nome: c.nome, descricao: c.descricao, status: c.status, papel });

// cursos que a pessoa enxerga na vitrine (aluno: so ativo/encerrado; gestor/instrutor: tambem rascunho; equipe da plataforma: todos menos arquivado)
async function cursosDe(db, u) {
  if (ehEquipe(u)) {
    const { results } = await db.prepare("SELECT * FROM cursos WHERE status != 'arquivado' ORDER BY nome").all();
    return results.map((c) => cursoPub(c, "plataforma"));
  }
  const { results } = await db.prepare(`SELECT c.*, m.papel AS mpapel FROM matriculas m JOIN cursos c ON c.id = m.curso_id
    WHERE m.usuario_id = ?1 AND m.status = 'ativo' AND c.status != 'arquivado' ORDER BY c.nome`).bind(u.id).all();
  return results.filter((c) => c.mpapel !== "aluno" || c.status === "ativo" || c.status === "encerrado").map((c) => cursoPub(c, c.mpapel));
}

// papel da pessoa em UM curso: "plataforma" (equipe), gestor, instrutor, aluno, ou null (sem acesso)
async function papelNoCurso(db, u, c) {
  if (ehEquipe(u)) return "plataforma";
  const m = await db.prepare("SELECT papel, status FROM matriculas WHERE curso_id = ?1 AND usuario_id = ?2").bind(c.id, u.id).first();
  if (!m || m.status !== "ativo" || c.status === "arquivado") return null;
  if (m.papel === "aluno" && c.status !== "ativo" && c.status !== "encerrado") return null;
  return m.papel;
}

const usuarioPub = (u) => ({ id: u.id, email: u.email, nome: u.nome, papel: u.papel });

// ---------------------------------------------------------------- rotas
async function rotear(ctx, request, env, metodo, rota, url) {
  const db = env.GAME;
  if (!db) throw new Erro(500, "Banco não configurado.");
  const corpo = async () => { try { return await request.json(); } catch (e) { return {}; } };
  let s = null;
  const auth = async () => { s = await sessao(db, request); if (!s) throw new Erro(401, "Entre de novo para continuar."); };
  const equipe = async () => { await auth(); if (!ehEquipe(s)) throw new Erro(403, "Só a equipe da plataforma acessa esta área."); };
  const dono = async () => { await auth(); if (s.papel !== "dono") throw new Erro(403, "Só o dono da plataforma faz isso."); };
  // gestor do curso ou equipe da plataforma
  const gestao = async (slug) => {
    await auth();
    const c = await cursoPorSlug(db, slug);
    if (!c) throw new Erro(404, "Curso não encontrado.");
    const p = await papelNoCurso(db, s, c);
    if (p !== "plataforma" && p !== "gestor") throw new Erro(403, "Só a gestão do curso acessa esta área.");
    return { c, p };
  };
  const rt = (m, re) => (metodo === m ? rota.match(re) : null);
  let m;

  if (rt("GET", /^\/saude$/)) return resp({ ok: true });

  // ---- informacoes minimas de um curso, para a tela de entrada (sem login)
  if ((m = rt("GET", /^\/cursos\/([a-z0-9-]+)\/publico$/))) {
    const c = await cursoPorSlug(db, m[1]);
    if (!c || c.status === "arquivado" || c.status === "rascunho") throw new Erro(404, "Curso não encontrado.");
    return resp({ slug: c.slug, nome: c.nome, descricao: c.descricao, status: c.status });
  }

  // ---- entrada
  if (rt("POST", /^\/login$/)) {
    const ip = request.headers.get("cf-connecting-ip") || "?";
    const b = await corpo();
    const email = norm(b.email); const senha = String(b.senha || ""); const slug = txt(b.curso, 60).toLowerCase();
    if (!emailValido(email)) throw new Erro(400, "Escreva um e-mail completo, como voce@empresa.com.br.");
    const bloq = await bloqueio(db, ip, email);
    if (bloq) throw new Erro(429, bloq);
    const falha = (status, erro) => falhaLogin(db, ip, email, { status, erro });
    const u = await usuarioPorEmail(db, email);
    if (!u) throw await falha(403, "Este e-mail não está cadastrado. Confira se é o da inscrição ou fale com a equipe.");
    if (!u.ativo) throw new Erro(403, "O seu acesso está pausado. Fale com a equipe.");
    const { results: mats } = await db.prepare(`SELECT m.papel AS mpapel, c.slug, c.acesso, c.status FROM matriculas m JOIN cursos c ON c.id = m.curso_id
      WHERE m.usuario_id = ?1 AND m.status = 'ativo' AND c.status != 'arquivado'`).bind(u.id).all();
    // equipe da plataforma, gestor e instrutor entram com senha pessoal; aluno entra com a senha do curso
    const staff = ehEquipe(u) || mats.some((x) => x.mpapel !== "aluno");
    if (staff) {
      if (!(await confere(senha, u.senha_hash))) throw await falha(401, "A senha não confere.");
    } else {
      const vis = mats.filter((x) => x.status === "ativo" || x.status === "encerrado");
      if (!vis.length) throw await falha(403, "Este e-mail não está em nenhum curso ativo. Fale com a equipe.");
      const alvo = slug ? vis.filter((x) => x.slug === slug) : vis;
      if (!alvo.length) throw await falha(403, "Este e-mail não está na lista deste curso. Confira se é o da inscrição ou fale com a equipe.");
      let ok = false;
      for (const x of alvo) {
        const ac = json(x.acesso, {});
        if (!ac.senha_hash || (await confere(senha.trim(), ac.senha_hash))) { ok = true; break; } // curso sem senha: a lista de e-mails e a unica barreira
      }
      if (!ok) throw await falha(401, "A senha não confere. Use a senha que a equipe enviou para o curso.");
    }
    await db.prepare("DELETE FROM rl WHERE ip = ?1").bind(ip + "|" + email).run(); // acertou: zera os erros deste e-mail neste IP
    const token = tokenNovo(); const expira = new Date(Date.now() + SESSION_DAYS * 864e5);
    await db.batch([
      db.prepare("UPDATE usuarios SET ultimo_acesso = ?1 WHERE id = ?2").bind(agora(), u.id),
      db.prepare("DELETE FROM sessoes WHERE expira_em < ?1").bind(agora()),
      db.prepare("INSERT INTO sessoes (token_hash, usuario_id, expira_em) VALUES (?1, ?2, ?3)").bind(await sha(token), u.id, expira.toISOString()),
    ]);
    const cursos = await cursosDe(db, u);
    return resp({ usuario: usuarioPub(u), cursos, destino: slug && cursos.some((c) => c.slug === slug) ? slug : null }, 200, { "set-cookie": cookieSessao(token, expira) });
  }
  if (rt("POST", /^\/logout$/)) {
    const t = lerCookie(request);
    if (t) await db.prepare("DELETE FROM sessoes WHERE token_hash = ?1").bind(await sha(t)).run();
    return resp({ ok: true }, 200, { "set-cookie": cookieLimpo });
  }
  if (rt("GET", /^\/me$/)) {
    await auth();
    return resp({ usuario: usuarioPub(s), cursos: await cursosDe(db, s) });
  }
  if (rt("POST", /^\/me\/senha$/)) {
    await auth();
    const u = await usuarioPorEmail(db, s.email); const { atual, nova } = await corpo();
    if (!u.senha_hash) throw new Erro(400, "Esta conta entra com a senha do curso, não tem senha pessoal.");
    if (!(await confere(String(atual || ""), u.senha_hash))) throw new Erro(401, "A senha atual não confere.");
    if (String(nova || "").length < SENHA_MIN) throw new Erro(400, `A nova senha precisa ter ${SENHA_MIN} caracteres ou mais.`);
    await db.batch([
      db.prepare("UPDATE usuarios SET senha_hash = ?1 WHERE id = ?2").bind(await hashSenha(nova), u.id),
      db.prepare("DELETE FROM sessoes WHERE usuario_id = ?1 AND token_hash != ?2").bind(u.id, await sha(s.token)),
    ]);
    return resp({ ok: true });
  }

  // ---- curso (visao de quem tem acesso)
  if ((m = rt("GET", /^\/cursos\/([a-z0-9-]+)$/))) {
    await auth();
    const c = await cursoPorSlug(db, m[1]);
    if (!c) throw new Erro(404, "Curso não encontrado.");
    const p = await papelNoCurso(db, s, c);
    if (!p) throw new Erro(403, "Você não tem acesso a este curso.");
    const out = { ...cursoPub(c, p), config: json(c.config, {}) };
    if (p === "plataforma" || p === "gestor") { const ac = json(c.acesso, {}); out.acesso = { modo: ac.modo || "lista_senha", temSenha: !!ac.senha_hash, senhaTexto: ac.senha_texto || "" }; }
    return resp(out);
  }
  if ((m = rt("PATCH", /^\/cursos\/([a-z0-9-]+)$/))) {
    const { c } = await gestao(m[1]);
    const b = await corpo(); const st = [];
    if (typeof b.nome === "string" && b.nome.trim()) st.push(db.prepare("UPDATE cursos SET nome = ?1 WHERE id = ?2").bind(txt(b.nome, 120), c.id));
    if (typeof b.descricao === "string") st.push(db.prepare("UPDATE cursos SET descricao = ?1 WHERE id = ?2").bind(txt(b.descricao, 600), c.id));
    if (b.status !== undefined) {
      if (!ehEquipe(s)) throw new Erro(403, "Só a equipe da plataforma muda o status do curso.");
      if (!STATUS_CURSO.includes(b.status)) throw new Erro(400, "Status inválido.");
      st.push(db.prepare("UPDATE cursos SET status = ?1 WHERE id = ?2").bind(b.status, c.id));
    }
    if (st.length) await db.batch(st);
    return resp({ ok: true });
  }
  if ((m = rt("PUT", /^\/cursos\/([a-z0-9-]+)\/acesso$/))) {
    const { c } = await gestao(m[1]);
    const b = await corpo(); const senha = String(b.senha || "").trim();
    if (senha && senha.length < SENHA_CURSO_MIN) throw new Erro(400, `A senha do curso precisa ter ${SENHA_CURSO_MIN} caracteres ou mais.`);
    const ac = json(c.acesso, {});
    ac.modo = ac.modo || "lista_senha";
    ac.senha_hash = senha ? await hashSenha(senha) : ""; // o hash decide o login; o texto fica so para a gestao mostrar e compartilhar com a turma
    ac.senha_texto = senha;
    await db.prepare("UPDATE cursos SET acesso = ?1 WHERE id = ?2").bind(JSON.stringify(ac), c.id).run();
    return resp({ ok: true, temSenha: !!senha, senhaTexto: senha });
  }

  // ---- pessoas do curso
  if ((m = rt("GET", /^\/cursos\/([a-z0-9-]+)\/pessoas$/))) {
    await auth();
    const c = await cursoPorSlug(db, m[1]);
    if (!c) throw new Erro(404, "Curso não encontrado.");
    const p = await papelNoCurso(db, s, c);
    if (!["plataforma", "gestor", "instrutor"].includes(p || "")) throw new Erro(403, "Só a gestão do curso vê a turma.");
    const { results } = await db.prepare(`SELECT u.id, u.email, u.nome, u.empresa, u.cargo, u.whatsapp, u.ativo, u.ultimo_acesso, m.papel, m.status, m.entrou_em, m.via,
        (SELECT COUNT(*) FROM matriculas x JOIN cursos cx ON cx.id = x.curso_id WHERE x.usuario_id = u.id AND cx.status != 'arquivado') AS cursos
      FROM matriculas m JOIN usuarios u ON u.id = m.usuario_id WHERE m.curso_id = ?1 ORDER BY m.papel, u.nome, u.email`).bind(c.id).all();
    return resp(results.map((r) => ({ id: r.id, email: r.email, nome: r.nome, empresa: r.empresa, cargo: r.cargo, whatsapp: r.whatsapp, conta: !!r.ativo, ultimoAcesso: r.ultimo_acesso,
      papel: r.papel, status: r.status, entrouEm: r.entrou_em, via: r.via, ...(p === "plataforma" ? { cursos: r.cursos } : {}) })));
  }
  if ((m = rt("POST", /^\/cursos\/([a-z0-9-]+)\/pessoas$/))) {
    const { c } = await gestao(m[1]);
    const b = await corpo();
    const lista = Array.isArray(b.pessoas) ? b.pessoas : [];
    if (lista.length > MAX_IMPORT) throw new Erro(400, `Planilha grande demais: máximo de ${MAX_IMPORT.toLocaleString("pt-BR")} linhas.`);
    const existentes = new Set((await db.prepare("SELECT email FROM usuarios").all()).results.map((r) => r.email));
    const noCurso = new Set((await db.prepare("SELECT u.email FROM matriculas m JOIN usuarios u ON u.id = m.usuario_id WHERE m.curso_id = ?1").bind(c.id).all()).results.map((r) => r.email));
    const stmts = []; const vistos = new Set(); let novosUsuarios = 0, novasMatriculas = 0, jaNoCurso = 0, ignoradas = 0;
    const t = agora();
    for (const x of lista) {
      const email = norm(x && x.email);
      if (!emailValido(email) || vistos.has(email)) { ignoradas++; continue; }
      vistos.add(email);
      const extra = {};
      for (const [k, v] of Object.entries((x && x.extra) || {}).slice(0, 40)) extra[txt(k, 80)] = txt(v, 500);
      // pessoa que ja existe na plataforma so tem os campos VAZIOS preenchidos: a importacao de um curso nao sobrescreve o cadastro vindo de outro
      stmts.push(db.prepare(
        `INSERT INTO usuarios (id, email, nome, empresa, cargo, whatsapp, extra, criado_em) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT(email) DO UPDATE SET nome = CASE WHEN nome = '' THEN ?3 ELSE nome END, empresa = CASE WHEN empresa = '' THEN ?4 ELSE empresa END,
           cargo = CASE WHEN cargo = '' THEN ?5 ELSE cargo END, whatsapp = CASE WHEN whatsapp = '' THEN ?6 ELSE whatsapp END, extra = json_patch(?7, extra)`)
        .bind(crypto.randomUUID(), email, txt(x.nome), txt(x.empresa), txt(x.cargo), txt(x.whatsapp || x.telefone, 40), JSON.stringify(extra), t));
      stmts.push(db.prepare("INSERT OR IGNORE INTO matriculas (curso_id, usuario_id, papel, status, entrou_em, via) SELECT ?1, id, 'aluno', 'ativo', ?2, 'importacao' FROM usuarios WHERE email = ?3").bind(c.id, t, email));
      if (!existentes.has(email)) novosUsuarios++;
      if (noCurso.has(email)) jaNoCurso++; else novasMatriculas++;
    }
    for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
    return resp({ importadas: vistos.size, novosUsuarios, novasMatriculas, jaNoCurso, ignoradas });
  }
  if ((m = rt("PATCH", /^\/cursos\/([a-z0-9-]+)\/pessoas\/([A-Za-z0-9-]+)$/))) {
    const { c, p } = await gestao(m[1]);
    const mat = await db.prepare("SELECT m.papel, u.id, u.senha_hash, u.papel AS upapel FROM matriculas m JOIN usuarios u ON u.id = m.usuario_id WHERE m.curso_id = ?1 AND u.id = ?2").bind(c.id, m[2]).first();
    if (!mat) throw new Erro(404, "Pessoa não encontrada neste curso.");
    const b = await corpo(); const st = [];
    if (b.status !== undefined) {
      if (!["ativo", "pausado"].includes(b.status)) throw new Erro(400, "Status inválido.");
      if (mat.id === s.id) throw new Erro(400, "Você não pode pausar a si mesmo.");
      st.push(db.prepare("UPDATE matriculas SET status = ?1 WHERE curso_id = ?2 AND usuario_id = ?3").bind(b.status, c.id, mat.id));
      if (b.status === "pausado") st.push(db.prepare("DELETE FROM sessoes WHERE usuario_id = ?1").bind(mat.id));
    }
    if (b.papel !== undefined) {
      if (p !== "plataforma") throw new Erro(403, "Só a equipe da plataforma define instrutor e gestor.");
      if (!["aluno", "instrutor", "gestor"].includes(b.papel)) throw new Erro(400, "Papel inválido.");
      if (mat.id === s.id) throw new Erro(400, "Você não pode mudar o seu próprio papel.");
      if (b.papel !== "aluno" && !mat.senha_hash) { // quem gere ou instrui entra com senha pessoal
        const senha = String(b.senha || "");
        if (senha.length < SENHA_MIN) throw new Erro(400, `Para ser ${b.papel}, defina uma senha pessoal de ${SENHA_MIN} caracteres ou mais.`);
        st.push(db.prepare("UPDATE usuarios SET senha_hash = ?1 WHERE id = ?2").bind(await hashSenha(senha), mat.id));
      }
      st.push(db.prepare("UPDATE matriculas SET papel = ?1 WHERE curso_id = ?2 AND usuario_id = ?3").bind(b.papel, c.id, mat.id));
    }
    for (const campo of ["nome", "empresa", "cargo", "whatsapp"]) if (typeof b[campo] === "string") st.push(db.prepare(`UPDATE usuarios SET ${campo} = ?1 WHERE id = ?2`).bind(b[campo].trim().slice(0, 200), mat.id));
    if (st.length) await db.batch(st);
    return resp({ ok: true });
  }
  if ((m = rt("DELETE", /^\/cursos\/([a-z0-9-]+)\/pessoas\/([A-Za-z0-9-]+)$/))) {
    const { c } = await gestao(m[1]);
    if (m[2] === s.id) throw new Erro(400, "Você não pode remover a si mesmo do curso.");
    const r = await db.prepare("DELETE FROM matriculas WHERE curso_id = ?1 AND usuario_id = ?2").bind(c.id, m[2]).run();
    if (!r.meta.changes) throw new Erro(404, "Pessoa não encontrada neste curso.");
    return resp({ ok: true }); // a conta da pessoa continua na plataforma e em outros cursos
  }

  // ---- plataforma (equipe)
  if (rt("GET", /^\/plataforma\/cursos$/)) {
    await equipe();
    const { results } = await db.prepare(`SELECT c.*,
        (SELECT COUNT(*) FROM matriculas m WHERE m.curso_id = c.id AND m.papel = 'aluno') AS alunos,
        (SELECT COUNT(*) FROM matriculas m WHERE m.curso_id = c.id AND m.papel != 'aluno') AS equipe
      FROM cursos c ORDER BY CASE c.status WHEN 'ativo' THEN 0 WHEN 'rascunho' THEN 1 WHEN 'encerrado' THEN 2 ELSE 3 END, c.nome`).all();
    return resp(results.map((c) => ({ ...cursoPub(c, "plataforma"), alunos: c.alunos, equipe: c.equipe, duplicadoDe: c.duplicado_de, criadoEm: c.criado_em, temSenha: !!json(c.acesso, {}).senha_hash })));
  }
  if (rt("POST", /^\/plataforma\/cursos$/)) {
    await equipe();
    const b = await corpo();
    const nome = txt(b.nome, 120);
    if (!nome) throw new Erro(400, "Dê um nome ao curso.");
    const slug = txt(b.slug || slugDe(nome), 40).toLowerCase();
    if (!slugValido(slug)) throw new Erro(400, "O endereço do curso deve ter de 2 a 40 letras minúsculas, números ou hífen.");
    if (["api", "c", "painel", "plataforma", "assets", "css", "js", "vendor"].includes(slug)) throw new Erro(400, "Este endereço é reservado. Escolha outro.");
    if (await cursoPorSlug(db, slug)) throw new Erro(409, "Já existe um curso com este endereço.");
    const id = crypto.randomUUID(); const t = agora(); let config = "{}"; let origem = null;
    if (b.duplicarDe) {
      const o = await cursoPorSlug(db, String(b.duplicarDe));
      if (!o) throw new Erro(404, "O curso de origem não existe.");
      config = o.config; origem = o.slug; // copia a estrutura (modulos, conteudo, regras). Nao copia pessoas nem a senha de acesso
    }
    const stmts = [db.prepare("INSERT INTO cursos (id, slug, nome, descricao, status, acesso, config, duplicado_de, criado_em) VALUES (?1, ?2, ?3, ?4, 'rascunho', ?5, ?6, ?7, ?8)")
      .bind(id, slug, nome, txt(b.descricao, 600), JSON.stringify({ modo: "lista_senha", senha_hash: "", senha_texto: "" }), config, origem, t)];
    if (b.duplicarDe && b.copiarEquipe !== false) {
      stmts.push(db.prepare(`INSERT OR IGNORE INTO matriculas (curso_id, usuario_id, papel, status, entrou_em, via)
        SELECT ?1, m.usuario_id, m.papel, 'ativo', ?2, 'duplicacao' FROM matriculas m JOIN cursos o ON o.id = m.curso_id WHERE o.slug = ?3 AND m.papel != 'aluno'`).bind(id, t, origem));
    }
    await db.batch(stmts);
    return resp({ ok: true, slug }, 201);
  }
  if (rt("GET", /^\/plataforma\/usuarios$/)) {
    await equipe();
    const { results: us } = await db.prepare("SELECT id, email, nome, empresa, cargo, whatsapp, papel, ativo, criado_em, ultimo_acesso FROM usuarios ORDER BY nome, email").all();
    const { results: ms } = await db.prepare(`SELECT m.usuario_id, m.papel, m.status, c.slug, c.nome FROM matriculas m JOIN cursos c ON c.id = m.curso_id WHERE c.status != 'arquivado' ORDER BY c.nome`).all();
    const por = {};
    for (const x of ms) (por[x.usuario_id] = por[x.usuario_id] || []).push({ slug: x.slug, nome: x.nome, papel: x.papel, status: x.status });
    return resp(us.map((u) => ({ id: u.id, email: u.email, nome: u.nome, empresa: u.empresa, cargo: u.cargo, whatsapp: u.whatsapp, papel: u.papel, ativo: !!u.ativo, criadoEm: u.criado_em, ultimoAcesso: u.ultimo_acesso, cursos: por[u.id] || [] })));
  }
  if ((m = rt("PATCH", /^\/plataforma\/usuarios\/([A-Za-z0-9-]+)$/))) {
    await equipe();
    const u = await db.prepare("SELECT * FROM usuarios WHERE id = ?1").bind(m[1]).first();
    if (!u) throw new Erro(404, "Usuário não encontrado.");
    const b = await corpo(); const st = [];
    if (b.ativo !== undefined) {
      if (u.id === s.id) throw new Erro(400, "Você não pode pausar a si mesmo.");
      if (u.papel === "dono") throw new Erro(403, "O dono da plataforma não pode ser pausado.");
      st.push(db.prepare("UPDATE usuarios SET ativo = ?1 WHERE id = ?2").bind(b.ativo ? 1 : 0, u.id));
      if (!b.ativo) st.push(db.prepare("DELETE FROM sessoes WHERE usuario_id = ?1").bind(u.id));
    }
    if (b.papel !== undefined) {
      await dono(); // so o dono promove ou rebaixa a equipe da plataforma
      if (!["admin", "usuario"].includes(b.papel)) throw new Erro(400, "Papel inválido.");
      if (u.papel === "dono" || u.id === s.id) throw new Erro(403, "O papel do dono não muda.");
      if (b.papel === "admin" && !u.senha_hash) {
        const senha = String(b.senha || "");
        if (senha.length < SENHA_MIN) throw new Erro(400, `Para ser admin, defina uma senha pessoal de ${SENHA_MIN} caracteres ou mais.`);
        st.push(db.prepare("UPDATE usuarios SET senha_hash = ?1 WHERE id = ?2").bind(await hashSenha(senha), u.id));
      }
      st.push(db.prepare("UPDATE usuarios SET papel = ?1 WHERE id = ?2").bind(b.papel, u.id));
      st.push(db.prepare("DELETE FROM sessoes WHERE usuario_id = ?1 AND token_hash != ?2").bind(u.id, await sha(s.token)));
    }
    for (const campo of ["nome", "empresa", "cargo", "whatsapp"]) if (typeof b[campo] === "string") st.push(db.prepare(`UPDATE usuarios SET ${campo} = ?1 WHERE id = ?2`).bind(b[campo].trim().slice(0, 200), u.id));
    if (st.length) await db.batch(st);
    return resp({ ok: true });
  }
  if (rt("POST", /^\/plataforma\/equipe$/)) { // cria um admin da plataforma (ou promove alguem que ja existe)
    await dono();
    const b = await corpo(); const email = norm(b.email); const senha = String(b.senha || "");
    if (!emailValido(email)) throw new Erro(400, "Escreva um e-mail completo.");
    if (senha.length < SENHA_MIN) throw new Erro(400, `A senha provisória precisa ter ${SENHA_MIN} caracteres ou mais.`);
    const existente = await usuarioPorEmail(db, email);
    if (existente && existente.papel === "dono") throw new Erro(400, "Este e-mail é do dono da plataforma.");
    const h = await hashSenha(senha);
    await db.batch([
      db.prepare(`INSERT INTO usuarios (id, email, nome, papel, senha_hash, criado_em) VALUES (?1, ?2, ?3, 'admin', ?4, ?5)
                  ON CONFLICT(email) DO UPDATE SET papel = 'admin', senha_hash = ?4, ativo = 1, nome = CASE WHEN ?3 != '' THEN ?3 ELSE nome END`).bind(crypto.randomUUID(), email, txt(b.nome), h, agora()),
      db.prepare("DELETE FROM sessoes WHERE usuario_id = (SELECT id FROM usuarios WHERE email = ?1)").bind(email),
    ]);
    return resp({ ok: true });
  }

  throw new Erro(404, "Não encontrado.");
}

export async function onRequest(ctx) {
  const { request, env } = ctx;
  const url = new URL(request.url);
  const rota = url.pathname.replace(/^\/gamificacao\/api/, "").replace(/\/+$/, "") || "/";
  try {
    // contra CSRF: escritas so com a origem do proprio site (o cookie tambem e SameSite=Lax)
    if (request.method !== "GET" && request.method !== "HEAD") {
      const o = request.headers.get("origin");
      if (o && o !== url.origin) throw new Erro(403, "Origem não permitida.");
    }
    return await rotear(ctx, request, env, request.method, rota, url);
  } catch (e) {
    if (e instanceof Erro) return resp({ erro: e.message }, e.status);
    console.error("gamificacao api", e && e.stack || e);
    return resp({ erro: "Erro no servidor. Tente de novo em instantes." }, 500);
  }
}
