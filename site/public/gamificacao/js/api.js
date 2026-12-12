// Cliente da API (mesma origem). Erros viram ApiError com a mensagem em português vinda do servidor.
export class ApiError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

export async function api(metodo, caminho, corpo) {
  let r;
  try {
    r = await fetch('/gamificacao/api' + caminho, {
      method: metodo,
      headers: corpo !== undefined ? { 'content-type': 'application/json' } : {},
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      credentials: 'same-origin',
    });
  } catch (e) { throw new ApiError('Sem conexão com o servidor. Confira a internet e tente de novo.', 0); }
  let d = null; try { d = await r.json(); } catch (e) { /* resposta sem corpo */ }
  if (!r.ok) throw new ApiError((d && d.erro) || 'Algo deu errado. Tente de novo.', r.status);
  return d;
}
