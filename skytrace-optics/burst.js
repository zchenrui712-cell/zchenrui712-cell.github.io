'use strict';

// Geometry is expressed in pixels of the working image, never the native sensor.
const BurstLab = (() => {
  const R=8, N=20, SIDE=2*R+1, MIN=6;
  const median=values=>{
    if(!values.length)return null;
    const a=[...values].sort((x,y)=>x-y),i=Math.floor(a.length/2);
    return a.length%2?a[i]:(a[i-1]+a[i])/2;
  };
  const rounded=n=>n==null?'':Number(n.toFixed(4));
  function grid(w,h) {
    if(Math.min(w,h)<240)throw Error('Use images at least 240 px on the shorter working side.');
    const cols=w>=h?6:4,rows=24/cols;
    return Array.from({length:24},(_,i)=>({
      x:Math.floor((i%cols+.5)*w/cols),y:Math.floor((Math.floor(i/cols)+.5)*h/rows)
    }));
  }
  function match(ref,frame,w,{x,y}) {
    const start=(y-N/2)*w+x-N/2,area=N*N;
    let s=0,s2=0;
    for(let j=0;j<N;j++)for(let i=start+j*w;i<start+j*w+N;i++){
      const a=ref[i];s+=a;s2+=a*a;
    }
    const va=s2-s*s/area;
    if(va<64*area)return null;
    // Zero-mean normalised cross-correlation, rejecting flat or ambiguous matches.
    const scores=new Float64Array(SIDE*SIDE).fill(-1);
    let peak=-1,bx=0,by=0;
    for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){
      let t=0,t2=0,ab=0;
      const offset=dy*w+dx;
      for(let j=0;j<N;j++)for(let i=start+j*w;i<start+j*w+N;i++){
        const b=frame[i+offset]; t+=b;t2+=b*b;ab+=ref[i]*b;
      }
      const vb=t2-t*t/area;
      if(vb<64*area)continue;
      const score=(ab-s*t/area)/Math.sqrt(va*vb);
      scores[(dy+R)*SIDE+dx+R]=score;
      if(score>peak){peak=score;bx=dx;by=dy;}
    }
    if(peak<.75||Math.max(Math.abs(bx),Math.abs(by))===R)return null;
    for(let k=0;k<scores.length;k++){
      if(Math.max(Math.abs(k%SIDE-R-bx),Math.abs(Math.floor(k/SIDE)-R-by))>2 &&
         scores[k]>peak-.04)return null;
    }
    const center=(by+R)*SIDE+bx+R;
    function refine(step) {
      const a=scores[center-step],b=scores[center+step];
      if(peak>.999999||a===-1||b===-1||2*peak-a-b<1e-6)return 0;
      return (b-a)/(2*(2*peak-a-b));
    }
    return {x,y,dx:bx+refine(1),dy:by+refine(SIDE),score:peak};
  }
  function analyse(ref,frame,w,h) {
    if(ref.length!==w*h||frame.length!==ref.length)throw Error('Image sizes must match.');
    const matches=grid(w,h).map(pt=>match(ref,frame,w,pt)).filter(Boolean);
    const count=matches.length;
    if(count<MIN)return {count,matches:[],dx:null,dy:null,rms:null};
    const dx=median(matches.map(p=>p.dx)),dy=median(matches.map(p=>p.dy));
    const rms=Math.sqrt(matches.reduce((a,p)=>a+(p.dx-dx)**2+(p.dy-dy)**2,0)/count);
    return {matches,count,dx,dy,rms};
  }
  function summary(data) {
    const valid=data.rows.slice(1).filter(r=>r.rms!==null);
    return {burst_method:'zncc20-r8-v06',burst_frames:data.rows.length,burst_valid:valid.length,
      burst_width:data.w,burst_height:data.h,burst_original_width:data.width,burst_original_height:data.height,
      burst_residual_px:rounded(median(valid.map(r=>r.rms))),
      burst_translation_px:rounded(median(valid.map(r=>Math.hypot(r.dx,r.dy)))),
      burst_laplacian:rounded(median(data.rows.map(r=>r.detail)))};
  }
  function frameCSV(data) {
    const fields=Object.keys(summary(data));
    const common=Object.values(summary(data));
    const rows=data.rows.map((r,i)=>[data.demo?'synthetic':'local',i+1,i===0?'reference':r.rms===null?'rejected':'matched',
      i?r.count:'',rounded(r.dx),rounded(r.dy),rounded(r.rms),rounded(r.detail),...common]);
    return [['source','frame','status','matched_tiles','dx_px','dy_px','residual_rms_px','laplacian_variance',...fields],...rows]
      .map(row=>row.join(',')).join('\r\n');
  }
  function correlation(x,y) {
    if(x.length<3||x.length!==y.length||![...x,...y].every(Number.isFinite))return null;
    const centre=a=>{const mean=a.reduce((s,v)=>s+v,0)/a.length;return a.map(v=>v-mean);};
    const u=centre(x),v=centre(y),dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
    const denom=Math.sqrt(dot(u,u)*dot(v,v));
    return denom?dot(u,v)/denom:null;
  }
  function series(records) {
    const groups=new Map();
    for(const r of records) {
      if(r.record_type!=='burst'||!r.site_target||!r.sequence_id||!r.date||
        /^(TEST|PLAN)/i.test(r.sequence_id)||!Number.isFinite(r.burst_residual_px)||
        !Number.isFinite(r.temp_c)||!Number.isFinite(r.observed_surface_c))continue;
      const key=JSON.stringify([r.site_target,r.burst_method,r.burst_original_width,r.burst_original_height,r.observed_distance_m,r.surface]);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(r);
    }
    return [...groups.values()];
  }
  return {grid,analyse,summary,frameCSV,correlation,series};
})();
if(typeof module!=='undefined')module.exports=BurstLab;

if(typeof document!=='undefined') {
  const el=id=>document.getElementById('br-'+id);
  const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
  const number=x=>x==null?'—':x.toFixed(2);
  const canvas=el('map'),ctx=canvas.getContext('2d');
  let run=0,current=null;
  const mode=document.getElementById('obs-kind');
  const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
  function detach() {
    if(mode.value==='burst') {
      mode.value='fixed';
      mode.dispatchEvent(new Event('change'));
    }
    document.getElementById('burst-option').disabled=true;
    el('attachment').textContent='';
  }
  function clear() {
    ++run;current=null;detach();
    canvas.width=1;canvas.height=1;
    el('result').hidden=true;
    el('files').value='';el('status').textContent='';
    el('rows').replaceChildren();el('graph').replaceChildren();
  }
  // Draw a deterministic calibration chart. Each marker moves with the whole
  // chart and also has its own small, known translation.
  function example(c,i) {
    c.fillStyle='#142539';c.fillRect(0,0,864,480);
    const dx=Math.round(2*Math.sin(i)),dy=Math.round(2*Math.sin(i*.8));
    const radius=[0,0,1,1,2,3,4,3,2,1,0,0][i];
    BurstLab.grid(864,480).forEach(({x,y},k)=>{
      const a=2*Math.PI*k/24+i*.7;
      c.save();c.translate(x+dx+Math.round(radius*Math.cos(a)),y+dy+Math.round(radius*Math.sin(a)));
      c.strokeStyle='#365069';c.lineWidth=1;c.strokeRect(-67,-54,134,108);
      c.fillStyle='#809bb1';c.font='13px monospace';c.fillText(String(k+1).padStart(2,'0'),-56,-33);
      c.rotate(k*.41);
      c.fillStyle='#cee8f1';c.fillRect(-22,-22,22,22);c.fillRect(0,0,22,22);
      c.fillStyle='#346579';c.fillRect(-22,0,22,22);c.fillRect(0,-22,22,22);
      c.restore();
    });
  }
  async function load(list) {
    const files=[...list].sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
    if(files.length<3||files.length>24||files.some(f=>f.size>64*1024*1024||!/^image\/(jpeg|webp|png)$/.test(f.type))) {
      el('status').textContent='Choose 3–24 JPEG, PNG or WebP files up to 64 MiB each.';return;
    }
    await process(files);
  }
  async function process(files) {
    clear();
    const id=run,demo=!files,total=demo?12:files.length;
    const data={demo,rows:[]},work=document.createElement('canvas');
    const context=work.getContext('2d',{willReadFrequently:true});
    let ref;
    try {
      for(let i=0;i<total;i++) {
        if(id!==run)return;
        el('status').textContent='Analysing frame '+(i+1)+' of '+total+'…';
        await pause();
        if(id!==run)return;
        const image=demo?null:await createImageBitmap(files[i],{imageOrientation:'from-image'});
        try {
          if(id!==run)return;
          const width=image?.width||864,height=image?.height||480;
          if(i===0) {
            const scale=Math.min(1,960/Math.max(width,height));
            const w=work.width=Math.round(width*scale),h=work.height=Math.round(height*scale);
            BurstLab.grid(w,h);
            Object.assign(data,{w,h,width,height});
          }
          if(width!==data.width||height!==data.height)throw Error('Frame '+(i+1)+' has different dimensions. Use matching exports.');
          if(demo)example(context,i);
          else {
            context.fillStyle='#fff';context.fillRect(0,0,data.w,data.h);
            context.drawImage(image,0,0,data.w,data.h);
          }
        } finally {image?.close();}
        const pixels=context.getImageData(0,0,data.w,data.h);
        const luma=new Uint8Array(data.w*data.h);
        for(let j=0;j<luma.length;j++)luma[j]=Math.round(.2126*pixels.data[4*j]+.7152*pixels.data[4*j+1]+.0722*pixels.data[4*j+2]);
        const stats=i?BurstLab.analyse(ref,luma,data.w,data.h):{matches:[],count:null,dx:null,dy:null,rms:null};
        if(!i)ref=luma;
        data.rows.push({...stats,pixels,detail:PhotoLab.measure(pixels).variance,name:demo?'Test chart':files[i].name});
      }
      current=data;
      display(data);
    } catch(e) {
      if(id!==run)return;
      clear();el('status').textContent=e.name==='Error'?e.message:'Could not decode a frame. Try matching JPEG exports.';
    }
  }
  function display(data) {
    const s=BurstLab.summary(data),rows=data.rows;
    el('kind').textContent=data.demo?'Synthetic · controlled shifts':'Local · fixed target';
    el('status').textContent=data.demo?
      'Synthetic example · 12 frames. Frame 2 shifts as a whole. Frame 7 has the largest local shifts.':
      rows.length+' frames in filename order. Verify the reference and check the rejected frames.';
    el('median').textContent=s.burst_residual_px===''?'—':number(s.burst_residual_px)+' px';
    el('usable').textContent=s.burst_valid+' / '+(rows.length-1);
    el('log').hidden=data.demo||s.burst_valid<2;
    if(!data.demo&&s.burst_valid<2)el('status').textContent+=' Need two usable comparisons to log. Try a steadier, more textured target.';
    canvas.width=data.w;canvas.height=data.h;
    el('size').textContent=data.w+' × '+data.h+' px';
    el('select').max=rows.length;
    const peak=Math.max(...rows.map(r=>r.rms||0),.01);
    rows.forEach((r,i)=>{
      const tr=el('rows').insertRow();
      [i+1,r.count??'Ref',number(r.dx),number(r.dy),number(r.rms),number(r.detail)]
        .forEach(v=>tr.insertCell().textContent=v);
      const b=node('button',''),label='Frame '+(i+1)+' · '+(i===0?'Reference':r.rms===null?'Rejected':number(r.rms)+' px');
      b.title=label;b.setAttribute('aria-label',label);
      if(r.rms!==null) {
        const bar=node('i','');bar.style.height=(3+r.rms/peak*76)+'px';b.append(bar);
      }else b.append(node('span',i?'—':'Ref'));
      b.append(node('span',i+1));
      b.onclick=()=>inspect(i);el('graph').append(b);
    });
    el('result').hidden=false;
    inspect(data.demo?6:Math.max(1,rows.findIndex(r=>r.rms!==null)));
  }
  function inspect(i) {
    if(!current)return;
    const {rows,w,h}=current,r=rows[i];
    el('select').value=i+1;
    el('frame').textContent=(i+1)+' / '+rows.length+' · '+r.name;
    rows.forEach((_,j)=>{
      el('graph').children[j].setAttribute('aria-pressed',String(i===j));
      el('rows').rows[j].setAttribute('aria-current',String(i===j));
    });
    el('detail').textContent=!i?'Reference frame · excluded from motion statistics.':
      r.rms===null?'Rejected · '+r.count+' of 24 patches matched.':
      'Residual '+number(r.rms)+' px · common shift ('+number(r.dx)+', '+number(r.dy)+') px · '+r.count+' / 24 matched';
    ctx.putImageData(r.pixels,0,0);
    if(!i||!el('vectors').checked)return;
    for(const {x,y} of BurstLab.grid(w,h)) {
      const m=r.matches.find(p=>p.x===x&&p.y===y);
      ctx.save();ctx.translate(x+(r.dx||0),y+(r.dy||0));
      ctx.lineWidth=2;ctx.strokeStyle='#93a2b2';
      if(!m) {
        ctx.beginPath();ctx.moveTo(-4,-4);ctx.lineTo(4,4);ctx.moveTo(-4,4);ctx.lineTo(4,-4);ctx.stroke();
      } else {
        const ax=m.dx-r.dx,ay=m.dy-r.dy,len=8*Math.hypot(ax,ay);
        ctx.rotate(Math.atan2(ay,ax));ctx.fillStyle='#ffc271';ctx.strokeStyle='#0c1826';
        ctx.beginPath();ctx.arc(0,0,4,0,Math.PI*2);ctx.fill();ctx.stroke();
        if(len>3) {
          ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(len,0);ctx.moveTo(len-5,-4);ctx.lineTo(len,0);ctx.lineTo(len-5,4);
          ctx.lineWidth=5;ctx.stroke();ctx.lineWidth=2.5;ctx.strokeStyle='#ffc271';ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  let groups=[];
  function plot() {
    const a=groups[Number(el('series').value)]||[];
    el('plot').replaceChildren();
    const note=el('trend-note');
    if(!a.length) {
      note.textContent='No paired field readings yet. Save burst summaries with a consistent site and setup label, air temperature and surface temperature. Test and plan groups are excluded.';
      return;
    }
    const metric=el('metric').value,detail=metric==='burst_laplacian';
    const caption=detail?'Median Laplacian variance':'Median residual (px)';
    const x=a.map(r=>r.observed_surface_c-r.temp_c),y=a.map(r=>r[metric]);
    const r=BurstLab.correlation(x,y);
    note.textContent=a.length+' bursts · '+(a.length<3?'At least three are needed for correlation.':
      r===null?'Correlation unavailable with constant readings.':'Pearson r = '+r.toFixed(2)+' · exploratory only. A correlation cannot identify the cause of motion.');
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 540 225');svg.setAttribute('role','img');
    svg.setAttribute('aria-label',caption+' versus surface minus air temperature');
    function add(tag,attrs,label,parent=svg) {
      const v=document.createElementNS(svg.namespaceURI,tag);
      for(const [k,n] of Object.entries(attrs))v.setAttribute(k,n);
      if(label!=null)v.textContent=label;
      parent.append(v);return v;
    }
    const xmin=Math.min(...x)-1,xmax=Math.max(...x)+1,ymax=Math.max(.1,...y)*1.1;
    add('path',{d:'M60 30V171H520'});
    add('text',{x:60,y:18},caption);
    add('text',{x:48,y:35,'text-anchor':'end'},number(ymax));
    add('text',{x:48,y:171,'text-anchor':'end'},'0');
    add('text',{x:60,y:190},xmin.toFixed(1));
    add('text',{x:520,y:190,'text-anchor':'end'},xmax.toFixed(1));
    add('text',{x:290,y:213,'text-anchor':'middle'},'Surface − air (°C)');
    a.forEach((v,i)=>{
      const p=add('circle',{cx:60+460*(x[i]-xmin)/(xmax-xmin),cy:171-141*y[i]/ymax,r:5});
      add('title',{},v.date+' · '+v.sequence_id+' · '+number(x[i])+' °C · '+number(y[i])+(detail?'':' px'),p);
    });
    el('plot').append(svg);
  }
  window.updateBurstSeries=records=>{
    const old=el('series').value;
    groups=BurstLab.series(records);el('series').replaceChildren();
    groups.forEach(([a],i)=>el('series').add(new Option(a.site_target+' · '+a.burst_original_width+' × '+a.burst_original_height+
      ' · '+(a.observed_distance_m||'?')+' m · '+a.surface,String(i))));
    if(old&&groups[Number(old)])el('series').value=old;
    el('series').hidden=!groups.length;plot();
  };
  el('series').onchange=el('metric').onchange=plot;
  el('select').oninput=el('vectors').onchange=()=>inspect(+el('select').value-1);
  el('open').onclick=()=>{el('files').value='';el('files').click();};
  el('files').onchange=()=>{if(el('files').files.length)load(el('files').files);};
  el('demo').onclick=()=>process(null);
  el('clear').onclick=clear;
  el('export').onclick=()=>{
    if(!current)return;
    const link=node('a','');
    link.href=URL.createObjectURL(new Blob([BurstLab.frameCSV(current)],{type:'text/csv;charset=utf-8'}));
    link.download=current.demo?'skytrace-synthetic.csv':'skytrace-burst.csv';
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  };
  el('log').onclick=()=>{
    if(!current||current.demo)return;
    const s=BurstLab.summary(current);
    if(s.burst_valid<2)return;
    document.getElementById('burst-option').disabled=false;
    mode.value='burst';mode.dispatchEvent(new Event('change'));
    el('attachment').textContent=s.burst_frames+' frames · median residual '+number(s.burst_residual_px)+' px. Check site, date and observed temperatures. Use a new sequence ID for each burst.';
    location.hash='field';
  };
  window.burstSnapshot=()=>current&&!current.demo&&mode.value==='burst'?BurstLab.summary(current):null;
  window.detachBurst=detach;
  window.refreshBurstRecords();
  process(null);
}
