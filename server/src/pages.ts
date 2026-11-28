// The pair page (laptop or phone browser). Google sign-in cannot run in the glasses WebView, so setup lives here.
// Same look as the design canvas: Inter Tight, #F3F1EC ground, black cards, lime accent.
export const pairPage = (publicUrl: string, demo: boolean) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pair Nearly</title>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@700;800;900&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
:root{--ink:#111;--ground:#F3F1EC;--muted:#57544E;--lime:#C6F432}
*{box-sizing:border-box}body{margin:0;background:var(--ground);color:var(--ink);font:16px/1.45 Inter,sans-serif}
main{max-width:560px;margin:0 auto;padding:28px 18px 60px;display:flex;flex-direction:column;gap:14px}
h1{font:900 56px/0.92 'Inter Tight';letter-spacing:-.045em;margin:8px 0 6px}h2{font:800 20px 'Inter Tight';margin:0}
.card{background:#fff;border-radius:24px;padding:18px;display:flex;flex-direction:column;gap:10px}
.dark{background:var(--ink);color:var(--ground)}.muted{color:var(--muted);font-size:14px}
input,select{font:inherit;padding:12px 14px;border-radius:14px;border:2px solid var(--ink);background:#fff;min-height:48px;width:100%}
button,.btn{font:600 16px Inter;border:none;border-radius:999px;padding:14px 20px;min-height:48px;background:var(--ink);color:var(--ground);cursor:pointer;text-decoration:none;display:inline-block;text-align:center}
.ok{background:#E3F2E9;color:#1F5E3D;border-radius:999px;padding:8px 14px;font-weight:600;font-size:14px;width:max-content}
.row{display:flex;gap:8px;align-items:center}.row>*{flex:1}.hide{display:none}
.person{display:grid;grid-template-columns:1fr 120px;gap:8px;align-items:center;border-top:1px solid #E2DED6;padding-top:10px}
.code{font:900 44px 'Inter Tight';letter-spacing:.08em;color:var(--lime)}
</style></head><body><main>
<h1>Pair<br>Nearly.</h1>
<section class="card dark" id="step-code">
<label for="code" class="muted" style="color:#A8A49C">Code from your glasses</label>
<input id="code" inputmode="numeric" maxlength="7" placeholder="482 193" autocomplete="one-time-code">
<button id="go">Continue</button>
</section>
<div id="rest" class="hide" style="display:flex;flex-direction:column;gap:14px">
<section class="card"><h2>1 · Google Calendar + Gmail</h2><p class="muted" style="margin:0">Read-only calendar. Gmail only sends the late messages you tap.</p>
<div id="g-ok" class="ok hide">✓ Connected</div><a id="g-btn" class="btn" href="#">Connect Google</a></section>
<section class="card"><h2>2 · Telegram (sends as you)</h2><p class="muted" style="margin:0">Your session stays on this server. Log out from Settings → Devices in Telegram any time.</p>
<div id="t-ok" class="ok hide">✓ Connected</div>
<div id="t-form"><div class="row"><input id="phone" placeholder="+234 803 000 0000" autocomplete="tel"><button id="t-send" style="flex:0 0 auto">Send code</button></div>
<div id="t-code" class="row hide" style="margin-top:8px"><input id="otp" placeholder="Code from Telegram" inputmode="numeric"><input id="pw" class="hide" type="password" placeholder="2-step password"><button id="t-login" style="flex:0 0 auto">Sign in</button></div></div></section>
<section class="card"><h2>3 · Who gets told</h2><p class="muted" style="margin:0">People from your next meetings. Telegram needs their @username or phone.</p>
<div id="people"></div>
<div class="row"><label class="muted" for="thr">Ask me when late by</label><select id="thr"><option>5</option><option>10</option><option>15</option></select>
<select id="lang" aria-label="Message language"><option value="en">English</option><option value="pg">Pidgin</option></select></div>
<button id="save">Save</button></section>
${demo ? `<section class="card"><h2>Demo controls</h2><p class="muted" style="margin:0">For the video only. Adds minutes to the real drive time.</p><div class="row"><button onclick="demo('traffic')">Hit traffic +15</button><button onclick="demo('reset')" style="background:#fff;color:#111;border:2px solid #111">Reset</button></div></section>` : ''}
<button id="unpair" style="background:transparent;color:#8E1F17;border:1px dashed #8E1F17">Unpair and delete my tokens</button>
</div>
<p class="muted">Nearly · ${publicUrl.replace(/^https?:\/\//, '')}</p>
</main><script>
const $=(id)=>document.getElementById(id);let code=new URLSearchParams(location.search).get('code')||'';
async function api(p,b){const r=await fetch(p,{method:b?'POST':'GET',headers:{'content-type':'application/json'},body:b?JSON.stringify({code,...b}):undefined});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||r.status);return j}
async function load(){const s=await api('/pair/api/status?code='+code);$('step-code').classList.add('hide');$('rest').classList.remove('hide');
$('g-btn').href='/oauth/google/start?code='+code;$('g-ok').classList.toggle('hide',!s.google);$('g-btn').classList.toggle('hide',!!s.google);
$('t-ok').classList.toggle('hide',!s.telegram);$('t-form').classList.toggle('hide',!!s.telegram);if(s.telegram)$('t-ok').textContent='✓ '+s.telegram;
$('thr').value=String(s.settings.thresholdMin);$('lang').value=s.settings.lang;
$('people').innerHTML=s.people.length?s.people.map((p,i)=>'<div class="person"><div><b>'+(p.name||p.email)+'</b><div class="muted">'+p.email+'</div><input data-i="'+i+'" data-k="telegram" placeholder="@username or +phone" value="'+(p.telegram||'')+'"></div><select data-i="'+i+'" data-k="via"><option value="telegram">Telegram</option><option value="email">Email</option><option value="none">Don\\u2019t tell</option></select></div>').join(''):'<p class="muted">No upcoming meetings with guests yet.</p>';
s.people.forEach((p,i)=>{document.querySelector('select[data-i="'+i+'"]').value=p.via});window._people=s.people}
$('go').onclick=()=>{code=$('code').value.replace(/\\s/g,'');history.replaceState(0,'','?code='+code);load().catch(e=>alert(e.message))};
$('t-send').onclick=()=>api('/pair/api/tg/phone',{phone:$('phone').value}).then(()=>$('t-code').classList.remove('hide')).catch(e=>alert(e.message));
$('t-login').onclick=()=>api('/pair/api/tg/login',{otp:$('otp').value,password:$('pw').value}).then(r=>{if(r.need==='password'){$('pw').classList.remove('hide');$('pw').focus()}else load()}).catch(e=>alert(e.message));
$('save').onclick=()=>{const people=(window._people||[]).map((p,i)=>({email:p.email,name:p.name,via:document.querySelector('select[data-i="'+i+'"]').value,telegram:document.querySelector('input[data-i="'+i+'"]').value.trim()}));
api('/pair/api/save',{people,thresholdMin:+$('thr').value,lang:$('lang').value}).then(()=>{$('save').textContent='Saved ✓';setTimeout(()=>$('save').textContent='Save',1500)}).catch(e=>alert(e.message))};
$('unpair').onclick=()=>confirm('Delete Google and Telegram tokens?')&&api('/pair/api/unpair',{}).then(()=>location.href='/pair');
function demo(k){api('/demo/'+k,{}).catch(e=>alert(e.message))}
if(code)load().catch(()=>{});
</script></body></html>`
