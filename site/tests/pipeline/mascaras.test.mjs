import { test } from "node:test";
import assert from "node:assert/strict";
import { moedaDigitando, moedaCompleta, telefone, completarUrl, urlSegura, tipoLink } from "../../public/pipeline/js/mascaras.js";
import { adicionarEtiqueta } from "../../public/pipeline/js/etiquetas.js";
import { parseMoeda } from "../../public/pipeline/js/formato.js";

test("moedaDigitando poe pontos e limita decimais", () => {
  assert.equal(moedaDigitando("50000"), "50.000");
  assert.equal(moedaDigitando("50000,5"), "50.000,5");
  assert.equal(moedaDigitando("1,234"), "1,23");
  assert.equal(moedaDigitando("R$ 1.234,56"), "1.234,56");
  assert.equal(moedaDigitando("abc"), "");
  assert.equal(moedaDigitando("1234567"), "1.234.567");
  assert.equal(moedaDigitando("007"), "7");
  assert.equal(moedaDigitando("0,5"), "0,5");
  assert.equal(moedaDigitando(",5"), "0,5");
  assert.equal(moedaDigitando("1,2,3"), "1,23");
});

test("moedaCompleta fecha os centavos", () => {
  assert.equal(moedaCompleta("50.000"), "50.000,00");
  assert.equal(moedaCompleta("50.000,5"), "50.000,50");
  assert.equal(moedaCompleta("50.000,"), "50.000,00");
  assert.equal(moedaCompleta(""), "");
});

test("mascara de moeda e parseMoeda combinam", () => {
  assert.equal(parseMoeda(moedaCompleta(moedaDigitando("50000"))), 5000000);
  assert.equal(parseMoeda(moedaCompleta(moedaDigitando("R$ 1.234,56"))), 123456);
});

test("telefone", () => {
  assert.equal(telefone("34999990000"), "(34) 99999-0000");
  assert.equal(telefone("3433330000"), "(34) 3333-0000");
  assert.equal(telefone("+55 34 99999-0000 123"), "(55) 34999-9900");
  assert.equal(telefone("34"), "(34");
  assert.equal(telefone("349"), "(34) 9");
  assert.equal(telefone(""), "");
});

test("completarUrl e urlSegura", () => {
  assert.equal(completarUrl("drive.google.com/x"), "https://drive.google.com/x");
  assert.equal(completarUrl("http://a.b"), "http://a.b");
  assert.equal(completarUrl("  "), "");
  assert.equal(urlSegura("javascript:alert(1)"), false);
  assert.equal(urlSegura("data:text/html,x"), false);
  assert.equal(urlSegura("https://a.b"), true);
  assert.equal(urlSegura("nada"), false);
});

test("tipoLink reconhece pasta e arquivo do Drive", () => {
  assert.equal(tipoLink("https://drive.google.com/drive/folders/abc"), "Pasta");
  assert.equal(tipoLink("https://drive.google.com/drive/u/0/folders/abc"), "Pasta");
  assert.equal(tipoLink("https://drive.google.com/file/d/abc/view"), "Arquivo");
  assert.equal(tipoLink("https://docs.google.com/document/d/x/edit"), "Arquivo");
  assert.equal(tipoLink("https://docs.google.com/spreadsheets/d/x"), "Arquivo");
  assert.equal(tipoLink("https://exemplo.com"), "Link");
});

test("adicionarEtiqueta", () => {
  assert.deepEqual(adicionarEtiqueta(["IMIA"], " imia "), ["IMIA"]);
  assert.deepEqual(adicionarEtiqueta([], "  "), []);
  assert.deepEqual(adicionarEtiqueta(["A"], "B"), ["A", "B"]);
  assert.equal(adicionarEtiqueta([], "x".repeat(100))[0].length, 80);
  const l = ["A"]; adicionarEtiqueta(l, "B");
  assert.deepEqual(l, ["A"], "nao altera a lista original");
});
