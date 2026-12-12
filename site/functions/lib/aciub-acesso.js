// Acesso ao painel do IMIA ACIUB (/aciub-ia/painel). Dois papeis:
//   admin   -> usuarios do segredo CIDES_USERS (mesmo login de sempre, cookie cides_sess, vale tambem no CIDES e na FACOM)
//   leitura -> usuarios do segredo ACIUB_LEITURA = JSON {"usuario":"senha"} (cookie aciub_leit; SO vale no painel da ACIUB,
//              nunca nos paineis do CIDES/FACOM; so visualiza, nao exclui nada)
// LGPD (02/12/2026): quem tem papel leitura (a ACIUB) so ve nome/WhatsApp/empresa de quem aceitou a politica 2026-12-02,
// que inclui a ACIUB. Quem respondeu antes (politica 2026-11-15) aparece anonimo para esse papel.
// Nao exporta onRequest*, entao nao vira rota.
import { credenciaisConferem, criaSessao, sessaoValida, cookieSessao, cookieLimpo } from "./cides.js";

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function hmac(chave, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(chave + "|aciub-leitura-v1"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}
function igual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function leitores(env) {
  try {
    const o = JSON.parse(env.ACIUB_LEITURA || "{}");
    const m = {};
    for (const [u, s] of Object.entries(o)) if (/^[a-z0-9_-]{1,40}$/.test(u.toLowerCase()) && typeof s === "string" && s) m[u.toLowerCase()] = s;
    return m;
  } catch (e) { return {}; }
}
async function leituraConfere(env, usuario, senha) {
  const m = leitores(env);
  const u = String(usuario).trim().toLowerCase();
  const esperada = Object.prototype.hasOwnProperty.call(m, u) ? m[u] : null;
  const k = env.ACIUB_LEITURA || "";
  const a = await hmac(k, "cmp:" + u + "\u0000" + senha);
  const b = await hmac(k, "cmp:" + u + "\u0000" + (esperada == null ? "\u0001sem-usuario" : esperada));
  return igual(a, b) && esperada != null ? u : null;
}
async function criaSessaoLeitura(env, usuario, horas = 12) {
  const exp = Date.now() + horas * 3600000;
  return exp + "." + usuario + "." + (await hmac((env.ACIUB_LEITURA || "") + leitores(env)[usuario], "sess:" + exp + ":" + usuario));
}
async function sessaoLeitura(env, request) {
  const m = /(?:^|;\s*)aciub_leit=([^;]+)/.exec(request.headers.get("cookie") || "");
  if (!m) return null;
  const [exp, usuario, sig] = decodeURIComponent(m[1]).split(".");
  if (!exp || !usuario || !sig || Number(exp) < Date.now()) return null;
  const senha = leitores(env)[usuario];
  if (!senha) return null;
  return igual(sig, await hmac((env.ACIUB_LEITURA || "") + senha, "sess:" + exp + ":" + usuario)) ? usuario : null;
}
const cookieLeitura = (valor, horas = 12) =>
  `aciub_leit=${encodeURIComponent(valor)}; Path=/; Max-Age=${horas * 3600}; HttpOnly; Secure; SameSite=Strict`;
const cookieLeituraLimpo = "aciub_leit=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict";

// Quem esta acessando: {papel:"admin"|"leitura", usuario} ou null. Admin ganha se tiver os dois cookies.
export async function quemAcessa(env, request) {
  const adm = await sessaoValida(env, request);
  if (adm) return { papel: "admin", usuario: adm };
  const lei = await sessaoLeitura(env, request);
  if (lei) return { papel: "leitura", usuario: lei };
  return null;
}

// Login unico da tela do painel da ACIUB: tenta admin (CIDES_USERS) e depois leitura (ACIUB_LEITURA).
// Devolve {papel, cookie} ou null.
export async function entra(env, usuario, senha) {
  const adm = await credenciaisConferem(env, usuario, senha);
  if (adm) return { papel: "admin", cookie: cookieSessao(await criaSessao(env, adm)) };
  const lei = await leituraConfere(env, usuario, senha);
  if (lei) return { papel: "leitura", cookie: cookieLeitura(await criaSessaoLeitura(env, lei)) };
  return null;
}
export const cookiesSaida = [cookieLimpo, cookieLeituraLimpo];

// ---------- mascara LGPD para o papel leitura ----------
export const POLITICA_ACIUB = "2026-12-02"; // primeira politica que inclui a ACIUB
export const autorizouAciub = (s) => s && s.politica === POLITICA_ACIUB;
const PESSOAIS = ["nome", "whatsapp", "empresa", "ua", "cidade", "origem"];
export function mascaraSessao(s) {
  if (autorizouAciub(s)) return s;
  const o = { ...s, anonimo: 1 };
  for (const k of PESSOAIS) if (o[k] != null) o[k] = null;
  if (o.resultado) {
    try { const r = JSON.parse(o.resultado); for (const k of ["nome", "whatsapp", "empresa", "ua"]) if (k in r) r[k] = ""; o.resultado = JSON.stringify(r); } catch (e) { o.resultado = null; }
  }
  return o;
}
// eventos de quem nao autorizou a ACIUB: some o que foi digitado e os dados do envio
export function mascaraEvento(e) {
  if (!e || !e.dados) return e;
  if (e.tipo === "campo" || e.tipo === "erro_validacao") return { ...e, dados: null };
  if (e.tipo === "enviado" || e.tipo === "resultado") {
    try { const d = JSON.parse(e.dados); for (const k of ["nome", "whatsapp", "empresa", "ua"]) if (k in d) d[k] = ""; return { ...e, dados: JSON.stringify(d) }; } catch (x) { return { ...e, dados: null }; }
  }
  return e;
}
