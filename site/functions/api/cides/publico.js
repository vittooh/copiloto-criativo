// GET /api/cides/publico : o que a pagina de inscricao precisa. Nunca expoe numero de vagas, so se ha vaga (true/false).
import { json, lerCfg, ocupacaoBanco, estaAberta } from "../../lib/cides.js";

export async function onRequestGet({ env }) {
  const [cfg, occ] = await Promise.all([lerCfg(env), ocupacaoBanco(env)]);
  return json({
    config: { ...cfg.config, abertas: estaAberta(cfg.config) },
    perguntas: cfg.perguntas.filter((p) => p.ativa),
    cidades: cfg.cidades.filter((c) => c.ativa).map((c) => ({ nome: c.nome, temVaga: (occ[c.nome] || 0) < c.vagas })),
  });
}
