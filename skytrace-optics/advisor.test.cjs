const test=require('node:test');
const assert=require('node:assert/strict');
const Gear=require('./gear.js');
const {plan,pages}=require('./advisor.js');
const html=require('node:fs').readFileSync(__dirname+'/index.html','utf8');
const context={Gear,module:{exports:{}}};
require('node:vm').runInNewContext(html.split('<script>').at(-1).split('</script>')[0],context);
const {calculate}=context.module.exports;
const run=(opts={},lens=Gear.lenses[0],limit=8000,include=true,sensor=Gear.bodies.sony)=>
  plan({L:66.8,d:1500,f:400,angle:90,v:250,N:2000,r:.8,tol:2,tracking:0,aperture:5.6,...opts},
       lens,sensor,limit,include,calculate,Gear);
test('all tool keys correspond to sections',()=>{
  assert.equal(pages.length,9);
  for(const [id] of pages)assert.ok(html.includes('<section id="'+id+'"'));
});
test('A350 reference is feasible with 2x and retains the bare lens option',()=>{
  const rows=run(),best=rows[0];
  assert.equal(best.tc,2);
  assert.equal(best.kit.aperture,11.2);
  assert.ok(best.stats.fill<=.8&&best.stats.fill>.799);
  assert.equal(best.N,4000);
  assert.ok(best.stats.blur<=2);
  assert.equal(run({},undefined,8000,false)[0].kit.f,400);
});
test('manual focal length, prime and unavailable converter',()=>{
  const [row]=run({f:350},null);
  assert.equal(row.kit.f,350);
  assert.equal(run({},Gear.lenses[4])[0].focal,300);
  assert.equal(run({},Gear.lenses[7],8000,true,Gear.bodies.hassy).length,1);
});
test('edge-on, clipping and shutter limit',()=>{
  assert.equal(run({angle:0}).length,0);
  assert.ok(run({d:10}).every(row=>row.clipped));
  assert.ok(run({},undefined,1000).every(row=>row.slow&&row.N===1000));
  assert.equal(run({tracking:100})[0].N,2000);
});
test('matching framing without a converter wins, full and cropped',()=>{
  assert.equal(run({r:.42})[0].tc,1);
  const cropped=run({},undefined,8000,true,Gear.sensor('sony',true));
  assert.equal(cropped[0].tc,1.4);
  assert.ok(cropped[0].stats.fill>.799);
});
test('no prescribed aperture wider than supported at any zoom position',()=>{
  for(const lens of Gear.lenses)for(const r of [.1,.4,.8,1]){
    for(const x of run({r,aperture:1},lens)){
      assert.ok(!x.kit.out&&!x.kit.tooWide&&!x.kit.uncertain);
    }
  }
});
