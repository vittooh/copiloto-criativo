// Aplica o tema salvo antes da pintura (evita piscar). Padrão: claro (melhor para leitura). Arquivo externo por causa da CSP sem script inline.
try { if (localStorage.getItem('gm:tema') === 'escuro') document.documentElement.className = 'cc-theme-dark'; } catch (e) {}
