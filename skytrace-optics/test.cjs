// Run with node --test skytrace-optics/test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const {lowPath,assess,daylight,unpack,csvKeys,sample} = require('./atmosphere.js');

test('path below the reference layer is symmetric and bounded', () => {
  assert.equal(lowPath(1500,1.6,20).toFixed(1),'684.8');
  assert.equal(lowPath(1500,20,1.6).toFixed(1),'684.8');
  assert.equal(lowPath(400,12,14),0);
  assert.equal(lowPath(30,5,5),30);
  assert.equal(lowPath(30,10,10),0);
  assert.equal(lowPath(20,10,2),20);
  assert.equal(lowPath(4,0,9),null);
  assert.equal(lowPath(300,null,9),null);
  assert.equal(lowPath(-1,4,4),null);
});

test('exposure bands and missing readings', () => {
  const risk=(surface,path)=>assess({air:20,surface},path).band;
  assert.equal(risk(35,0),'Lower');
  assert.equal(risk(23,100),'Watch');
  assert.equal(risk(28,499),'Watch');
  assert.equal(risk(28,500),'Elevated');
  assert.equal(risk(17,900),'Inversion');
  assert.equal(risk(null,500),'Unavailable');
  assert.equal(risk(30,null),'Unavailable');
  assert.equal(assess({air:0,surface:0},500).gap,0);
});

test('daylight choice skips nights, inversions and gaps, breaking ties by time', () => {
  const rows=[0,-5,null,10,5,5].map((surface,i)=>({air:0,surface,day:+(i>0)}));
  assert.equal(daylight(rows,600),4);
  assert.equal(daylight(rows.slice(0,3),600),-1);
  assert.equal(daylight(rows,null),-1);
  assert.equal(daylight(sample(),600),6);
});

test('24 full UTC hours, including a local date boundary, without treating missing readings as zeros', () => {
  const time=Array.from({length:27},(_,i)=>1775304000+3600*i);
  const hourly={time,temperature_2m:time.map((_,i)=>i),soil_temperature_0cm:time.map(()=>25)};
  hourly.soil_temperature_0cm[1]=null;
  const data={timezone:'Australia/Sydney',hourly};
  const rows=unpack(data,time[0]*1000+1234);
  assert.equal(rows.length,24);
  assert.equal(rows[0].trend,1);
  assert.equal(rows[0].time,time[1]);
  assert.equal(rows[23].time,time[24]);
  assert.equal(assess(rows[0],600).band,'Unavailable');
  assert.throws(()=>unpack(data,time[6]*1000));
  hourly.time[4]+=3600;
  assert.throws(()=>unpack(data,time[0]*1000));
  assert.throws(()=>unpack({},0));
});

test('CSV includes added columns even when a v0.2 record comes first', () => {
  assert.deepEqual(csvKeys([{date:'A',notes:''},{date:'B',surface_temp_c:30,heat_screen:'Watch'}]),
                   ['date','notes','surface_temp_c','heat_screen']);
});
