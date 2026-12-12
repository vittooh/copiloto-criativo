// Cabecalhos e tela de login do painel (copia do /IAnoCIDES). Login e feito em /api/cides/admin; o cookie cides_sess vale para o site todo.
// Nao exporta onRequest*, entao nao vira rota.
export const CAB = { "cache-control": "no-store, private", "x-robots-tag": "noindex, nofollow, noarchive", "content-type": "text/html; charset=utf-8" };

export const LOGIN = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Acesso restrito</title>
<meta name="theme-color" content="#000000">
<link rel="stylesheet" href="/assets/cc/fonts.css">
<style>
/* Tela de login do Copiloto crIAtivo: escala escura do DS, um lime (o botao Entrar), stamp so na CTA. */
:root{color-scheme:dark;--bg:#000;--card:#0D0D0D;--field:#1A1A1A;--bd:#3a3a3a;--fg:#fff;--fg2:#B3B3B3;--lime:#DCFF00;--err:#FF00E0}
*{box-sizing:border-box}
html,body{background:var(--bg)}
body{margin:0;min-height:100vh;display:grid;grid-template-rows:1fr auto;place-items:center;padding:24px 16px 0;color:var(--fg);font:16px/1.5 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:400px;display:flex;flex-direction:column;gap:28px}
.logo{display:block;width:168px;height:auto}
form{background:var(--card);border-radius:16px;padding:32px 28px;display:flex;flex-direction:column;gap:18px}
h1{margin:0;font:900 26px/1.1 "Exo 2",system-ui,sans-serif;letter-spacing:-.02em}
p{margin:0;font-size:16px;color:var(--fg2)}
label{display:flex;flex-direction:column;gap:8px;font:700 16px/1.3 "Exo 2",system-ui,sans-serif}
input{min-height:52px;border:2px solid transparent;border-radius:8px;background:var(--field);color:var(--fg);padding:12px 14px;font:400 17px/1.4 Inter,system-ui,sans-serif}
input:focus{border-color:var(--fg);outline:none}
input:focus-visible{outline:none}
button:focus-visible{outline:3px solid var(--fg);outline-offset:3px}
button{min-height:56px;margin-top:6px;border:0;border-radius:8px;background:var(--lime);color:#000;font:900 18px/1 "Exo 2",system-ui,sans-serif;cursor:pointer;box-shadow:4px 4px 0 #000;transition:transform .15s,box-shadow .15s}
button:hover:not([disabled]){transform:translate(-2px,-2px);box-shadow:6px 6px 0 #000}
button:active:not([disabled]){transform:none;box-shadow:0 0 0 #000}
button[disabled]{background:#1A1A1A;color:#8C8C8C;box-shadow:none;cursor:wait}
#e{color:var(--err);font-size:15px}
#e:empty{margin-top:-18px}
#e:not(:empty)::before{content:"Erro: ";font-weight:700}
footer{width:100%;margin-top:48px;padding:14px 16px 18px;border-top:1px solid #262626;text-align:center;font-size:13px;color:var(--fg2)}
@media (prefers-reduced-motion:reduce){button{transition:none}}
</style></head><body>
<main><img class="logo" src="/assets/brand/copiloto-criativo-horizontal-fundo-preto.png" width="2776" height="606" alt="Copiloto crIAtivo">
<form id="f" autocomplete="on"><h1>Acesso restrito</h1><p>Entre com seu usuário e senha.</p>
<label>Usuário<input name="username" id="u" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus></label>
<label>Senha<input name="password" id="s" type="password" autocomplete="current-password" required></label>
<div id="e" role="alert"></div><button id="b" type="submit">Entrar</button></form></main>
<footer>Created By DBL Labs</footer>
<script>
document.getElementById('f').addEventListener('submit',async function(ev){
  ev.preventDefault();var b=document.getElementById('b'),e=document.getElementById('e');b.disabled=true;e.textContent='';
  try{var r=await fetch('/api/cides/admin',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({acao:'login',usuario:document.getElementById('u').value,senha:document.getElementById('s').value})});
    var j=await r.json().catch(function(){return{}});
    if(r.ok){location.reload();return;}
    e.textContent=j.erro||'Não foi possível entrar.';
  }catch(x){e.textContent='Sem conexão. Tente de novo.';}
  b.disabled=false;
});
</script></body></html>`;

