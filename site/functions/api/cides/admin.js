// POST /api/cides/admin : API do painel interno. Tudo, menos "login", exige o cookie de sessao.
//   login {usuario, senha}   -> grava cookie HttpOnly
//   logout
//   estado                   -> {cfg, inscricoes}
//   salvarCfg {cfg}          -> {cfg}
//   status {id, status}      -> muda confirmada/espera/cancelada
//   exportar {de}            -> pagina de registros completos (CSV montado no navegador)
import { json, lerCfg, limpaCfg, salvaCfg, listaInscricoes, limite, espelha, planilhaConfigurada, pendentesPlanilha, credenciaisConferem, criaSessao, sessaoValida, cookieSessao, cookieLimpo, painelConfigurado } from "../../lib/cides.js";

export async function onRequestPost({ request, env, waitUntil }) {
  // o painel so fala JSON; isso, mais SameSite=Strict, barra formulario de outro site (CSRF)
  if (!/application\/json/i.test(request.headers.get("content-type") || "")) return json({ erro: "tipo" }, 415);
  let b;
  try { b = await request.json(); } catch (e) { return json({ erro: "json" }, 400); }
  if (!painelConfigurado(env)) return json({ erro: "Painel sem usuário e senha configurados." }, 500);
  const ip = request.headers.get("cf-connecting-ip") || "x";

  if (b.acao === "login") {
    if (!(await limite(env, "login", ip, 8, 900))) return json({ erro: "Muitas tentativas. Espere 15 minutos." }, 429);
    const quem = await credenciaisConferem(env, String(b.usuario || ""), String(b.senha || ""));
    if (!quem) return json({ erro: "Usuário ou senha incorretos." }, 401);
    return json({ ok: true }, 200, { "set-cookie": cookieSessao(await criaSessao(env, quem)) });
  }
  if (b.acao === "logout") return json({ ok: true }, 200, { "set-cookie": cookieLimpo });

  if (!(await sessaoValida(env, request))) return json({ erro: "sessao" }, 401);

  if (b.acao === "estado") {
    return json({ cfg: await lerCfg(env), inscricoes: await listaInscricoes(env), planilha: { configurada: planilhaConfigurada(env), pendentes: await pendentesPlanilha(env) } });
  }
  if (b.acao === "planilha") {
    return json({ configurada: planilhaConfigurada(env), pendentes: await pendentesPlanilha(env) });
  }
  if (b.acao === "reenviarPlanilha") {
    if (!planilhaConfigurada(env)) return json({ erro: "A planilha Google não está configurada." }, 400);
    const { results } = await env.DB.prepare("SELECT id FROM inscricoes WHERE espelhado = 0 ORDER BY data LIMIT 100").all();
    const enviados = await espelha(env, results.map((r) => r.id));
    return json({ ok: true, enviados, pendentes: await pendentesPlanilha(env) });
  }
  if (b.acao === "salvarCfg") {
    const cfg = limpaCfg(b.cfg || {});
    await salvaCfg(env, cfg);
    return json({ cfg });
  }
  if (b.acao === "status") {
    const id = String(b.id || "").replace(/[^0-9a-z-]/g, "");
    const novo = b.status;
    if (!id || !["confirmada", "espera", "cancelada"].includes(novo)) return json({ erro: "dados" }, 400);
    const r = await env.DB.prepare("UPDATE inscricoes SET status = ?1, espelhado = 0 WHERE id = ?2").bind(novo, id).run();
    if (!r.meta.changes) return json({ erro: "Inscrição não encontrada." }, 404);
    waitUntil(espelha(env, [id]));
    return json({ ok: true, status: novo });
  }
  if (b.acao === "reativar") {
    // volta como confirmada se o municipio tem vaga, senao como espera (decidido no proprio UPDATE)
    const id = String(b.id || "").replace(/[^0-9a-z-]/g, "");
    const cfg = await lerCfg(env);
    const reg = await env.DB.prepare("SELECT cidade FROM inscricoes WHERE id = ?1").bind(id).first();
    if (!reg) return json({ erro: "Inscrição não encontrada." }, 404);
    const vagas = (cfg.cidades.find((c) => c.nome === reg.cidade) || { vagas: 0 }).vagas;
    await env.DB.prepare(
      "UPDATE inscricoes SET espelhado = 0, status = CASE WHEN (SELECT COUNT(*) FROM inscricoes WHERE cidade = ?1 AND status = 'confirmada') < ?2 THEN 'confirmada' ELSE 'espera' END WHERE id = ?3"
    ).bind(reg.cidade, vagas, id).run();
    const novo = await env.DB.prepare("SELECT status FROM inscricoes WHERE id = ?1").bind(id).first();
    waitUntil(espelha(env, [id]));
    return json({ ok: true, status: novo.status });
  }
  if (b.acao === "exportar") {
    // uma consulta traz tudo, com os textos inteiros; "proximo: null" mantem o contrato com o painel
    return json({ regs: await listaInscricoes(env), proximo: null });
  }
  return json({ erro: "acao" }, 400);
}
