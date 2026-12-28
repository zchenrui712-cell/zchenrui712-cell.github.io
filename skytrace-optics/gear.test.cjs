const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const Gear=require('./gear.js');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const context={Gear,module:{exports:{}}};
vm.runInNewContext(html.split('<script>').at(-1).split('</script>')[0],context);
const {calculate}=context.module.exports;
const scene={L:66.8,d:1500,f:400,angle:90,v:250,N:2000,r:.8,tol:2,tracking:0,aperture:5.6};
const lens=Gear.lenses[0];
const setups=Gear.compare('sony',lens,scene,calculate);
test('initial A350 geometry matches the published example',()=>{
  const {stats}=setups[0];
  assert.equal((stats.fill*100).toFixed(1),'49.6');
  assert.equal(Math.round(stats.px),4287);
  assert.equal(stats.blur.toFixed(2),'2.23');
});
test('crop preserves subject pixels, blur and horizontal pitch',()=>{
  assert.equal(setups.length,6);
  for(let i=0;i<3;i++) {
    const a=setups[i].stats,b=setups[i+3].stats;
    assert.ok(b.fill>a.fill);
    for(const k of ['px','blur','airyPx'])assert.ok(Math.abs(a[k]-b[k])<1e-8);
  }
  assert.equal(Gear.sensor('r5',true).p,6240);
  assert.throws(()=>Gear.sensor('hassy',true));
});
test('teleconverter scales focal length, motion and f-number once',()=>{
  const [a,b,c]=setups;
  assert.equal(b.kit.f,560);
  assert.equal(c.kit.f,800);
  assert.equal(c.kit.aperture,11.2);
  assert.equal(c.stats.blur,a.stats.blur*2);
  assert.equal(c.stats.airyPx,a.stats.airyPx*2);
  assert.ok(c.stats.fill<1&&setups[5].stats.fill>1);
});
test('available converter options are scoped to each lens',()=>{
  assert.throws(()=>Gear.config(null,2,400,5.6));
  for(const l of Gear.lenses) {
    assert.ok(l.url.startsWith('https://'));
    assert.ok(l.min<=l.max&&l.wide<=l.long);
    if(l.mount==='X')assert.throws(()=>Gear.config(l,1.4,l.max,l.long));
  }
  assert.equal(new Set(Gear.lenses.map(l=>l.id)).size,Gear.lenses.length);
  assert.equal(Gear.compare('apsc',null,scene,calculate).length,1);
});
test('variable aperture warns without inventing intermediate limits',()=>{
  assert.ok(Gear.config(lens,1,400,4.5).tooWide);
  assert.ok(Gear.config(lens,1,180,5).uncertain);
  assert.ok(!Gear.config(lens,1,180,5.6).uncertain);
  assert.ok(Gear.config(lens,1,401,8).out);
});
test('each referenced UI element exists once',()=>{
  const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(x=>x[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const [,id] of html.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(id),id);
});
