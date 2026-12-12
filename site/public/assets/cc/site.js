/* Cabecalho/rodape do Copiloto crIAtivo: menu do celular, esconder ao rolar, link do WhatsApp. */
(function () {
  var NUMERO = "5534991775536";
  document.querySelectorAll(".ccs-wa").forEach(function (a) {
    var msg = a.getAttribute("data-wa") || "Oi! Cheguei pelo site do Copiloto crIAtivo e queria conversar sobre IA na minha empresa.";
    a.href = "https://wa.me/" + NUMERO + "?text=" + encodeURIComponent(msg);
  });
  var b = document.querySelector(".ccs-burger"), n = document.querySelector(".ccs-nav");
  if (b && n) {
    b.addEventListener("click", function () {
      var aberto = n.classList.toggle("open");
      b.setAttribute("aria-expanded", aberto ? "true" : "false");
      b.setAttribute("aria-label", aberto ? "Fechar menu" : "Abrir menu");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && n.classList.contains("open")) { n.classList.remove("open"); b.setAttribute("aria-expanded", "false"); b.focus(); }
    });
  }
  var h = document.querySelector(".ccs-header"), mq = window.matchMedia("(max-width:900px)"), last = window.scrollY || 0;
  if (h) window.addEventListener("scroll", function () {
    var y = window.scrollY || 0;
    if (!mq.matches || (n && n.classList.contains("open")) || h.contains(document.activeElement)) { h.classList.remove("ccs-hide"); last = y; return; }
    if (y > last + 8 && y > 90) h.classList.add("ccs-hide"); else if (y < last - 6 || y <= 90) h.classList.remove("ccs-hide");
    last = y;
  }, { passive: true });
  var aqui = location.pathname.replace(/index\.html$/, "");
  document.querySelectorAll(".ccs-link").forEach(function (a) { if (a.getAttribute("href") === aqui) a.setAttribute("aria-current", "page"); });
})();
