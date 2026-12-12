// Máscaras de campo. Funções puras + ligarMascaras(raiz), que liga inputs com data-mascara="moeda|telefone|url".

// "50000" -> "50.000"; "50000,5" -> "50.000,5". Só dígitos e uma vírgula decimal (no máximo 2 casas).
export function moedaDigitando(str) {
  const s = String(str || "").replace(/[^\d,]/g, "");
  if (!/\d/.test(s)) return "";
  const i = s.indexOf(",");
  let inteiro = i < 0 ? s : s.slice(0, i);
  const decimal = i < 0 ? null : s.slice(i + 1).replace(/,/g, "").slice(0, 2);
  inteiro = inteiro.replace(/^0+(?=\d)/, "") || "0";
  const comPontos = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decimal === null ? comPontos : `${comPontos},${decimal}`;
}

// Ao sair do campo: "50.000" -> "50.000,00"; "50.000,5" -> "50.000,50".
export function moedaCompleta(str) {
  const s = moedaDigitando(str);
  if (!s) return "";
  const [inteiro, dec = ""] = s.split(",");
  return `${inteiro},${(dec + "00").slice(0, 2)}`;
}

// (34) 99999-0000 ou (34) 3333-0000, formando enquanto digita. No máximo 11 dígitos.
export function telefone(str) {
  const d = String(str || "").replace(/\D/g, "").slice(0, 11);
  if (!d) return "";
  if (d.length <= 2) return "(" + d;
  const resto = d.slice(2);
  if (resto.length <= 4) return `(${d.slice(0, 2)}) ${resto}`;
  const corte = d.length <= 10 ? 4 : 5;
  return `(${d.slice(0, 2)}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}

export function completarUrl(str) {
  const s = String(str || "").trim();
  if (!s) return "";
  return /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : "https://" + s;
}

export function urlSegura(str) {
  try { const u = new URL(String(str)); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; }
}

// Pasta ou arquivo do Google Drive/Docs pela forma da URL.
export function tipoLink(url) {
  const s = String(url || "");
  if (/drive\.google\.com\/drive\/(u\/\d+\/)?folders\//.test(s)) return "Pasta";
  if (/drive\.google\.com\/(file\/d|open\?id=)|docs\.google\.com\/(document|spreadsheets|presentation|forms)\//.test(s)) return "Arquivo";
  return "Link";
}

export function ligarMascaras(raiz) {
  raiz.querySelectorAll('[data-mascara="moeda"]').forEach((el) => {
    el.addEventListener("input", () => { el.value = moedaDigitando(el.value); });
    el.addEventListener("blur", () => { el.value = moedaCompleta(el.value); });
  });
  raiz.querySelectorAll('[data-mascara="telefone"]').forEach((el) => {
    el.addEventListener("input", () => { el.value = telefone(el.value); });
  });
  raiz.querySelectorAll('[data-mascara="url"]').forEach((el) => {
    el.addEventListener("blur", () => { el.value = completarUrl(el.value); });
  });
}
