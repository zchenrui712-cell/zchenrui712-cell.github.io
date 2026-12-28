'use strict';
const Advisor=(()=>{
  const pages=[
    ['overview','Tool guide','Home','Start here','首页 导览'],
    ['advisor','Shot advisor','Before shooting','Plan framing and shutter speed','teleconverter 快门 推荐 拍摄'],
    ['engine','Optical engine','Before shooting','Preview framing, pixel coverage and blur','focal length 光学 计算器 焦距'],
    ['equipment','Equipment','Before shooting','Compare lenses, crops and converters','camera sony hasselblad 机身 镜头 器材'],
    ['atmosphere','Heat haze planner','Before shooting','Compare times and air paths','weather forecast 热浪 天气 大气'],
    ['photos','Photo Lab','After shooting','Inspect a pair of photos locally','images exif 照片 对比'],
    ['burst','Burst Lab','After shooting','Measure shifts across a sequence','motion 连拍'],
    ['field','Field Lab','Records & research','Log a shoot and export CSV','observations 记录 导出'],
    ['research','Methods','Records & research','Review assumptions and limitations','research physics 研究 方法']
  ];
  const steps=[1,2,3,4,5,6,8,10,13,15,20,25,30,40,50,60,80,100,125,160,200,250,320,400,500,640,800,1000,1250,1600,2000,2500,3200,4000,5000,6400,8000,10000,12800,16000,20000,25600,32000];
  function plan(scene,lens,sensor,limit,include,calculate,gear){
    const goal=calculate({...scene,...sensor}).recommend;
    if(!goal)return [];
    const factors=include&&lens?lens.tc:[1];
    return factors.map(tc=>{
      const focal=lens?Math.max(lens.min,Math.min(lens.max,Math.floor(goal/tc*10+1e-8)/10)):scene.f;
      const aperture=lens?Math.max(scene.aperture,focal===lens.min?lens.wide:lens.long):scene.aperture;
      const kit=gear.config(lens,tc,focal,aperture);
      const setup={...scene,...sensor,...kit};
      const min=calculate(setup).min;
      const N=min?Math.min(limit,steps.find(n=>n>=min)||limit):Math.min(limit,scene.N);
      const stats=calculate({...setup,N});
      const clipped=stats.fill>1+1e-9,slow=N<min;
      return {tc,focal,aperture,kit,N,stats,slow,clipped,goal,error:Math.abs(stats.fill-scene.r)};
    }).sort((a,b)=>Number(a.clipped)-Number(b.clipped)||Number(a.slow)-Number(b.slow)||
      (Math.round(a.error*1000)-Math.round(b.error*1000))||a.tc-b.tc);
  }
  function init(calculate,gear,update){
    const el=id=>document.getElementById(id),all=q=>Array.from(document.querySelectorAll(q));
    const menu=el('palette'),help=el('keys'),search=el('find-tool');
    const link=i=>'<a href="#'+pages[i][0]+'"><span>'+pages[i][1]+'</span><kbd>'+i+'</kbd></a>';
    el('key-list').innerHTML=pages.map((_,i)=>link(i)).join('');
    el('directory').innerHTML=['Before shooting','After shooting','Records & research'].map(group=>
      '<div><h3>'+group+'</h3>'+pages.map((p,i)=>p[2]===group?link(i):'').join('')+'</div>').join('');
    let active=0;
    function highlight(i){
      const rows=all('#tool-list a');
      if(!rows.length)return;
      active=(i+rows.length)%rows.length;
      rows.forEach((a,j)=>a.classList.toggle('highlight',j===active));
      rows[active].scrollIntoView({block:'nearest'});
    }
    function filter(){
      let group='',html='';
      pages.forEach(([id,title,g,desc,keywords],i)=>{
        if(!search.value.trim().toLowerCase().split(/\s+/).every(q=>[title,g,desc,keywords,id,i].join(' ').toLowerCase().includes(q)))return;
        if(g!==group)html+='<h3>'+g+'</h3>';
        group=g;
        html+='<a href="#'+id+'"><span>'+title+'<small>'+desc+'</small></span><kbd>'+i+'</kbd></a>';
      });
      el('tool-list').innerHTML=html||'<p>No matches. Try “lens” or “CSV”.</p>';
      el('tool-list').scrollTop=0;highlight(0);
    }
    function openMenu(){search.value='';menu.showModal();search.focus();filter()}
    el('open-menu').onclick=el('search-link').onclick=openMenu;
    el('open-help').onclick=()=>help.showModal();
    search.oninput=filter;
    search.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='Enter'){e.preventDefault();all('#tool-list a')[active]?.click()}
      if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();highlight(active+(e.key==='ArrowDown'?1:-1))}
    };
    for(const d of [menu,help])d.onclick=e=>{
      if(e.target.closest('[data-close],a'))d.close();
    };
    const enabled=el('use-keys');
    try{enabled.checked=localStorage.getItem('optics-keys')!=='off'}catch{}
    enabled.onchange=()=>{try{localStorage.setItem('optics-keys',enabled.checked?'on':'off')}catch{}};
    document.addEventListener('keydown',e=>{
      if(e.defaultPrevented||e.repeat||e.isComposing||e.altKey||menu.open||help.open||
        e.target.isContentEditable||e.target.closest('input,textarea,select,[contenteditable]'))return;
      if(e.metaKey||e.ctrlKey){
        if(!e.shiftKey&&e.key.toLowerCase()==='k'){e.preventDefault();openMenu()}
        return;
      }
      if(!enabled.checked)return;
      if(e.key==='/'){e.preventDefault();openMenu()}
      if(e.key==='?'){e.preventDefault();help.showModal()}
      if(/^[0-8]$/.test(e.key)){e.preventDefault();location.hash=pages[+e.key][0]}
    });
    const slides=[
      ['images/pond.webp',el('cover-photo').alt],
      ['images/ridge.webp','Tracks on the crest of a sunlit dune'],
      ['../assets/photos/zach-at-sunset.webp','Zach Zhang photographing the landscape at sunset']
    ];
    let slide=0;
    function change(n){
      slide=(slide+n+slides.length)%slides.length;
      const img=el('cover-photo');img.src=slides[slide][0];img.alt=slides[slide][1];
      el('slide-count').textContent='0'+(slide+1)+' / 03';
    }
    el('prev-photo').onclick=()=>change(-1);
    el('next-photo').onclick=()=>change(1);
    function route(initial){
      const page=pages.find(p=>p[0]===location.hash.slice(1))||pages[0];
      for(const [id] of pages)el(id).hidden=id!==page[0];
      all('.nav-links a').forEach(a=>a.hash==='#'+page[0]?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
      document.title=page[1]+' · SkyTrace Optics';
      if(!initial){const h=el(page[0]).querySelector('h1,h2');h.tabIndex=-1;h.focus({preventScroll:true})}
      window.scrollTo(0,0);
    }
    window.addEventListener('hashchange',()=>route(false));route(true);
    const fields={camera:'Camera',lens:'Lens','crop-mode':'Sensor area',aperture:'Bare aperture (f/)',aircraft:'Subject',length:'Length (m)',distance:'Distance (m)',angle:'Side-view angle (°)',speed:'Transverse km/h',fill:'Target fill (%)',tolerance:'Blur tolerance (px)',tracking:'Tracking (%)',focal:'Manual focal (mm)'};
    for(const [id,title] of Object.entries(fields)){
      const source=el(id),input=source.cloneNode(true),label=document.createElement('label');
      input.id='ad-'+id;label.textContent=title;label.append(input);
      if(['camera','lens','aircraft'].includes(id))label.className='full';
      el('quick').append(label);
      const event=input.tagName==='SELECT'?'change':'input';
      input.addEventListener(event,()=>{
        source.value=input.value;source.dispatchEvent(new Event(event,{bubbles:true}));
      });
    }
    el('limit').onchange=el('converters').onchange=update;
    function render(scene,lens,sensor){
      for(const id of Object.keys(fields)){
        const a=el('ad-'+id),s=el(id);
        if(a.tagName==='SELECT'&&a.innerHTML!==s.innerHTML)a.innerHTML=s.innerHTML;
        if(a.value!==s.value)a.value=s.value;
        a.disabled=s.disabled;
      }
      el('ad-focal').parentNode.hidden=el('lens').value!=='custom';
      el('converters').disabled=!(lens?.tc.length>1);
      const out=el('suggest');
      if(!scene){out.innerHTML='<p>Check the highlighted inputs and any empty fields in the <a href="#engine">optical engine</a>.</p>';return}
      const rows=plan(scene,lens,sensor,+el('limit').value,el('converters').checked,calculate,gear);
      if(!rows.length){out.textContent='At 0° there is no projected side length. Enter an angle above zero.';return}
      const best=rows[0],pct=x=>(100*x).toFixed(1)+'%';
      out.innerHTML='<p>Target '+pct(scene.r)+' needs about <b>'+best.goal.toFixed(1)+' mm</b> effective focal length. We prioritise fitting the frame, then the blur limit, then target fill.</p>';
      rows.forEach(({tc,kit,focal,aperture,N,stats,slow,clipped,error},i)=>{
        const box=document.createElement('div');box.className='option';
        const notes=[];
        if(clipped)notes.push('Subject exceeds the frame. Use a shorter lens or increase distance.');
        else if(error>.001)notes.push(stats.fill<scene.r?'Below target. Try a longer lens or a tighter crop.':'Above target. Try a wider lens.');
        if(slow)notes.push('Needs at least 1/'+stats.min+' s. Try a shorter focal length or improve tracking.');
        if(!stats.min)notes.push('No residual motion in this model. Check camera shake separately.');
        box.innerHTML='<small>'+(i?'Alternative':clipped||slow?'Closest available':'Suggested')+' · '+(tc===1?'No converter':tc+'× converter · ~'+gear.stops(tc)+' stop loss')+'</small>'+
          '<h3>'+kit.f+' mm &nbsp; · &nbsp; f/'+kit.aperture+' &nbsp; · &nbsp; 1/'+N+' s</h3>'+
          '<div class="meter"><i style="width:'+Math.min(100,stats.fill*100)+'%"></i><b style="left:'+pct(scene.r)+'"></b></div>'+
          '<p>'+pct(stats.fill)+' fill · '+Math.round(stats.px)+' px projected · '+stats.blur.toFixed(2)+' px blur</p>'+
          (notes.length?'<p class="warning">'+notes.join(' ')+'</p>':'')+
          '<button>Apply '+focal+' mm '+(tc>1?'× '+tc:'')+' to engine →</button>';
        box.querySelector('button').onclick=()=>{
          for(const [key,value] of Object.entries({tc,focal,aperture,shutter:N}))el(key).value=value;
          update();location.hash='engine';
        };
        out.append(box);
      });
    }
    return {render};
  }
  return {plan,pages,init};
})();
if(typeof module!=='undefined')module.exports=Advisor;
