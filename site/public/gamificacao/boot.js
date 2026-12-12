// Aplica o tema salvo antes da pintura (evita piscar). Padrão: escuro (preto primeiro, regra da marca); claro por escolha. Arquivo externo por causa da CSP sem script inline.
try { if (localStorage.getItem('gm:tema') === 'claro') document.documentElement.className = 'cc-theme-light'; } catch (e) {}
