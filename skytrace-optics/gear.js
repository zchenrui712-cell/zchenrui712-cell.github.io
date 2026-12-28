'use strict';

const Gear = (() => {
  const sony='https://www.sony.com/electronics/support/';
  const hass='https://cdn.hasselblad.com/';
  const bodies={
    sony:{name:'Sony α1 II',mount:'E',w:35.9,h:24,p:8640,ph:5760,crop:[5616,3744],
      url:sony+'e-mount-body-ilce-1-series/ilce-1m2/specifications'},
    r5:{name:'Sony α7R V',mount:'E',w:35.7,h:23.8,p:9504,ph:6336,crop:[6240,4160],
      url:sony+'e-mount-body-ilce-7-series/ilce-7rm5/specifications'},
    a9:{name:'Sony α9 III',mount:'E',w:35.6,h:23.8,p:6000,ph:4000,
      url:sony+'e-mount-body/ilce-9m3/specifications'},
    hassy:{name:'Hasselblad X2D 100C',mount:'X',w:43.8,h:32.9,p:11656,ph:8742,
      url:hass+'manuals/X2D-100C-User-Manual/User_Manual/X2D_100C_User_Manual_v1_EN.pdf#page=14'},
    x2:{name:'Hasselblad X2D II 100C',mount:'X',w:43.8,h:32.9,p:11656,ph:8742,
      url:hass+'f/77891/x/15b206e1b9/x2d_ii_100c_datasheet_multi_20260416.pdf#page=2'},
    apsc:{name:'Generic APS-C',mount:'Other',w:23.5,h:15.6,p:6000,ph:4000}
  };
  // Only listed combinations are offered. The aperture pair is for the two endpoints.
  function fe(id,name,min,max,wide,long=wide) {
    return {id,name,min,max,wide,long,mount:'E',tc:[1,1.4,2],
      url:sony+'lenses-e-mount-lenses/'+id.toLowerCase()+'/specifications'};
  }
  function xcd(id,name,min,max,wide,long=wide) {
    return {id,name,min,max,wide,long,mount:'X',tc:[1],
      url:'https://www.hasselblad.com/x-system/lenses/'+id+'/'};
  }
  const lenses=[
    fe('SEL100400GM','FE 100–400 mm GM OSS',100,400,4.5,5.6),
    fe('SEL200600G','FE 200–600 mm G OSS',200,600,5.6,6.3),
    fe('SEL70200GM2','FE 70–200 mm GM OSS II',70,200,2.8),
    fe('SEL400800G','FE 400–800 mm G OSS',400,800,6.3,8),
    fe('SEL300F28GM','FE 300 mm GM OSS',300,300,2.8),
    fe('SEL400F28GM','FE 400 mm GM OSS',400,400,2.8),
    fe('SEL600F40GM','FE 600 mm GM OSS',600,600,4),
    xcd('xcd-4-45p','XCD 45P',45,45,4),
    xcd('xcd-20-35e','XCD 20–35E',20,35,3.2,4.5),
    xcd('xcd-35-100e','XCD 35–100E',35,100,2.8,4),
    xcd('xcd-75p','XCD 75P',75,75,3.4),
    xcd('xcd-90v','XCD 90V',90,90,2.5)
  ];
  function sensor(id,crop) {
    const b=bodies[id];
    if (!crop) return b;
    if (!b.crop) throw Error('No crop profile');
    const [p,ph]=b.crop;
    // Approximate an unscaled centre crop at the native pixel pitch.
    return {...b,w:b.w*p/b.p,h:b.h*ph/b.ph,p,ph};
  }
  const round=n=>+n.toFixed(5);
  const range=(min,max)=>min===max?String(min):min+'–'+max;
  const stops=tc=>tc===2?2:tc===1.4?1:0;
  function config(lens,tc,focal,aperture) {
    if (!(lens?.tc||[1]).includes(tc)) throw Error('Unsupported converter');
    const f=round(focal*tc),a=round(aperture*tc);
    const out=!!lens&&(focal<lens.min||focal>lens.max);
    let limit=null,uncertain=false;
    if(lens&&!out) {
      const mid=focal!==lens.min&&focal!==lens.max&&lens.wide!==lens.long;
      limit=focal===lens.max?lens.long:lens.wide;
      uncertain=mid&&aperture>=lens.wide&&aperture<lens.long;
    }
    const tooWide=limit!==null&&aperture<limit;
    return {f,aperture:a,tc,out,tooWide,uncertain,limit};
  }
  function compare(id,lens,scene,calculate) {
    return (bodies[id].crop?[false,true]:[false]).flatMap(crop=>
      (lens?.tc||[1]).map(tc=>{
        const c=sensor(id,crop),kit=config(lens,tc,scene.f,scene.aperture);
        return {crop,tc,kit,stats:calculate({...scene,...c,...kit})};
      }));
  }
  return {bodies,lenses,sensor,config,compare,range,round,stops};
})();
if(typeof module!=='undefined') module.exports=Gear;
