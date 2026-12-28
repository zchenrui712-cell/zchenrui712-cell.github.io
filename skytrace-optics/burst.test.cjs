const {test}=require('node:test');
const assert=require('node:assert/strict');
const B=require('./burst.js');
const w=480,h=320;
function chart(shift=()=>[0,0]) {
  const data=new Uint8Array(w*h).fill(96);
  let state=135;
  B.grid(w,h).forEach(({x,y},k)=>{
    const [dx,dy]=shift(k);
    for(let j=-14;j<=14;j++)for(let i=-14;i<=14;i++) {
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      data[(y+j+dy)*w+x+i+dx]=state>>>24;
    }
  });
  return data;
}
const ref=chart(),run=f=>B.analyse(ref,chart(f),w,h);
test('removes a known common translation, without losing its sign',()=>{
  const s=run(()=>[3,-4]);
  assert.equal(s.count,24);
  assert.equal(s.dx,3);assert.equal(s.dy,-4);assert.equal(s.rms,0);
});
test('recovers independent alternating local shifts on top of drift',()=>{
  const s=run(k=>[2+(k%2?3:-3),-1]);
  assert.equal(s.count,24);assert.equal(s.dx,2);assert.equal(s.dy,-1);
  assert.equal(s.rms,3);
});
test('rejects untextured scenes, repeated patterns and search boundary',()=>{
  assert.equal(B.analyse(ref,new Uint8Array(w*h),w,h).rms,null);
  const stripes=ref.map((v,i)=>i%2*255);
  assert.equal(B.analyse(stripes,stripes,w,h).count,0);
  assert.equal(run(()=>[8,0]).rms,null);
  assert.throws(()=>B.grid(180,320));
  assert.throws(()=>B.analyse(ref,ref,w,h+1));
});
test('does not confuse missing measurements with zero or export filenames',()=>{
  const data={w,h,width:w,height:h,demo:true,rows:[
    {rms:null,detail:15,name:'private.jpg'},{...run(()=>[0,0]),detail:8},
    {...run(k=>[0,k%2?2:-2]),detail:9},{...run(()=>[8,0]),detail:1}]};
  const s=B.summary(data);
  assert.equal(s.burst_valid,2);assert.equal(s.burst_residual_px,1);
  assert.equal(s.burst_laplacian,8.5);
  const csv=B.frameCSV(data);assert.equal(csv.split('\r\n').length,5);
  assert.ok(csv.includes('synthetic,4,rejected')&&!csv.includes('private'));
});
test('paired field groups require measurements and exclude plans and dry runs',()=>{
  const r={record_type:'burst',sequence_id:'A',site_target:'tower',date:'2026-12-28',temp_c:0,observed_surface_c:1,burst_residual_px:0};
  const groups=B.series([r,{...r,site_target:'other'},{...r,sequence_id:'PLAN1'},{...r,sequence_id:'test-2'},
    {...r,observed_surface_c:''},{...r,record_type:'fixed'},{...r,sequence_id:'B'}]);
  assert.deepEqual(groups.map(a=>a.length),[2,1]);
  assert.equal(B.correlation([0,1,2],[2,1,0]),-1);
  assert.equal(B.correlation([0,1,2],[2,2,2]),null);
  assert.equal(B.correlation([0,1],[2,1]),null);
});
