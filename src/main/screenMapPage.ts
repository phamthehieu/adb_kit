import { closeSync, existsSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { esc } from './report'
import { buildMap, type MapScreen } from '../shared/screenMap'

export const MAP_FILE = 'so-do-man-hinh.html'

/** A look at the map inside a report; a click opens the real one. */
export const mapPreview = (cards: number): string =>
  `<h2>Sơ đồ màn hình</h2><a href="${MAP_FILE}" target="_blank" style="display:block;position:relative;height:380px;border:1px solid #e3e6eb;border-radius:10px;overflow:hidden;background:#fff">
<iframe src="${MAP_FILE}?xem" title="Sơ đồ màn hình" loading="lazy" tabindex="-1" style="width:100%;height:100%;border:0;pointer-events:none"></iframe>
<span style="position:absolute;right:14px;bottom:14px;background:#1d8a4e;color:#fff;border-radius:8px;padding:8px 14px;font-weight:600">Mở sơ đồ ${cards} màn hình</span></a>`

/** Newest map of this app among the reports. */
export function lastMap(reportsRoot: string, pkg: string): string | null {
  const title = `<title>Sơ đồ màn hình ${esc(pkg)}</title>`
  let dirs: string[]
  try {
    dirs = readdirSync(reportsRoot).filter((d) => /_(KHAM-PHA|KIEM-TRA-NHANH)_/.test(d))
  } catch {
    return null // no reports yet
  }
  for (const d of dirs.sort().reverse()) {
    const file = join(reportsRoot, d, MAP_FILE)
    try {
      const fd = openSync(file, 'r')
      const head = Buffer.alloc(1000)
      readSync(fd, head)
      closeSync(fd)
      if (head.toString('utf8').includes(title)) return file
    } catch {
      /* a report without a map */
    }
  }
  return null
}

export const MAP_SCHEME = 'adbkit-map'
const shown = new Map<string, string>()

/** Address under which the app's own window may show this map. */
export function mapAddress(file: string): string {
  if (basename(file) !== MAP_FILE || !existsSync(file)) throw new Error('Không tìm thấy sơ đồ này, có thể báo cáo đã bị xóa.')
  const dir = dirname(file)
  const id = [...shown].find(([, d]) => d === dir)?.[0] ?? `m${shown.size + 1}`
  shown.set(id, dir)
  return `${MAP_SCHEME}://${id}/${MAP_FILE}?app`
}

/** Serves only the maps opened above and the pictures next to them. */
export async function serveMap(address: string): Promise<Response> {
  const u = new URL(address)
  const dir = shown.get(u.hostname)
  const name = decodeURIComponent(u.pathname.slice(1))
  if (!dir || !(name === MAP_FILE || /^[\w-]+\.png$/.test(name))) return new Response(null, { status: 404 })
  try {
    return new Response(new Uint8Array(await readFile(join(dir, name))), { headers: { 'content-type': name === MAP_FILE ? 'text/html; charset=utf-8' : 'image/png' } })
  } catch {
    return new Response(null, { status: 404 })
  }
}

export interface MapPage {
  pkg: string
  /** Phone, time… */
  sub: string
  screens: MapScreen[]
  crashes: { screen?: number; summary: string }[]
}

/** Writes the map next to the report. The small pictures are inside the file: it can be sent on its own. */
export function writeScreenMap(dir: string, p: MapPage): { file: string; cards: number } | undefined {
  if (!p.screens.length) return undefined
  const cards = buildMap(p.screens)
  const data = JSON.stringify({ cards, screens: p.screens, crashes: p.crashes }).replace(/</g, '\\u003c')
  const file = join(dir, MAP_FILE)
  writeFileSync(
    file,
    `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file: data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Sơ đồ màn hình ${esc(p.pkg)}</title><style>${CSS}</style><script>if(location.search==='?app')document.documentElement.className='app'</script></head><body>
<header><div class="who"><b><i>Sơ đồ màn hình: </i>${esc(p.pkg)}</b><span>${esc(p.sub)}</span></div>
<button id="only" aria-pressed="false">Chỉ màn có vấn đề</button><button id="out" aria-label="Thu nhỏ">−</button><button id="in" aria-label="Phóng to">+</button><button id="fit">Xem tất cả</button></header>
<main id="view"><div id="world"><svg id="lines" aria-hidden="true"></svg></div><p id="hint">Kéo để di chuyển, Ctrl + lăn chuột để phóng to. Bấm vào một màn để xem đường đi tới đó.</p></main>
<aside id="side" hidden></aside>
<script>const DATA=${data};${SCRIPT}</script></body></html>`
  )
  return { file, cards: cards.length }
}

const CSS = `:root{--bg:#eef0f4;--panel:#fff;--btn:#fff;--line:#dfe3e9;--edge:#d5dae2;--fg:#1c2330;--mute:#6b7280;--wire:#b4bcc8;--go:#1d8a4e;--on:#1d8a4e;--onfg:#fff;--blue:#3b6fd8;--chip:#e3e8f0;--chipfg:#39424f;--warnbg:#fbf0d9;--warnfg:#8a5a10;--badbg:#fbe3e3;--badfg:#a92c2c}
/* inside ADB Kit: its own colours, and its own title bar above */
:root.app{color-scheme:dark;--bg:#0a0c0f;--panel:#151920;--btn:#1c212a;--line:#262d38;--edge:#364050;--fg:#e3e8ef;--mute:#a3acba;--wire:#4a5668;--go:#3ddc84;--on:#10251b;--onfg:#e3e8ef;--blue:#5aa9ff;--chip:#262d38;--chipfg:#c9d1dc;--warnbg:#3a2f14;--warnfg:#f5c35c;--badbg:#3d1c1e;--badfg:#ff9c9c}.app .who i{display:none}.app header{padding:6px 12px}
*{box-sizing:border-box}html,body{height:100%;margin:0}body{font:14px/1.5 'Segoe UI',system-ui,sans-serif;color:var(--fg);background:var(--bg);display:grid;grid-template:auto 1fr/1fr auto;overflow:hidden}
header{grid-column:1/3;display:flex;gap:8px;align-items:center;padding:10px 16px;background:var(--panel);border-bottom:1px solid var(--line)}.who{flex:1;min-width:0;display:flex;flex-direction:column}.who b,.who span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.who i{font-style:normal}.who span{color:var(--mute);font-size:12.5px}
button{font:inherit;color:inherit;background:var(--btn);border:1px solid var(--edge);border-radius:8px;padding:5px 12px;cursor:pointer;white-space:nowrap}button:hover{border-color:var(--go)}button:focus-visible{outline:2px solid var(--go);outline-offset:2px}button[aria-pressed=true]{background:var(--on);border-color:var(--go);color:var(--onfg)}
#view{grid-row:2;position:relative;overflow:hidden;cursor:grab;touch-action:none;user-select:none}#view.drag{cursor:grabbing}#world{position:absolute;left:0;top:0;transform-origin:0 0}#lines{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
#lines path{fill:none;stroke:var(--wire);stroke-width:2}#lines path.on{stroke:var(--go);stroke-width:4}#lines path.next{stroke:var(--blue);stroke-width:3;stroke-dasharray:7 6}
#hint{position:absolute;left:16px;bottom:12px;margin:0;padding:5px 12px;border-radius:8px;background:rgba(28,35,48,.82);color:#fff;font-size:12.5px;pointer-events:none}
.card{position:absolute;display:flex;flex-direction:column;justify-content:flex-start;align-items:stretch;padding:0;text-align:left;white-space:normal;overflow:visible;border:2px solid var(--edge);border-radius:12px;background:var(--panel);transition:opacity .15s}.card.warn{border-color:#e0a63a}.card.bad{border-color:#d64545}.card.on{border-color:var(--go);box-shadow:0 0 0 4px rgba(29,138,78,.25)}.card.dim{opacity:.25}
.card img,.card .none{display:block;width:100%;object-fit:cover;object-position:top;border-radius:10px 10px 0 0;background:#0f1216;color:#9aa4b2}.card .none{display:grid;place-items:center;font-size:12px}
.card .how{position:absolute;left:0;top:-32px;max-width:100%;height:22px;padding:0 8px;border-radius:6px;background:var(--chip);color:var(--chipfg);font-size:12px;line-height:22px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.card .name{flex:none;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;padding:6px 8px 0;font-size:12.5px;font-weight:600;line-height:1.35}.card .tags{display:flex;gap:4px;flex-wrap:wrap;padding:3px 8px}.tag{border-radius:5px;padding:0 6px;font-size:11.5px;background:var(--chip);color:var(--chipfg)}.tag.warn{background:var(--warnbg);color:var(--warnfg)}.tag.bad{background:var(--badbg);color:var(--badfg)}
#side{grid-row:2;width:400px;overflow:auto;background:var(--panel);border-left:1px solid var(--line);padding:14px 18px 28px}#side h1{font-size:17px;margin:0;line-height:1.35}#side h2{font-size:13.5px;margin:18px 0 6px}#side .top{display:flex;gap:10px;align-items:flex-start;justify-content:space-between}#side ol{margin:0;padding-left:20px}#side p{margin:4px 0}.muted{color:var(--mute);font-size:12.5px}
.pic{position:relative;margin-top:10px;border-radius:10px;overflow:hidden;background:#0f1216}.pic img{display:block;width:100%}.dot{position:absolute;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:rgba(29,138,78,.55);border:2px solid #fff;box-shadow:0 0 3px rgba(0,0,0,.6)}.dot.same{background:rgba(107,114,128,.6)}.dot.crash{background:#d64545}.dot.left{background:#3b6fd8}
.box{position:absolute;border:2px solid #e0a63a;border-radius:3px}.box.bad{border-color:#d64545}.box i{position:absolute;left:-2px;top:-2px;min-width:16px;padding:0 3px;background:#e0a63a;color:#000;font:600 11px/15px system-ui;text-align:center}.box.bad i{background:#d64545;color:#fff}.no-dots .dot,.no-boxes .box{display:none}
.row{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.key{display:flex;gap:12px;flex-wrap:wrap;margin-top:6px;font-size:12px;color:var(--mute)}.key .dot{position:static;display:inline-block;width:11px;height:11px;margin:0 4px 0 0;border-width:1px;vertical-align:-1px}.next-btn{display:block;width:100%;margin-top:5px;text-align:left;white-space:normal}.issue{margin-top:7px}.issue b{font-weight:600}
@media (max-width:760px){#side{position:fixed;inset:auto 0 0 0;width:auto;height:60%;border-top:1px solid var(--line)}}
@media (prefers-reduced-motion:reduce){.card{transition:none}}`

// Runs in the page. Everything that comes from the app goes in as text, never as HTML.
const SCRIPT = String.raw`
(function(){
var byId={},cardOf={},cards=DATA.cards;DATA.screens.forEach(function(s){byId[s.id]=s});cards.forEach(function(c){c.parts.forEach(function(p){cardOf[p]=c})});
var $=function(i){return document.getElementById(i)},view=$('view'),world=$('world'),side=$('side'),lines=$('lines');
function el(t,cls,text){var e=document.createElement(t);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function crashesOf(c){return DATA.crashes.filter(function(x){return c.parts.indexOf(x.screen)>=0})}
function issuesOf(c){return c.parts.reduce(function(a,p){return a.concat(byId[p].issues)},[])}
var wide=DATA.screens.some(function(s){return s.ratio>1}),W=wide?260:150,H=Math.min(340,Math.max.apply(null,DATA.screens.map(function(s){return W/s.ratio}))),CW=W+56,RH=H+78+58,PAD=40,TOP=60;
cards.forEach(function(c){
  c.x=PAD+c.col*CW;c.y=TOP+c.row*RH;var s=byId[c.id],iss=issuesOf(c),cr=crashesOf(c),bad=iss.filter(function(i){return i.level==='bad'}).length;
  var b=c.el=el('button','card'+(cr.length||bad?' bad':iss.length?' warn':''));b.style.cssText='left:'+c.x+'px;top:'+c.y+'px;width:'+W+'px;height:'+(H+78)+'px';
  b.appendChild(el('span','how',c.how));
  if(s.thumb){var im=el('img');im.src=s.thumb;im.alt='';im.draggable=false;im.style.height=H+'px';b.appendChild(im)}else{var n=el('span','none','Không chụp được');n.style.height=H+'px';b.appendChild(n)}
  b.appendChild(el('span','name',c.id+'. '+c.title));var t=el('span','tags');
  if(cr.length)t.appendChild(el('span','tag bad','Crash'));if(iss.length)t.appendChild(el('span','tag '+(bad?'bad':'warn'),iss.length+' vấn đề'));if(c.parts.length>1)t.appendChild(el('span','tag','cuộn được'));b.appendChild(t);
  b.onclick=function(){if(!moved)select(c)};world.appendChild(b)});
var NS='http://www.w3.org/2000/svg';
function line(d,cls){var p=document.createElementNS(NS,'path');p.setAttribute('d',d);if(cls)p.setAttribute('class',cls);lines.appendChild(p);return p}
// Lines stay in the gaps between cards: out to the right, along (each level at its own height), then down onto the label.
cards.forEach(function(c){if(c.parent===undefined)return;var a=cardOf[c.parent],y=c.y-54+chain(a).length%5*4;c.line=line('M'+(a.x+W)+' '+(a.y+50)+'H'+(a.x+W+20)+'V'+y+'H'+(c.x+14)+'V'+(c.y-32))});
var maxX=Math.max.apply(null,cards.map(function(c){return c.x+W}))+PAD,maxY=Math.max.apply(null,cards.map(function(c){return c.y+H+78}))+PAD;
var k=1,tx=0,ty=0;function draw(){world.style.transform='translate('+tx+'px,'+ty+'px) scale('+k+')'}
function zoom(f,x,y){var n=Math.max(.05,Math.min(2.5,k*f));if(x===undefined){x=view.clientWidth/2;y=view.clientHeight/2}tx=x-(x-tx)*n/k;ty=y-(y-ty)*n/k;k=n;draw()}
function fit(min){var a=view.clientWidth/maxX,b=view.clientHeight/maxY;k=Math.max(min,Math.min(1,a,b));tx=Math.max(0,(view.clientWidth-maxX*k)/2);ty=Math.max(0,(view.clientHeight-maxY*k)/2);draw()}
function show(c){var x=tx+c.x*k,y=ty+c.y*k,m=50;if(x<m)tx+=m-x;else if(x+W*k>view.clientWidth-m)tx-=x+W*k-view.clientWidth+m;if(y<m)ty+=m-y;else if(y+(H+78)*k>view.clientHeight-m)ty-=y+(H+78)*k-view.clientHeight+m;draw()}
var from=null,moved=false,mine=false; // mine: the reader has moved the map
view.addEventListener('pointerdown',function(e){if(e.button)return;from=[e.clientX-tx,e.clientY-ty,e.clientX,e.clientY];moved=false});
addEventListener('pointermove',function(e){if(!from)return;if(!moved&&Math.hypot(e.clientX-from[2],e.clientY-from[3])<5)return;moved=mine=true;view.classList.add('drag');tx=e.clientX-from[0];ty=e.clientY-from[1];draw()});
['pointerup','pointercancel'].forEach(function(n){addEventListener(n,function(){from=null;view.classList.remove('drag')})});
view.addEventListener('wheel',function(e){e.preventDefault();mine=true;var r=view.getBoundingClientRect(),u=e.deltaMode?30:1;if(e.ctrlKey||e.metaKey)zoom(Math.exp(-e.deltaY*u*.006),e.clientX-r.left,e.clientY-r.top);else{tx-=(e.shiftKey?e.deltaY:e.deltaX)*u;ty-=(e.shiftKey?0:e.deltaY)*u;draw()}},{passive:false});
view.addEventListener('focusin',function(e){view.scrollLeft=view.scrollTop=0;var c=cards.filter(function(c){return c.el===e.target})[0];if(c&&!from)show(c)});
$('in').onclick=function(){mine=true;zoom(1.3)};$('out').onclick=function(){mine=true;zoom(1/1.3)};$('fit').onclick=function(){mine=true;fit(.05)};
var only=$('only'),picked=null,extra=[];
function wrong(c){return issuesOf(c).length||crashesOf(c).length}
if(!cards.some(wrong))only.hidden=true;
only.onclick=function(){only.setAttribute('aria-pressed',String(only.getAttribute('aria-pressed')!=='true'));paint()};
function chain(c){var a=[];while(c){a.unshift(c);c=c.parent===undefined?null:cardOf[c.parent]}return a}
function paint(){
  extra.forEach(function(p){p.remove()});extra=[];var f=only.getAttribute('aria-pressed')==='true',path=picked?chain(picked):[],next=picked?exits(picked).map(function(x){return x.card}):[];
  cards.forEach(function(c){var on=path.indexOf(c)>=0;c.el.classList.toggle('on',c===picked);c.el.classList.toggle('dim',picked?!on&&next.indexOf(c)<0:f&&!wrong(c));if(c.line){c.line.setAttribute('class',on?'on':'');if(on)lines.appendChild(c.line)}});
  next.forEach(function(c){if(c.parent===picked.id||path.indexOf(c)>=0)return;var x1=picked.x+W/2,y1=picked.y+H/2,x2=c.x+W/2,y2=c.y+H/2;extra.push(line('M'+x1+' '+y1+'Q'+(x1+x2)/2+' '+(Math.min(y1,y2)-90)+' '+x2+' '+y2,'next'))})}
// Where the taps of a card went, each other card once.
function exits(c){var seen=[],out=[];c.parts.forEach(function(p){byId[p].taps.forEach(function(t){var d=t.to&&cardOf[t.to];if(d&&d!==c&&seen.indexOf(d)<0){seen.push(d);out.push({label:t.label,card:d})}})});return out}
function closeSide(){var was=picked;picked=null;side.hidden=true;paint();if(was)was.el.focus({preventScroll:true})}
function select(c){mine=true;picked=c;side.hidden=false;side.textContent='';side.scrollTop=0;paint();show(c);
  var top=el('div','top'),h=el('h1','',c.id+'. '+c.title),x=el('button','','Đóng');x.onclick=closeSide;top.appendChild(h);top.appendChild(x);side.appendChild(top);
  var act=byId[c.id].activity;if(act)side.appendChild(el('p','muted',act));
  crashesOf(c).forEach(function(z){side.appendChild(el('p','tag bad','Crash: '+z.summary))});
  side.appendChild(el('h2','','Cách tới màn này'));var ol=el('ol');chain(c).forEach(function(z){ol.appendChild(el('li','',z.how))});side.appendChild(ol);
  var taps=[],n=0,pics=el('div');c.parts.forEach(function(p,i){var s=byId[p];if(i)pics.appendChild(el('p','muted','Sau khi cuộn xuống:'));
    var w=el('div','pic');if(s.thumb||s.shot){var im=el('img');im.alt='Ảnh màn '+c.title;im.onerror=function(){im.onerror=null;im.src=s.thumb};im.src=s.shot?encodeURIComponent(s.shot):s.thumb;w.style.aspectRatio=String(s.ratio);w.appendChild(im)}
    s.issues.forEach(function(q){var b=el('div','box'+(q.level==='bad'?' bad':''));b.style.cssText='left:'+q.b[0]*100+'%;top:'+q.b[1]*100+'%;width:'+(q.b[2]-q.b[0])*100+'%;height:'+(q.b[3]-q.b[1])*100+'%';b.appendChild(el('i','',String(++n)));w.appendChild(b)});
    s.taps.forEach(function(t){taps.push({t:t,p:p});var d=el('div','dot '+kind(t,c));d.style.cssText='left:'+t.x*100+'%;top:'+t.y*100+'%';d.title=t.label;w.appendChild(d)});if(w.childNodes.length)pics.appendChild(w)});
  function toggle(name,cls){var b=el('button','',name);b.setAttribute('aria-pressed','true');b.onclick=function(){var off=pics.classList.toggle(cls);b.setAttribute('aria-pressed',String(!off))};return b}
  var row=el('div','row');if(taps.length)row.appendChild(toggle('Điểm đã bấm','no-dots'));if(n)row.appendChild(toggle('Vấn đề giao diện','no-boxes'));side.appendChild(row);
  if(taps.length){var key=el('div','key');[['go','sang màn khác'],['same','không đổi màn'],['left','ra ngoài app'],['crash','crash']].forEach(function(z){if(!taps.some(function(u){return kind(u.t,c)===z[0]}))return;var s=el('span'),d=el('i','dot '+z[0]);s.appendChild(d);s.appendChild(document.createTextNode(z[1]));key.appendChild(s)});side.appendChild(key)}
  side.appendChild(pics);
  var iss=issuesOf(c);if(iss.length){side.appendChild(el('h2','','Vấn đề giao diện ('+iss.length+')'));iss.forEach(function(q,i){var d=el('div','issue');d.appendChild(el('b','',(i+1)+'. '+q.title));d.appendChild(el('div','muted',q.detail));side.appendChild(d)})}
  var ex=exits(c);if(ex.length){side.appendChild(el('h2','','Từ đây đi tới'));ex.forEach(function(z){var b=el('button','next-btn','“'+z.label+'” → '+z.card.id+'. '+z.card.title);b.onclick=function(){select(z.card)};side.appendChild(b)})}
  var same=taps.filter(function(u){return kind(u.t,c)==='same'});if(same.length){side.appendChild(el('h2','','Bấm mà không đổi màn ('+same.length+')'));side.appendChild(el('p','muted',same.map(function(u){return u.t.label}).join(', ')))}}
function kind(t,c){return t.end||(t.to&&cardOf[t.to]!==c?'go':'same')}
addEventListener('keydown',function(e){if(e.key!=='Escape')return;if(picked)closeSide();else if(parent!==window)parent.postMessage('screen-map:close','*')});
view.addEventListener('click',function(e){if(!moved&&picked&&(e.target===view||e.target===world))closeSide()});
if(location.search==='?xem'){document.querySelector('header').style.display='none';$('hint').hidden=true}
// The frame may get its real size only after the page is there.
new ResizeObserver(function(){if(!mine)fit(location.search==='?xem'?.05:.5)}).observe(view);
})();`
