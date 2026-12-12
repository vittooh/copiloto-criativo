// POST /api/cides/inscrever : recebe a inscricao. Valida tudo no servidor (o navegador e so conforto).
import { json, lerCfg, estaAberta, criaInscricao, limite, digits, espelha } from "../../lib/cides.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const txt = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);

export async function onRequestPost({ request, env, waitUntil }) {
  let b;
  try { b = await request.json(); } catch (e) { return json({ ok: false, erro: "Requisição inválida." }, 400); }
  if (b.site) return json({ ok: true, status: "confirmada" }); // honeypot: bot acha que passou, nada e gravado

  const ip = request.headers.get("cf-connecting-ip") || "x";
  const [liberado, cfg] = await Promise.all([limite(env, "ins", ip, 40, 3600), lerCfg(env)]);
  if (!liberado) return json({ ok: false, erro: "Muitas tentativas deste endereço. Tente de novo mais tarde." }, 429);
  if (!estaAberta(cfg.config)) return json({ ok: false, erro: "As inscrições estão encerradas." });

  const entrada = b.respostas && typeof b.respostas === "object" ? b.respostas : {};
  const respostas = {};
  for (const p of cfg.perguntas.filter((q) => q.ativa)) {
    let v = txt(entrada[p.id], p.tipo === "texto_longo" ? 1000 : p.tipo.startsWith("multipla") ? 600 : 200);
    if (p.tipo === "email") v = v.toLowerCase();
    if (p.tipo === "telefone") { const d = digits(v); if (v && (d.length < 10 || d.length > 11)) return json({ ok: false, erro: "Informe o WhatsApp com DDD." }); }
    if (p.tipo === "email" && v && !EMAIL.test(v)) return json({ ok: false, erro: "Informe um e-mail válido." });
    if (p.obrigatoria && !v) return json({ ok: false, erro: `Preencha: ${p.rotulo}` });
    respostas[p.id] = v;
  }

  const cid = cfg.cidades.find((c) => c.ativa && c.nome === respostas.cidade);
  if (!cid) return json({ ok: false, erro: "Selecione um município da lista." });

  const id = Date.now() + "-" + Math.random().toString(36).slice(2, 7);
  const r = await criaInscricao(env, { id, data: new Date().toISOString(), cidade: cid.nome, vagas: cid.vagas, email: respostas.email || "", tel: digits(respostas.whatsapp), respostas });
  if (r.duplicada) return json({ ok: false, erro: "Já existe uma inscrição com este e-mail ou WhatsApp. Para alterações, entre em contato com o CIDES." });
  waitUntil(espelha(env, [id])); // copia na planilha em segundo plano; a resposta ao visitante nao espera o Google
  return json({ ok: true, status: r.status });
}
