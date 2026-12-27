import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=(p)=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const html=source('POS/work/index.html');
const bridge=source('POS/work/work-canon-bridge.js');
const host=source('POS/js/work-host.js');
const pos=source('POS/index.html');

test('WORK preserves the supplied design modules',()=>{
  for(const id of ['openMenu','drawer','workChat','chatComposeForm','brainLevelsButton','workDictation','workVoice','voiceMic','voiceStop','attachButton','modelOptions','voiceHistoryPanel']){
    assert.match(html,new RegExp('id="'+id+'"'),id);
  }
  for(const label of ['Flash','Pro','Ultra','NUEVO AMANECER','Aurora']){
    assert.ok(html.toLowerCase().includes(label.toLowerCase()),label);
  }
});
test('WORK is added in isolation without replacing canonical sales UI',()=>{
  assert.match(pos,/src="js\/work-host\.js" defer/);
  assert.match(host,/frame\.src='work\/index\.html'/);
  assert.match(host,/allowedPages/);
  assert.match(host,/event\.origin!==root\.location\.origin/);
  assert.match(html,/src="work-canon-bridge\.js" defer/);
});
test('WORK does not present the sample values as canonical data',()=>{
  assert.match(bridge,/v\.textContent='—'/);
  assert.match(bridge,/rows\.forEach\(function\(row\)\{row\.remove\(\);\}\)/);
  assert.match(bridge,/no se mostrarán operaciones de ejemplo/i);
});
test('WORK is the hosted phone Inicio; desktop restores the original dashboard',()=>{
  assert.match(host,/var featureEnabled = hosted/);
  assert.doesNotMatch(host,/mode === '0'/);
  assert.match(host,/if \(hosted && !desktopHome\(\)\) return;/);
  assert.match(host,/root\.goPage\(id\)/);
  assert.doesNotMatch(bridge,/closeMain|Volver al POS|post\('close'\)/);
  assert.match(pos,/src="js\/work-host\.js" defer/);
});
test('WORK cannot create unapproved operations from the iframe',()=>{
  assert.match(host,/NA_ROLES\.api\('\/auth\/assistant\/chat'/);
  assert.doesNotMatch(host,/\/commands\//);
  assert.doesNotMatch(bridge,/\/commands\//);
  assert.match(bridge,/Generación de imágenes pendiente/);
  assert.match(bridge,/VOZ POR TURNOS/);
});

test('WORK embebido no responde con el simulador ni promete cambiar modelos',()=>{
  assert.match(html,/if\(window\.parent!==window\)\{/);
  assert.match(html,/WORK no ha conectado con CANON/);
  assert.match(bridge,/Flash, Pro y Ultra son solo visuales/);
  assert.match(bridge,/modelo lo elige el servidor/);
});


function homeFixture(width, {hosted=true, confirmed=true, search=''}={}) {
  const elements=new Map(), events={}, classes=new Set(['na-work-pre']), bodyClasses=new Set();
  const list=s=>({contains:n=>s.has(n),add:(...n)=>n.forEach(x=>s.add(x)),remove:(...n)=>n.forEach(x=>s.delete(x))});
  function el(tag) {
    const node={tag,hidden:false,children:[],classList:list(new Set()),attrs:{},handlers:{},
      setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,f){this.handlers[k]=f;},
      appendChild(n){this.children.push(n);if(n.id)elements.set(n.id,n);},
      remove(){if(this.id)elements.delete(this.id);},
      contentWindow:{postMessage(){}},querySelector(){return null;}};
    return node;
  }
  const home=el('main');home.id='pageMenu';home.classList.add('active');elements.set(home.id,home);
  const doc={readyState:'complete',documentElement:{classList:list(classes)},head:el('head'),body:el('body'),createElement:el,
    getElementById:id=>elements.get(id)||null,querySelectorAll:()=>[],addEventListener(){}};
  doc.body.classList=list(bodyClasses);
  const root={document:doc,NA_HOSTED_CONFIG:hosted?{environment:'production'}:undefined,NA_ROLES:{confirmed,role:'owner',deviceId:'test',isOwner:()=>true},
    location:{origin:'https://test.invalid',search},matchMedia:q=>({matches:width>=768}),
    setTimeout(){return 1},setInterval(){return 1},addEventListener:(name,fn)=>events[name]=fn,goPage(){return true}};
  vm.runInNewContext(host,{window:root,URLSearchParams});
  return {root,doc,home,events,classes,bodyClasses,elements,overlay:()=>elements.get('naWorkOverlay'),launcher:()=>elements.get('naWorkLauncher')};
}

test('hosted Inicio chooses original desktop at 768+ and WORK on phone without exposing mobile legacy',()=>{
  for(const w of [320,390,767]){
    const f=homeFixture(w);
    assert.ok(f.overlay(),w+' should open WORK');
    assert.equal(f.launcher().hidden,true);
    const frame=f.overlay().children[0];
    f.events.message({origin:f.root.location.origin,source:frame.contentWindow,data:{type:'na-work:close'}});
    assert.ok(f.overlay(),'mobile stale close must be rejected');
  }
  for(const w of [768,1024,1366,1920]){
    const f=homeFixture(w);
    assert.equal(f.overlay(),undefined,w+' original dashboard visible');
    assert.equal(f.classes.has('na-work-pre'),false);
    assert.equal(f.launcher().hidden,false);
    f.launcher().handlers.click();
    assert.ok(f.overlay(),'WORK remains available on desktop');
    const frame=f.overlay().children[0];
    f.events.message({origin:f.root.location.origin,source:frame.contentWindow,data:{type:'na-work:navigate',page:'pageMenu'}});
    assert.equal(f.overlay(),undefined,'Inicio returns to the original PC dashboard');
    assert.equal(f.launcher().hidden,false);
  }
});

test('desktop launcher requires confirmed hosted session; local explicit WORK remains available',()=>{
  const f=homeFixture(1366,{confirmed:false});
  assert.equal(f.overlay(),undefined);
  assert.equal(f.launcher().hidden,true);
  f.root.NA_ROLES.confirmed=true;f.events['na:role']();
  assert.equal(f.launcher().hidden,false);
  assert.ok(homeFixture(1366,{hosted:false,search:'?work=1'}).overlay());
});
