import { ED_NOINDEX } from "@/lib/everyday-auth";

/* Every Day — the lock screen. Says nothing about the app (no name, no data), so a stranger or
   a scraper that lands here learns nothing. */
export const dynamic = "force-static";

const html = `<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow,noarchive,nosnippet,noimageindex,noai,noimageai">
<meta name="referrer" content="no-referrer"><meta name="theme-color" content="#1a1c2c">
<title>Privado</title>
<style>
@font-face{font-family:'PS2';src:url(/everydaylife-app/fonts/PressStart2P-Regular.ttf)}
@font-face{font-family:'VT';src:url(/everydaylife-app/fonts/VT323-Regular.ttf)}
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#1a1c2c;color:#f4f4f4;font-family:'VT',monospace;font-size:20px}
body{display:flex;align-items:center;justify-content:center;padding:20px;background-image:radial-gradient(#29366f 1px,transparent 1px);background-size:6px 6px}
.box{width:100%;max-width:340px;background:#333c57;border:4px solid #000;box-shadow:6px 6px 0 #000;padding:22px 18px;text-align:center}
.lock{font-size:44px;line-height:1;margin-bottom:10px;font-family:system-ui,sans-serif}
h1{font-family:'PS2',monospace;font-size:13px;color:#ffcd75;margin:0 0 14px;letter-spacing:1px}
input{width:100%;font-family:'VT',monospace;font-size:22px;padding:10px;background:#12131f;color:#f4f4f4;border:3px solid #000;outline:none;margin-bottom:12px}
input:focus{border-color:#ffcd75}
button{width:100%;font-family:'PS2',monospace;font-size:11px;padding:13px;background:#ffcd75;color:#000;border:3px solid #000;box-shadow:4px 4px 0 #000;cursor:pointer}
button:active{transform:translate(2px,2px);box-shadow:2px 2px 0 #000}button[disabled]{opacity:.6}
.err{color:#ef7d57;min-height:22px;margin-top:10px}
</style></head><body>
<form class="box" id="f" autocomplete="on">
<div class="lock">🔒</div><h1>PRIVADO</h1>
<input id="k" name="password" type="password" placeholder="chave" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" required autofocus>
<button id="b" type="submit">ENTRAR</button><div class="err" id="e"></div>
</form>
<script>
const f=document.getElementById('f'),k=document.getElementById('k'),b=document.getElementById('b'),e=document.getElementById('e');
f.addEventListener('submit',async ev=>{ev.preventDefault();e.textContent='';b.disabled=true;
  try{const r=await fetch('/everydaylife-app/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:k.value})});
    const j=await r.json().catch(()=>({}));
    if(r.ok){try{localStorage.setItem('everyday.key',k.value.trim());}catch(_){}
      let n=new URLSearchParams(location.search).get('next')||'/everydaylife-app/';
      if(!/^\\/(everydaylife-app|everyday)(\\/|$|\\?)/.test(n)||n.indexOf('/entrar')>=0)n='/everydaylife-app/';
      location.replace(n);return;}
    e.textContent=j.error||'Não deu para entrar.';k.select();
  }catch(_){e.textContent='Sem ligação.';}
  b.disabled=false;});
</script></body></html>`;

export function GET() {
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": ED_NOINDEX, "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY" } });
}
