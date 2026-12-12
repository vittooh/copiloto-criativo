// Lista de clientes: nome, segmento, cidade, quantos negócios e o valor em andamento. A busca do topo filtra.
import { api } from "../api.js";
import { filtros } from "../estado.js";
import { esc, moeda } from "../formato.js";

const casa = (c, q) => [c.nome, c.segmento, c.cidade].some((v) => String(v || "").toLowerCase().includes(q));

export async function renderClientes(el) {
  const { clientes: todos } = await api("clientes");
  const q = (filtros.q || "").toLowerCase();
  const clientes = q ? todos.filter((c) => casa(c, q)) : todos;
  const total = clientes.reduce((a, c) => a + (c.valor_aberto || 0), 0);
  const linhas = clientes.map((c) => `<tr>
      <td data-rotulo="Cliente"><a class="pl-link-negocio" href="#/cliente/${c.id}">${esc(c.nome)}</a></td>
      <td data-rotulo="Segmento">${esc(c.segmento || "—")}</td>
      <td data-rotulo="Cidade">${esc(c.cidade || "—")}</td>
      <td data-rotulo="Negócios" class="num">${c.n_negocios}</td>
      <td data-rotulo="Em andamento" class="num">${moeda(c.valor_aberto)}</td>
    </tr>`).join("");
  el.innerHTML = `
    <div class="pl-cab"><div><h1>Clientes</h1>
      <p class="num">${clientes.length} ${clientes.length === 1 ? "cliente" : "clientes"} · ${moeda(total)} em andamento</p></div>
      <a class="pl-acao" href="#/novo-cliente">Novo cliente</a></div>
    ${clientes.length ? `<div class="pl-tabela-wrap"><table class="pl-tabela">
      <caption class="cc-visually-hidden">Clientes</caption>
      <thead><tr><th scope="col">Cliente</th><th scope="col">Segmento</th><th scope="col">Cidade</th><th scope="col" class="num">Negócios</th><th scope="col" class="num">Em andamento</th></tr></thead>
      <tbody>${linhas}</tbody></table></div>`
      : `<div class="pl-vazio"><p>${q ? "Nenhum cliente com essa busca." : "Nenhum cliente cadastrado ainda."}</p><a class="pl-acao" href="#/novo-cliente">Cadastrar cliente</a></div>`}`;
}
