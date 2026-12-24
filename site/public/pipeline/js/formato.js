// Formatação e escape. Todo texto vindo do banco passa por esc() antes de entrar no HTML.
const MAPA = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => MAPA[c]);

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const moeda = (centavos) => (centavos == null ? "—" : BRL.format(centavos / 100));

// "48.000,50", "R$ 1.200", "1200,5" -> centavos. Vazio ou inválido -> null.
export function parseMoeda(str) {
  const s = String(str == null ? "" : str).replace(/R\$/i, "").replace(/\s/g, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(s)) return null;
  const [inteiro, frac = ""] = s.replace(/\./g, "").split(",");
  return Number(inteiro) * 100 + Number((frac + "00").slice(0, 2));
}

export function dataBR(iso) {
  if (!iso) return "";
  const [a, m, d] = String(iso).slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

const dois = (n) => String(n).padStart(2, "0");
export const hojeISO = (d = new Date()) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;

// Atrasado só a partir do dia seguinte à data, no fuso local.
export const atrasado = (dataISO, hoje = new Date()) => !!dataISO && dataISO < hojeISO(hoje);

// Data e hora de um carimbo ISO, no fuso local: "18/12/2026 14:05".
export function quandoBR(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}
