-- Pitch Battle + avaliação do dia · Hands-On Aroeira (Cloudflare D1 "guia-aroeira", binding GUIA_AROEIRA)
-- Baseado em guia-aroeira/server/schema.sql (pacote v6). 13/11/2026: feedback virou NPS 0-10 + "o que foi bom" + "o que pode melhorar".

-- Estado do ciclo, uma linha: k = 'jogo', v = JSON {fase, grupo, fim, ordem, dur}
-- fase: espera | sorteado | apresentando | votacao | pausa | feedback | ranking
CREATE TABLE IF NOT EXISTS estado (
  k  TEXT PRIMARY KEY,
  v  TEXT NOT NULL
);

-- Um voto por aparelho por grupo
CREATE TABLE IF NOT EXISTS votos (
  id          TEXT    NOT NULL,
  grupo       INTEGER NOT NULL,
  nota        INTEGER NOT NULL CHECK (nota BETWEEN 1 AND 10),
  comentario  TEXT    NOT NULL DEFAULT '',
  criado_em   TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (id, grupo)
);

-- Avaliação do dia, uma por aparelho
CREATE TABLE IF NOT EXISTS feedback (
  id         TEXT PRIMARY KEY,
  nota       INTEGER NOT NULL CHECK (nota BETWEEN 0 AND 10),
  bom        TEXT NOT NULL,
  melhorar   TEXT NOT NULL,
  criado_em  TEXT NOT NULL DEFAULT (datetime('now'))
);
