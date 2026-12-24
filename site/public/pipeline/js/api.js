// Cliente da API /pipeline/api/. Erros viram Error com a mensagem da API e .status.
export async function api(path, { method = "GET", body } = {}) {
  const init = { method, headers: {} };
  if (body !== undefined) { init.body = JSON.stringify(body); init.headers["content-type"] = "application/json"; }
  let res;
  try { res = await fetch("/pipeline/api/" + path, init); }
  catch { const e = new Error("Sem conexão com o servidor."); e.status = 0; throw e; }
  if (res.status === 204) return null;
  let dados = null;
  try { dados = await res.json(); } catch { /* corpo vazio ou não-JSON */ }
  if (!res.ok) { const e = new Error((dados && dados.erro) || `Erro ${res.status}`); e.status = res.status; throw e; }
  return dados;
}
