// Gera o SQL para criar (ou trocar a senha de) o DONO ou um ADMIN da plataforma Copiloto crIAtivo, direto no banco.
// Uso:  node db/criar-usuario-gamificacao.mjs dono|admin "email@dominio.com" "Nome" "senha-com-10-ou-mais-caracteres"
// Depois rode o SQL impresso:  npx wrangler d1 execute GAME --local --command "<SQL>"   (ou --remote)
// Hash igual ao da API: pbkdf2$<salt hex 16 bytes>$<hash hex 32 bytes>, PBKDF2-SHA256, 100.000 iterações.
import { webcrypto as crypto } from "node:crypto";
const [papel, email, nome = "", senha] = process.argv.slice(2);
if (!["dono", "admin"].includes(papel) || !email || !senha || senha.length < 10) { console.error('Uso: node db/criar-usuario-gamificacao.mjs dono|admin "email" "Nome" "senha (10+ caracteres)"'); process.exit(1); }
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveBits"]);
const h = "pbkdf2$" + hex(salt) + "$" + hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256));
const q = (v) => "'" + String(v).replace(/'/g, "''") + "'";
console.log(`INSERT INTO usuarios (id, email, nome, papel, senha_hash, criado_em) VALUES (${q(crypto.randomUUID())}, ${q(email.trim().toLowerCase())}, ${q(nome)}, ${q(papel)}, ${q(h)}, ${q(new Date().toISOString())}) ON CONFLICT(email) DO UPDATE SET papel = excluded.papel, senha_hash = excluded.senha_hash, ativo = 1;`);
