import { test } from "node:test";
import assert from "node:assert/strict";
import { criarD1 } from "./d1.mjs";
import { chamar } from "./chamar.mjs";

async function base() {
  const env = { PIPELINE: criarD1() };
  await chamar(env, "POST", "clientes", { nome: "Aroeira" });
  return env;
}
const neg = (env, extra = {}) => chamar(env, "POST", "negocios", { cliente_id: 1, tipo: "treinamento", titulo: "N", ...extra });
const regra = (env, tipo, etapa, r) => chamar(env, "PUT", "fluxo", { tipo, etapa, regra: r });

// ---------- etapas: criar e apagar ----------
test("cria etapa nova no fim e ela vale para todos os tipos", async () => {
  const env = await base();
  const r = await chamar(env, "POST", "etapas", { nome: "Pós-venda" });
  assert.equal(r.status, 201);
  assert.equal(r.dados.etapa.chave, "pos-venda");
  const meta = (await chamar(env, "GET", "meta")).dados;
  assert.equal(meta.etapas.at(-1).chave, "pos-venda");
  assert.equal((await neg(env, { etapa: "pos-venda" })).status, 201);
  assert.equal((await chamar(env, "POST", "etapas", { nome: "" })).status, 400);
});

test("apagar etapa com negocios da 409; sem negocios apaga e leva o catalogo junto", async () => {
  const env = await base();
  await neg(env, { etapa: "retorno" });
  assert.equal((await chamar(env, "DELETE", "etapas/retorno")).status, 409);
  const antes = (await chamar(env, "GET", "oportunidades?etapa=expansao")).dados.oportunidades.length;
  assert.ok(antes > 0);
  assert.equal((await chamar(env, "DELETE", "etapas/expansao")).status, 204);
  assert.ok(!(await chamar(env, "GET", "meta")).dados.etapas.some((e) => e.chave === "expansao"));
  assert.equal((await chamar(env, "DELETE", "etapas/nada")).status, 404);
});

// ---------- fluxo por tipo ----------
test("meta traz o fluxo; sem regra gravada a etapa e obrigatoria", async () => {
  const env = await base();
  await regra(env, "treinamento", "conversa", "opcional");
  const f = (await chamar(env, "GET", "meta")).dados.fluxo;
  assert.equal(f.treinamento.conversa, "opcional");
  assert.equal(f.treinamento.proposta, "obrigatoria");
  assert.equal(f.mentoria.conversa, "obrigatoria");
});

test("regra invalida, tipo ou etapa inexistente da 400", async () => {
  const env = await base();
  assert.equal((await regra(env, "treinamento", "conversa", "talvez")).status, 400);
  assert.equal((await regra(env, "nada", "conversa", "opcional")).status, 400);
  assert.equal((await regra(env, "treinamento", "nada", "opcional")).status, 400);
});

test("etapa bloqueada nao aceita negocio daquele tipo (criar, mover, trocar tipo)", async () => {
  const env = await base();
  assert.equal((await regra(env, "treinamento", "negociacao", "bloqueada")).status, 200);
  assert.equal((await neg(env, { etapa: "negociacao" })).status, 400);
  await neg(env, { etapa: "proposta" });
  const p = await chamar(env, "PATCH", "negocios/1", { etapa: "negociacao" });
  assert.equal(p.status, 400);
  assert.match(p.dados.erro, /bloqueada/);
  assert.equal((await chamar(env, "PATCH", "negocios/1", { etapa: "contrato" })).status, 200, "pode pular direto para uma etapa permitida");
  await chamar(env, "POST", "negocios", { cliente_id: 1, tipo: "mentoria", titulo: "M", etapa: "negociacao" });
  assert.equal((await chamar(env, "PATCH", "negocios/2", { tipo: "treinamento" })).status, 400, "trocar para tipo onde a etapa atual e bloqueada");
});

test("negocio novo sem etapa comeca na primeira etapa permitida do tipo", async () => {
  const env = await base();
  await regra(env, "treinamento", "contato", "bloqueada");
  const r = await neg(env);
  assert.equal(r.dados.negocio.etapa, "conversa");
});

test("nao deixa bloquear etapa onde ja ha negocios daquele tipo", async () => {
  const env = await base();
  await neg(env, { etapa: "proposta" });
  const r = await regra(env, "treinamento", "proposta", "bloqueada");
  assert.equal(r.status, 409);
  assert.equal((await regra(env, "mentoria", "proposta", "bloqueada")).status, 200, "outro tipo pode");
});

test("avancar nao pula etapa obrigatoria; so pula as que podem ser puladas", async () => {
  const env = await base();
  await neg(env); // contato
  const r = await chamar(env, "PATCH", "negocios/1", { etapa: "proposta" });
  assert.equal(r.status, 400, "conversa e obrigatoria");
  assert.match(r.dados.erro, /Conversa/);
  assert.match(r.dados.erro, /obrigat/);
  assert.equal((await chamar(env, "GET", "negocios/1")).dados.negocio.etapa, "contato", "nao mudou");
  await regra(env, "treinamento", "conversa", "opcional");
  assert.equal((await chamar(env, "PATCH", "negocios/1", { etapa: "proposta" })).status, 200, "conversa pode pular");
  assert.equal((await chamar(env, "PATCH", "negocios/1", { etapa: "contrato" })).status, 400, "negociacao obrigatoria no caminho");
  await regra(env, "treinamento", "negociacao", "bloqueada");
  assert.equal((await chamar(env, "PATCH", "negocios/1", { etapa: "contrato" })).status, 200, "etapa bloqueada nao conta no caminho");
});

test("voltar etapas e livre; a regra vale por tipo", async () => {
  const env = await base();
  await neg(env, { etapa: "execucao" });
  assert.equal((await chamar(env, "PATCH", "negocios/1", { etapa: "contato" })).status, 200, "voltar varias etapas pode");
  await regra(env, "mentoria", "conversa", "opcional");
  assert.equal((await chamar(env, "PATCH", "negocios/1", { etapa: "proposta" })).status, 400, "regra de outro tipo nao vale");
  await chamar(env, "POST", "negocios", { cliente_id: 1, tipo: "mentoria", titulo: "M" });
  assert.equal((await chamar(env, "PATCH", "negocios/2", { etapa: "proposta" })).status, 200);
});

test("criar o negocio em qualquer etapa permitida continua valendo (cadastro de negocio ja andando)", async () => {
  const env = await base();
  assert.equal((await neg(env, { etapa: "execucao" })).status, 201);
});

test("tipo precisa de ao menos uma etapa nao bloqueada", async () => {
  const env = await base();
  const etapas = (await chamar(env, "GET", "meta")).dados.etapas.map((e) => e.chave);
  for (const e of etapas.slice(0, -1)) assert.equal((await regra(env, "startup", e, "bloqueada")).status, 200);
  assert.equal((await regra(env, "startup", etapas.at(-1), "bloqueada")).status, 400);
});

test("voltar regra para obrigatoria libera a etapa", async () => {
  const env = await base();
  await regra(env, "treinamento", "negociacao", "bloqueada");
  await regra(env, "treinamento", "negociacao", "obrigatoria");
  assert.equal((await neg(env, { etapa: "negociacao" })).status, 201);
});

test("config traz o fluxo e apagar tipo/etapa limpa as regras", async () => {
  const env = await base();
  await chamar(env, "POST", "etapas", { nome: "Extra" });
  await regra(env, "inovacao", "extra", "opcional");
  assert.equal((await chamar(env, "GET", "config")).dados.fluxo.inovacao.extra, "opcional");
  assert.equal((await chamar(env, "DELETE", "etapas/extra")).status, 204);
  assert.equal((await chamar(env, "DELETE", "tipos/inovacao")).status, 204);
  assert.equal(env.PIPELINE.raw.prepare("SELECT COUNT(*) AS n FROM fluxo").get().n, 0);
});
