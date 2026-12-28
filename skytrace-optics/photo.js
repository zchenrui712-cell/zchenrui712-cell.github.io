'use strict';

const PhotoLab = (() => {
  // Read selected TIFF fields in a bounded EXIF segment. Never walk GPS, MakerNote or thumbnails.
  const tagNames = new Map([
    [0x010f,'make'],[0x0110,'model'],[0xa434,'lens'],[0x829a,'seconds'],
    [0x829d,'aperture'],[0x8827,'iso'],[0x8833,'isoSpeed'],[0x920a,'focal'],[0x9003,'taken']
  ]);

  function tiff(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const marker = view.getUint16(0);
    if (marker !== 0x4949 && marker !== 0x4d4d) return {};
    const le = marker === 0x4949;
    const u16 = p => view.getUint16(p, le);
    const u32 = p => view.getUint32(p, le);
    if (u16(2) !== 42) return {};
    const result = {};
    function directory(p, root) {
      if (p < 8 || p + 2 > bytes.length) return;
      const count = u16(p);
      if (count > 1024 || p + 2 + 12*count > bytes.length) return;
      let sub = 0;
      for (let i=0; i<count; i++) {
        const pos=p+2+i*12, tag=u16(pos), type=u16(pos+2), n=u32(pos+4), field=pos+8;
        if (root && tag===0x8769 && type===4 && n===1) sub=u32(field);
        const key=tagNames.get(tag);
        if (!key || !n) continue;
        if (['model','make','lens','taken'].includes(key)) {
          if (type!==2 || n>512) continue;
          const start=n>4?u32(field):field;
          if (start+n>bytes.length) continue;
          const str=new TextDecoder().decode(bytes.subarray(start,start+n)).split('\0')[0]
            .replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,140);
          if (key==='taken') {
            const match=/^(\d{4}):(\d\d):(\d\d) /.exec(str);
            if (match) {
              result.taken=match.slice(1).join('-');
              if (/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(str.slice(11))) result.clock=str.slice(11);
            }
          } else if (str) result[key]=str;
        } else if (n===1) {
          let value;
          if (type===3) value=u16(field);
          if (type===4) value=u32(field);
          if (type===5 && u32(field)+8<=bytes.length) {
            const q=u32(field);
            value=u32(q)/u32(q+4);
          }
          if (Number.isFinite(value) && value>0) result[key]=value;
        }
      }
      if (root && sub) directory(sub,false);
    }
    directory(u32(4),true);
    if (result.isoSpeed && (!result.iso || result.iso===65535)) result.iso=result.isoSpeed;
    delete result.isoSpeed;
    return result;
  }

  function readExif(bytes) {
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
    const at=(p,s)=>[...s].every((c,i)=>bytes[p+i]===c.charCodeAt(0));
    const parse=(start,end)=>end<=bytes.length?tiff(bytes.subarray(start+(at(start,'Exif\0\0')?6:0),end)):{};
    try {
      if (at(0,'\xff\xd8')) {
        let p=2;
        while (p<bytes.length && bytes[p]===255) {
          while (bytes[p]===255) p++;
          const id=bytes[p++];
          if (id===0xda || id===0xd9) break;
          const n=v.getUint16(p);
          if (n<2 || p+n>bytes.length) break;
          if (id===0xe1 && at(p+2,'Exif\0\0')) return parse(p+2,p+n);
          p+=n;
        }
      } else if (at(0,'RIFF') && at(8,'WEBP')) {
        for (let p=12;p+8<=bytes.length;) {
          const n=v.getUint32(p+4,true);
          if (at(p,'EXIF')) return parse(p+8,p+8+n);
          p+=8+n+(n%2);
        }
      } else if (at(0,'\x89PNG\r\n\x1a\n')) {
        for (let p=8;p+12<=bytes.length;) {
          const n=v.getUint32(p);
          if (at(p+4,'eXIf')) return parse(p+8,p+8+n);
          p+=12+n;
        }
      }
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
    return {};
  }

  function cropRect(width,height,size,x,y) {
    const side=Math.min(width,height,size);
    const origin=(t,length)=>Math.max(0,Math.min(length-side,Math.round(t*length-side/2)));
    return {left:origin(x,width),top:origin(y,height),side};
  }

  // Population variance of the 4-neighbour Laplacian on 8-bit display luma.
  function measure({data,width,height}) {
    if (width<3 || height<3 || data.length!==4*width*height) throw Error('Invalid patch');
    const luma=new Float32Array(width*height);
    let sum=0, sum2=0, lap=0, lap2=0;
    for (let i=0;i<luma.length;i++) {
      const j=4*i;
      const y=luma[i]=0.2126*data[j]+0.7152*data[j+1]+0.0722*data[j+2];
      sum+=y; sum2+=y*y;
    }
    for (let y=1;y<height-1;y++) for (let x=1;x<width-1;x++) {
      const i=y*width+x;
      const d=luma[i-1]+luma[i+1]+luma[i-width]+luma[i+width]-4*luma[i];
      lap+=d; lap2+=d*d;
    }
    const n=(width-2)*(height-2), m=luma.length;
    return {variance:Math.max(0,lap2/n-(lap/n)**2),contrast:Math.sqrt(Math.max(0,sum2/m-(sum/m)**2))};
  }

  function settings(meta) {
    const result={};
    const add=(key,v,min,max)=>{ if (Number.isFinite(v) && v>=min && v<=max) result[key]=+v.toFixed(6); };
    add('focal',meta.focal,1,3000);
    add('aperture',meta.aperture,0.7,64);
    add('shutter',1/meta.seconds,1,100000);
    return result;
  }

  function difference(a,b) {
    if (!a||!b) return 'Add a second frame to compare the same detail.';
    if (a.width!==b.width || a.height!==b.height || a.side!==b.side)
      return 'Different image sizes. Use matched exports for a numerical comparison.';
    if (Math.min(a.contrast,b.contrast)<5 || Math.min(a.variance,b.variance)<0.01)
      return 'Too little detail for a stable comparison. Select lettering or another textured area.';
    const diff=(b.variance/a.variance-1)*100;
    return 'B vs A · '+(diff>0?'+':'')+diff.toFixed(1)+'% in local Laplacian variance.';
  }

  function record(item) {
    const m=item.meta, r=item.metrics;
    return {
      photo_slot:item.slot, photo_camera:[m.make,m.model].filter(Boolean).join(' '),
      photo_lens:m.lens||'', photo_date:m.taken||'', photo_time:m.clock||'', photo_iso:m.iso??'',
      photo_focal_mm:m.focal??'', photo_aperture:m.aperture??'', photo_shutter_s:m.seconds??'',
      photo_width:r.width, photo_height:r.height, analysis_width:item.canvas.width,
      analysis_height:item.canvas.height, patch_x:r.left, patch_y:r.top, patch_side_px:r.side,
      laplacian_variance:+r.variance.toFixed(4), luma_sd:+r.contrast.toFixed(4),
      photo_method:'v0.4-laplacian-4'
    };
  }
  return {readExif,cropRect,measure,settings,difference,record};
})();
if (typeof module!=='undefined') module.exports=PhotoLab;

if (typeof document !== 'undefined') {
  const byId = id=>document.getElementById(id);
  const lab=byId('photos'), status=byId('ph-status'), picker=byId('ph-files');
  const attachment=byId('ph-attach'), target=byId('ph-choice');
  let request=0, replace=null, sample=false;
  const slots=['A','B'].map((slot,i)=>{
    const root=byId('ph-card').content.firstElementChild.cloneNode(true);
    byId('ph-slots').append(root);
    const q=selector=>root.querySelector(selector);
    const panel={slot,root,q,canvas:q('.ph-preview'),x:.5,y:.5,metrics:null,meta:{}};
    const frame=q('.ph-frame');
    frame.setAttribute('aria-label','Frame '+slot+'. Click a detail or use arrow keys to move the crop.');
    q('.ph-replace').onclick=()=>choose(i);
    q('.ph-apply').onclick=()=>apply(panel);
    q('.ph-save').onclick=()=>{
      const mode=byId('obs-kind');
      if(mode.value==='burst') {
        mode.value='fixed';
        mode.dispatchEvent(new Event('change'));
      }
      target.value=slot;
      attachment.checked=true;
      fieldSummary();
      location.hash='field';
    };
    frame.addEventListener('click',e=>{
      const rect=panel.canvas.getBoundingClientRect();
      move(panel,(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
    });
    frame.addEventListener('keydown',e=>{
      const step={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
      if (!step || !panel.metrics) return;
      e.preventDefault();
      const n=e.shiftKey?20:4, {left,top,side}=panel.metrics;
      move(panel,(left+side/2+n*step[0])/panel.canvas.width,(top+side/2+n*step[1])/panel.canvas.height);
    });
    return panel;
  });

  function reset(p) {
    p.canvas.width=p.q('.ph-loupe').width=1;
    p.metrics=null; p.x=p.y=.5; p.meta={};
    p.q('h3').textContent='Frame '+p.slot;
    p.q('.ph-replace').textContent='Add '+p.slot;
    p.q('.ph-result').hidden=true;
    p.q('.ph-blank').hidden=false;
    for (const c of ['.ph-camera','.ph-exif','.ph-message']) p.q(c).textContent='';
  }

  function move(p,x,y) {
    for (const other of slots) {
      if (other!==p && !byId('ph-lock').checked) continue;
      other.x=Math.min(1,Math.max(0,x)); other.y=Math.min(1,Math.max(0,y));
    }
    refresh();
  }

  function renderPatch(p) {
    const {width:w,height:h}=p.canvas;
    const {left,top,side}=PhotoLab.cropRect(w,h,+byId('ph-size').value,p.x,p.y);
    const patch=p.canvas.getContext('2d').getImageData(left,top,side,side);
    const {variance,contrast}=PhotoLab.measure(patch);
    p.metrics={left,top,side,variance,contrast,width:p.width,height:p.height};
    const loupe=p.q('.ph-loupe');
    loupe.width=side; loupe.height=side;
    loupe.getContext('2d').putImageData(patch,0,0);
    Object.assign(p.q('.ph-marker').style,{
      left:100*left/w+'%',top:100*top/h+'%',width:100*side/w+'%',height:100*side/h+'%'
    });
    p.q('.ph-score').textContent=variance.toFixed(2);
    p.q('.ph-contrast').textContent='Contrast '+contrast.toFixed(1);
    p.q('.ph-pixels').textContent=side+' × '+side+' px';
  }

  function fieldSummary() {
    const p=slots.find(s=>s.slot===target.value && s.metrics);
    const ok=!!p && !sample;
    if (!ok) attachment.checked=false;
    attachment.disabled=!ok;
    target.hidden=!ok;
    byId('use-date').hidden=!(ok && p.meta.taken);
    byId('use-date').onclick=()=>{
      if (!ok || !p.meta.taken) return;
      byId('obsdate').value=p.meta.taken;
      byId('obs-time').value=p.meta.clock||'';
      byId('obsstatus').textContent='Copied camera clock. Check the local time zone.';
    };
    byId('ph-field-info').textContent=ok ?
      'Frame '+p.slot+' · '+p.metrics.side+' px crop · variance '+p.metrics.variance.toFixed(2)+
        '. Check the model inputs and observation date separately.' :
      'Choose your own photo to include its measurements. Example data stays out of the log.';
  }

  function refresh() {
    attachment.checked=false;
    for (const [i,p] of slots.entries()) {
      if (p.metrics) renderPatch(p);
      target.options[i].disabled=!p.metrics;
    }
    if (target.selectedIndex<0 || target.selectedOptions[0]?.disabled)
      target.selectedIndex=slots.findIndex(s=>s.metrics);
    fieldSummary();
    byId('ph-credit').hidden=!sample;
    byId('ph-delta').textContent=slots.some(s=>s.metrics)?PhotoLab.difference(...slots.map(s=>s.metrics)):'';
  }

  window.photoSnapshot=()=>{
    const p=slots.find(s=>s.slot===target.value);
    return !sample && attachment.checked && p?.metrics ? PhotoLab.record(p) : {};
  };

  function apply(p) {
    const inputs=PhotoLab.settings(p.meta);
    window.prepareExifSettings?.();
    const keys=[];
    for (const [key,v] of Object.entries(inputs)) {
      byId(key).value=v;
      byId(key).dispatchEvent(new Event('input',{bubbles:true}));
      keys.push({shutter:'shutter',focal:'focal length',aperture:'aperture'}[key]);
    }
    p.q('.ph-message').textContent='Copied '+keys.join(', ')+'. Check camera, lens and distance in the optical engine.';
    byId('ph-applied').textContent='From frame '+p.slot+' · '+keys.join(', ')+'. Using manual lens values with no converter. Check sensor mode and distance.';
    location.hash='engine';
  }

  function present(p,name,meta) {
    p.metrics={}; p.meta=meta;
    p.q('h3').textContent=p.slot+'  /  '+name;
    p.q('.ph-replace').textContent='Replace '+p.slot;
    p.q('.ph-blank').hidden=true;
    p.q('.ph-result').hidden=false;
    p.q('.ph-message').textContent='';
    const dim=p.width+' × '+p.height+' px';
    const camera=[meta.make,meta.model,meta.lens].filter(Boolean).join(' · ');
    p.q('.ph-camera').textContent=[dim,camera].filter(Boolean).join(' · ');
    const details=[];
    if (meta.focal) details.push(+meta.focal.toFixed(2)+' mm');
    if (meta.aperture) details.push('f/'+(+meta.aperture.toFixed(2)));
    if (meta.seconds) details.push(meta.seconds<.5?'1/'+(+(1/meta.seconds).toFixed(2))+' s':meta.seconds+' s');
    if (meta.iso) details.push('ISO '+meta.iso);
    if (meta.taken) details.push([meta.taken,meta.clock].filter(Boolean).join(' '));
    p.q('.ph-exif').textContent=sample?(p.slot==='A'?'Reference photo':'Simulated 5 × 5 box blur'):
      details.join(' · ') || 'No exposure tags found. Crop analysis is available.';
    p.q('.ph-apply').hidden=sample||!Object.keys(PhotoLab.settings(meta)).length;
    p.q('.ph-save').hidden=sample;
  }

  function paint(p,image) {
    const w=image.width,h=image.height;
    if (Math.min(w,h)<16) throw Error('Select an image at least 16 pixels on each side.');
    const scale=Math.min(1,2048/Math.max(w,h));
    if (Math.min(w,h)*scale<8) throw Error('This panorama is too narrow for analysis.');
    p.width=w; p.height=h;
    p.canvas.width=Math.round(w*scale); p.canvas.height=Math.round(h*scale);
    const c=p.canvas.getContext('2d',{willReadFrequently:true});
    c.fillStyle='#fff'; c.fillRect(0,0,p.canvas.width,p.canvas.height);
    c.imageSmoothingQuality='high';
    c.drawImage(image,0,0,p.canvas.width,p.canvas.height);
  }

  // Known change to the same public reference, with no external image service.
  function blur(canvas) {
    const {width:w,height:h}=canvas, ctx=canvas.getContext('2d');
    const frame=ctx.getImageData(0,0,w,h), d=frame.data;
    for (const stride of [4,w*4]) {
      const src=d.slice();
      for (let y=2;y<h-2;++y) for (let x=2;x<w-2;++x) {
        for (let i=(w*y+x)*4,k=i+3;i<k;++i) {
          d[i]=(src[i-2*stride]+src[i-stride]+src[i]+src[i+stride]+src[i+2*stride])/5;
        }
      }
    }
    ctx.putImageData(frame,0,0);
  }

  async function decode(file) {
    if (file.size>64*1024*1024) throw Error('Maximum file size is 64 MiB. Export a smaller JPEG.');
    const bytes=new Uint8Array(await file.slice(0,16*1024*1024).arrayBuffer());
    const v=new DataView(bytes.buffer);
    if (bytes.length<12 || !(v.getUint16(0)===0xffd8 || v.getUint32(0)===0x89504e47 ||
        (v.getUint32(0)===0x52494646 && v.getUint32(8)===0x57454250))) {
      throw Error('Use a JPEG, PNG or WebP export.');
    }
    const meta=PhotoLab.readExif(bytes);
    const image=await createImageBitmap(file,{imageOrientation:'from-image'});
    return {image,meta};
  }

  async function example() {
    const id=++request;
    slots.forEach(reset); sample=false; refresh();
    status.textContent='Loading the aircraft example…';
    try {
      const response=await fetch('../assets/airbus-a320-sharklets.jpg');
      if (!response.ok) throw Error();
      const {image}=await decode(await response.blob());
      try {
        if (id!==request) return;
        sample=true;
        for (const p of slots) {
          paint(p,image);
          if (p.slot==='B') blur(p.canvas);
          p.x=.282; p.y=.47;
          present(p,p.slot==='A'?'Reference':'Simulated blur',{});
        }
        status.textContent='Example pair · Select the lettering, windows or sky to see how texture affects the result.';
        refresh();
      } finally {image.close();}
    } catch {
      if (id===request) {
        slots.forEach(reset); sample=false; refresh();
        status.textContent='Example unavailable. Choose local photos instead.';
      }
    }
  }

  async function openFiles(list,index) {
    const files=Array.from(list);
    if (!files.length) return;
    if (files.length>2) {status.textContent='Select at most two photos.';return;}
    const id=++request;
    if (files.length===2 || index===null || sample) slots.forEach(reset);
    sample=false; refresh();
    const problems=[];
    for (const [i,file] of files.entries()) {
      const p=slots[files.length===2?i:index??0];
      reset(p); refresh();
      status.textContent='Reading frame '+p.slot+' locally…';
      try {
        const {image,meta}=await decode(file);
        try {
          if (id!==request) return;
          paint(p,image);
          const other=slots.find(s=>s!==p && s.metrics);
          if (other && byId('ph-lock').checked) {p.x=other.x;p.y=other.y;}
          present(p,file.name,meta);
        } finally {image.close();}
      } catch (e) {
        if (id!==request) return;
        problems.push(p.slot+' · '+(e.name==='Error'?e.message:'Could not decode this file. Try a smaller JPEG.'));
      }
      refresh();
    }
    status.textContent=problems.join(' ');
  }

  function choose(index) {
    replace=index;
    picker.multiple=index===null;
    picker.value='';
    picker.click();
  }
  picker.onchange=()=>openFiles(picker.files,replace);
  lab.ondragover=e=>e.preventDefault();
  lab.ondrop=e=>{
    e.preventDefault();
    const i=slots.findIndex(p=>p.root.contains(e.target));
    openFiles(e.dataTransfer.files,i===-1?null:i);
  };
  byId('ph-open').onclick=()=>choose(null);
  byId('ph-demo').onclick=example;
  byId('ph-clear').onclick=()=>{
    request++; slots.forEach(reset); sample=false; picker.value='';
    status.textContent=''; refresh();
  };
  byId('ph-center').onclick=()=>{for (const p of slots) p.x=p.y=.5;refresh();};
  byId('ph-size').onchange=refresh;
  byId('ph-lock').onchange=()=>{if (byId('ph-lock').checked) move(slots[0],slots[0].x,slots[0].y);};
  target.onchange=fieldSummary;
  example();
}
