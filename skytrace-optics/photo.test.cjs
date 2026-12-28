const test=require('node:test');
const assert=require('node:assert/strict');
const {readExif,cropRect,measure,settings,difference,record}=require('./photo.js');
const {csvKeys}=require('./atmosphere.js');

function jpeg(le) {
  const buf=Buffer.alloc(96);
  const v=new DataView(buf.buffer,buf.byteOffset,buf.length);
  const u16=(p,n)=>v.setUint16(p,n,le);
  const u32=(p,n)=>v.setUint32(p,n,le);
  u16(0,le?0x4949:0x4d4d); u16(2,42); u32(4,8);
  function entry(p,tag,type,n,value) {
    u16(p,tag); u16(p+2,type); u32(p+4,n);
    if(type===3)u16(p+8,value); else u32(p+8,value);
  }
  u16(8,1); entry(10,0x8769,4,1,26);
  u16(26,3); entry(28,0x8827,3,1,800);
  entry(40,0x829a,5,1,68); entry(52,0x9003,2,20,76);
  u32(68,1);u32(72,2000);
  buf.write('2026:12:01 09:25:00',76);
  return Buffer.concat([Buffer.from([255,216,255,225,0,104]),Buffer.from('Exif\0\0'),buf]);
}
test('camera time, short and rational fields in either byte order',()=>{
  for (const le of [true,false]) {
    const bytes=jpeg(le);
    assert.deepEqual(readExif(bytes),{iso:800,seconds:.0005,taken:'2026-12-01',clock:'09:25:00'});
    for(let n=0;n<bytes.length;n++) assert.deepEqual(readExif(bytes.subarray(0,n)),{});
    bytes.fill(255,16,20);
    assert.deepEqual(readExif(bytes),{});
  }
  assert.deepEqual(readExif(Buffer.from([255,216,255,217])),{});
});
test('copy only usable optical settings',()=>{
  assert.deepEqual(settings({seconds:1/2000,aperture:5.6,focal:400,iso:800}),{shutter:2000,aperture:5.6,focal:400});
  assert.deepEqual(settings({seconds:0,aperture:0,focal:5000}),{});
});
test('crop is bounded even on small portraits',()=>{
  assert.deepEqual(cropRect(100,200,192,0,1),{left:0,top:100,side:100});
  assert.deepEqual(cropRect(400,200,96,1,0),{left:304,top:0,side:96});
});
test('aligned hard edge scores above a gradual transition',()=>{
  function score(row){
    const data=Array.from({length:6},()=>row).flat().flatMap(v=>[v,v,v,255]);
    return {...measure({data,width:6,height:6}),width:6,height:6,side:6};
  }
  const a=score([0,0,0,255,255,255]),b=score([0,0,85,170,255,255]);
  assert.equal(a.variance,255**2/2);
  assert.ok(b.variance<a.variance);
  assert.match(difference(a,b),/−|-/);
  assert.match(difference(a,score(Array(6).fill(50))),/Too little/);
  assert.match(difference(a,{...b,width:7}),/Different/);
  assert.throws(()=>measure({data:[],width:2,height:2}));
});
test('whitelist photo fields and retain columns after legacy records',()=>{
  const row=record({slot:'A',meta:{gps:'secret',filename:'secret',clock:'07:05:13'},
    canvas:{width:90,height:90},metrics:{width:90,height:90,left:0,top:0,side:90,variance:11,contrast:22}});
  assert.ok(!JSON.stringify(row).includes('secret'));
  assert.equal(row.photo_time,'07:05:13');
  const keys=csvKeys([{notes:'legacy'},row]);
  assert.ok(keys.includes('notes') && keys.includes('laplacian_variance'));
});
