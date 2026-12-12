// POST /api/aciub-ia/admin : leitura do painel do IMIA Executivo (ACIUB). Exige sessao (functions/lib/aciub-acesso.js):
//   admin   = usuarios CIDES_USERS (mesmo login do painel do IA no CIDES)
//   leitura = usuarios ACIUB_LEITURA (02/12/2026): so visualiza; dados pessoais so de quem aceitou a politica 2026-12-02
//   {acao:"eu"}             -> {papel, usuario}
//   {acao:"lista"}          -> todas as sessoes (retrato)
//   {acao:"eventos", sid}   -> log completo de uma sessao
//   {acao:"todos_eventos"}  -> log completo de todas (exportar CSV)
//   {acao:"relatorio"}      -> respostas anonimas (sem nome/WhatsApp/empresa) + funil por rodada, para o relatorio vivo
//   {acao:"apagar", sid}    -> exclui a visita e o log (pedido do titular)            [so admin]
//   {acao:"apagar_varios", sids:[...]} -> exclui varias visitas e os logs (ate 500)   [so admin]
import { json } from "../../lib/cides.js";
import { quemAcessa, mascaraSessao, mascaraEvento, autorizouAciub } from "../../lib/aciub-acesso.js";

// Rodada de cada visita. Coleta do evento = respostas do dia 17/11/2026 (horario de Brasilia) na pagina antiga.
const COLETA_INI = "2026-11-17T03:00:00", COLETA_FIM = "2026-11-18T03:00:00";
const PREFIXO_CONTINUA = "ACIUB rodada contínua";
function rodada(s, evento) {
  if (evento) {
    if (evento.indexOf(PREFIXO_CONTINUA) === 0) return "continua";
    if (evento === "ACIUB 17/11/2026" && s.criado >= COLETA_INI && s.criado < COLETA_FIM) return "coleta";
    return "outras";
  }
  let n = 0; try { const a = JSON.parse(s.respostas); n = Array.isArray(a) ? a.length : 0; } catch (e) {}
  if (n >= 12 || s.politica === "2026-12-02") return "continua";
  if (s.criado >= COLETA_INI && s.criado < COLETA_FIM) return "coleta";
  return "outras";
}

export async function onRequestPost({ request, env }) {
  if (!/application\/json/i.test(request.headers.get("content-type") || "")) return json({ erro: "tipo" }, 415);
  let b; try { b = await request.json(); } catch (e) { return json({ erro: "json" }, 400); }
  const quem = await quemAcessa(env, request);
  if (!quem) return json({ erro: "sessao" }, 401);
  const leitura = quem.papel === "leitura";
  const db = env.ACIUB;
  if (b.acao === "eu") return json(quem);
  if (b.acao === "lista") {
    const r = await db.prepare("SELECT * FROM sessoes ORDER BY atualizado DESC LIMIT 5000").all();
    const sessoes = leitura ? r.results.map(mascaraSessao) : r.results;
    return json({ sessoes, agora: new Date().toISOString(), papel: quem.papel });
  }
  if (b.acao === "eventos") {
    const sid = String(b.sid || "").slice(0, 32);
    const r = await db.prepare("SELECT id, ts, recebido, tipo, dados FROM eventos WHERE sid = ?1 ORDER BY id").bind(sid).all();
    if (!leitura) return json({ eventos: r.results });
    const s = await db.prepare("SELECT politica FROM sessoes WHERE sid = ?1").bind(sid).first();
    return json({ eventos: autorizouAciub(s) ? r.results : r.results.map(mascaraEvento) });
  }
  if (b.acao === "todos_eventos") {
    const r = await db.prepare("SELECT id, sid, ts, recebido, tipo, dados FROM eventos ORDER BY id LIMIT 100000").all();
    if (!leitura) return json({ eventos: r.results });
    const ok = new Set((await db.prepare("SELECT sid FROM sessoes WHERE politica = '2026-12-02'").all()).results.map((x) => x.sid));
    return json({ eventos: r.results.map((e) => (ok.has(e.sid) ? e : mascaraEvento(e))) });
  }
  if (b.acao === "relatorio") {
    // anonimo para os dois papeis: so rodada, data, perfil da empresa, itens e indice
    const r = await db.prepare("SELECT sid, criado, etapa, respostas, politica, indice, resultado, enviado, porte, setor, origem_link, evento FROM sessoes LIMIT 5000").all();
    const funil = {};
    const respostas = [];
    for (const s of r.results) {
      let res = null; try { res = s.resultado ? JSON.parse(s.resultado) : null; } catch (e) {}
      const rd = rodada(s, s.evento || (res && res.evento) || "");
      const f = funil[rd] || (funil[rd] = { abriram: 0, comecaram: 0, terminaram: 0, contato: 0 });
      f.abriram++;
      if (s.etapa && s.etapa !== "intro") f.comecaram++;
      if (typeof s.indice === "number") f.terminaram++;
      if (s.enviado) f.contato++;
      if (typeof s.indice !== "number" || !res || !res.itens) continue;
      respostas.push({ r: rd, d: String(s.criado).slice(0, 10), x: s.indice, i: res.itens,
        p: s.porte || res.porte || "", s: s.setor || res.setor || "", o: s.origem_link || res.origem || "" });
    }
    return json({ respostas, funil, agora: new Date().toISOString() });
  }
  if (b.acao === "apagar" || b.acao === "apagar_varios") {
    if (leitura) return json({ erro: "Este acesso é só de visualização." }, 403);
  }
  if (b.acao === "apagar") {
    // direito de eliminacao (LGPD art. 18, VI): apaga a visita e todo o log dela
    const sid = String(b.sid || "").slice(0, 32);
    if (!sid) return json({ erro: "sid" }, 400);
    await db.batch([db.prepare("DELETE FROM eventos WHERE sid = ?1").bind(sid), db.prepare("DELETE FROM sessoes WHERE sid = ?1").bind(sid)]);
    return json({ ok: true });
  }
  if (b.acao === "apagar_varios") {
    // 20/11/2026: excluir varias visitas de uma vez (linhas de teste), mesmo efeito do "apagar" para cada sid
    const sids = [...new Set((Array.isArray(b.sids) ? b.sids : []).map((s) => String(s || "").slice(0, 32)).filter((s) => /^[a-z0-9]{8,32}$/.test(s)))];
    if (!sids.length || sids.length > 500) return json({ erro: "sids" }, 400);
    const st = [];
    for (const sid of sids) st.push(db.prepare("DELETE FROM eventos WHERE sid = ?1").bind(sid), db.prepare("DELETE FROM sessoes WHERE sid = ?1").bind(sid));
    const r = await db.batch(st);
    const apagadas = r.filter((x, i) => i % 2 === 1).reduce((n, x) => n + ((x.meta && x.meta.changes) || 0), 0);
    return json({ ok: true, apagadas });
  }
  return json({ erro: "acao" }, 400);
}
