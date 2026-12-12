// Chama a Function da API como o Pages faria. Corpo string e enviado cru (para testar JSON invalido).
import { onRequest } from "../../functions/pipeline/api/[[path]].js";

export async function chamar(env, method, path, body) {
  const init = { method, headers: {} };
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
    init.headers["content-type"] = "application/json";
  }
  const res = await onRequest({ request: new Request("http://local/pipeline/api/" + path, init), env });
  const texto = await res.text();
  return { status: res.status, dados: texto ? JSON.parse(texto) : null, res };
}
