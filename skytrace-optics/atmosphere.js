'use strict';

// Pure functions are shared by the page and the offline regression tests.
const Atmosphere = (() => {
  const finite = Number.isFinite;
  const rank = { Lower: 0, Watch: 1, Elevated: 2 };
  const rounded = n => Math.round(n * 100) / 100;

  function lowPath(distance, a, b) {
    if (![distance,a,b].every(finite) || distance <= 0 || Math.min(a,b) < 0 ||
        Math.abs(b-a) > distance) return null;
    if (Math.max(a,b) < 10) return distance;
    if (Math.min(a,b) >= 10) return 0;
    return distance * (10 - Math.min(a,b)) / Math.abs(b-a);
  }

  function assess(row, path) {
    if (!row || !finite(row.surface) || !finite(row.air) || !finite(path)) {
      return { band: 'Unavailable', gap: null };
    }
    const gap = rounded(row.surface - row.air);
    const band = gap <= -3 ? 'Inversion' :
      gap >= 8 && path >= 500 ? 'Elevated' :
      gap >= 3 && path >= 100 ? 'Watch' : 'Lower';
    return { gap, band };
  }

  function daylight(rows, path) {
    let best = -1;
    let score = Infinity;
    rows.forEach((r, i) => {
      const {band, gap} = assess(r, path);
      if (r.day !== 1 || !finite(rank[band])) return;
      const s = rank[band] * 1000 + Math.abs(gap);
      if (s < score) { best = i; score = s; }
    });
    return best;
  }

  function unpack(data, now) {
    const h = data.hourly;
    if (!Array.isArray(h?.time) || !data.timezone) throw Error('Incomplete forecast');
    const rows = [];
    for (let i = 0; i < h.time.length && rows.length < 24; ++i) {
      const t = h.time[i];
      if (!Number.isInteger(t) || t * 1000 <= now) continue;
      if (rows.length && t !== rows.at(-1).time + 3600) throw Error('Missing hour');
      const air = h.temperature_2m?.[i], prev = h.temperature_2m?.[i-1];
      rows.push({
        time: t, day: h.is_day?.[i], air, surface: h.soil_temperature_0cm?.[i],
        wind: h.wind_speed_10m?.[i],
        trend: finite(air) && finite(prev) && t-h.time[i-1] === 3600 ? rounded(air-prev) : null
      });
    }
    if (rows.length !== 24 || !rows.some(r => finite(r.air) && finite(r.surface))) {
      throw Error('No usable surface forecast');
    }
    return rows;
  }

  function sample() {
    const temps = [18,18,17,17,16,16,17,18,20,22,24,26,27,28,29,29,28,27,25,23,22,21,20,19];
    const gaps = [-1,-1,-1,-1,-1,-1,0,1,3,6,9,12,14,15,14,12,9,6,4,2,1,0,-1,-1];
    return temps.map((air,i) => ({
      time: Date.UTC(2026,0,1,i)/1000, day: +(i>=6 && i<=19), air,
      surface: air+gaps[i], wind: Math.round(5+Math.max(0,gaps[i])*.8),
      trend: air-(temps[i-1] ?? 19)
    }));
  }

  function init() {
    const el = id => document.getElementById(id);
    const text = (id, value) => { el(id).textContent = value; };
    const value = id => {
      const field = el(id);
      return field.value !== '' && field.validity.valid ? field.valueAsNumber : null;
    };
    const signed = n => (n>0?'+':'') + n.toFixed(1);
    const temp = n => finite(n) ? n.toFixed(1)+' °C' : '—';
    let mode = 'sample', rows = sample(), index = 12, zone = 'UTC', location = '';
    let controller, attached = null, fetchedAt = 0;
    const status = message => text('wx-status', message);
    const show = (id, yes) => { el(id).hidden = !yes; };
    const time = (r, full=false) => new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, hour:'2-digit', hourCycle:'h23',
      ...(full ? { minute:'2-digit' } : {}),
      ...(full && mode==='forecast' ? {day:'numeric',month:'short',timeZoneName:'shortOffset'} : {})
    }).format(r.time*1000);

    function draw(a,b,path) {
      show('pathplot', finite(path));
      if (path===null) return;
      const y = h => 100 - h*74/Math.max(14,a,b);
      const cross = b===a ? 0 : Math.max(0,Math.min(1,(10-a)/(b-a)));
      el('layer').setAttribute('y',y(10));
      el('layer').setAttribute('height',100-y(10));
      el('boundary').setAttribute('d','M0 '+y(10)+'H340');
      el('pt-a').setAttribute('cy',y(a));
      el('pt-b').setAttribute('cy',y(b));
      el('ray').setAttribute('d','M20 '+y(a)+'L320 '+y(b));
      const inside = Math.max(a,b)<10;
      const start = inside || a<10 ? 0 : cross, end = inside || b<10 ? 1 : cross;
      const point = t => (20+t*300)+' '+y(a+t*(b-a));
      el('low-ray').setAttribute('d',path>0 ? 'M'+point(start)+'L'+point(end) : '');
    }

    function timeline(path) {
      const peak = Math.max(1,...rows.map(r => Math.abs(assess(r,path).gap)));
      const chart = el('hours');
      if (chart.children.length !== rows.length) {
        chart.replaceChildren();
        rows.forEach((r,i) => {
          const bar = document.createElement('button');
          bar.append(document.createElement('i'),document.createElement('span'));
          bar.onclick = () => { index=i; render(); };
          chart.append(bar);
        });
      }
      rows.forEach((r,i) => {
        const bar = chart.children[i], {band,gap} = assess(r,path);
        bar.title = time(r,true)+' · '+band+(finite(gap)?' · '+signed(gap)+' °C':'');
        bar.setAttribute('aria-label',bar.title);
        bar.setAttribute('aria-pressed',i===index?'true':'false');
        bar.dataset.band=band;
        bar.className = r.day===0?'night':'';
        bar.firstChild.style.height = (gap===null?3:7+Math.abs(gap)*62/peak)+'%';
        bar.lastChild.textContent = time(r);
      });
      const best = daylight(rows,path);
      el('best').disabled = best===-1;
      text('best',best<0 ? 'No comparable daylight hours' : 'Lowest daylight risk · '+time(rows[best],true)+' →');
      el('best').onclick = () => { if(best>=0) { index=best; render(); } };
      text('zone',mode==='sample'?'Example · local hours':zone.replaceAll('_',' '));
    }

    function render() {
      attached = null;
      el('attach').checked = false;
      el('attach').disabled = true;
      text('lab-weather','Choose a forecast hour or enter measurements to attach a risk estimate.');
      show('to-lab',false);
      const a=value('height-a'), b=value('height-b'), distance=value('range-m');
      const path = lowPath(distance,a,b);
      const surface = el('terrain').value;
      draw(a,b,path);
      text('lowpath',path===null?'Check heights and distance':Math.round(path).toLocaleString('en-US')+' m');
      text('terrain-note',({
        'Asphalt / concrete':'Sunlit pavement may be hotter than the grid estimate. Check a low burst against a higher sightline.',
        'Grass':'Wet and dry grass can heat differently. Record moisture in your field notes.',
        'Water':'A nearby land grid can misrepresent water. Use a local surface reading if available.',
        'Mixed / other':'Look for steep transitions between surfaces. Compare shots along the same path.'
      })[surface] || 'Choose a surface for site-specific field advice.');
      let r=rows[index];
      if (mode==='manual') {
        const air=value('air-input'), earlier=value('earlier-input');
        r={air,surface:value('ground-input'),wind:value('breeze-input'),
          trend:finite(air)&&finite(earlier)?rounded(air-earlier):null};
        status(!['air-input','ground-input','breeze-input','earlier-input'].every(k=>el(k).validity.valid)?
          'Enter valid air and surface temperatures. Check any optional readings.':'');
        if (el('wx-status').textContent) r=null;
      }
      show('timeline',mode!=='manual' && rows.length>0);
      show('selected',!!r || path===null);
      if (!r && path!==null) return;
      if (mode!=='manual' && rows.length) timeline(path);
      const {band,gap} = assess(r,path);
      text('when',!r?'Geometry':mode==='manual'?'Field readings':time(r,true));
      text('band',band==='Inversion'?'Possible inversion':band);
      el('band').dataset.band=band;
      text('wx-air',temp(r?.air)); text('wx-ground',temp(r?.surface));
      text('wx-gap',finite(gap)?signed(gap)+' °C':'—');
      text('wx-wind',finite(r?.wind)?r.wind.toFixed(1)+' km/h':'—');
      text('drivers',path===null?'The height difference cannot exceed the slant distance. Check all three inputs.':
        !finite(gap)?'This hour has no paired surface and air readings.':
        'Air change over 1 h: '+(finite(r.trend)?signed(r.trend)+' °C':'unavailable')+
        ' · '+Math.round(100*path/distance)+'% of the path lies below 10 m.');
      text('advice',({
        Lower:'Lower warm-surface exposure. Check a short burst for visible shimmer.',
        Watch:'Check fine lettering at high magnification. Compare another time or a higher viewpoint.',
        Elevated:'A warm surface coincides with a long low path. Compare a cooler hour or raise the camera.',
        Inversion:'The surface is cooler than the air. Check for refractive distortion before relying on this view.'
      })[band]||'');
      if (!finite(gap) || mode==='sample') return;
      attached = {
        screen_version:'0.3',screen_source:mode==='manual'?'Manual':'Open-Meteo',
        forecast_place:mode==='forecast'?location:'',
        forecast_utc:mode==='forecast'?new Date(r.time*1000).toISOString():'',
        retrieved_utc:mode==='forecast'?new Date(fetchedAt).toISOString():'',
        screen_air_c:r.air,surface_temp_c:r.surface,screen_wind_kmh:r.wind??'',
        air_change_1h_c:r.trend??'',surface_air_gap_c:gap,camera_height_m:a,
        subject_height_m:b,low_path_m:rounded(path),screen_surface:surface,heat_screen:band
      };
      el('attach').disabled=false;
      text('lab-weather',attached.screen_source+' · '+(mode==='forecast'?location+' · '+time(r,true)+' · ':'')+
        signed(gap)+' °C · '+band+' · '+Math.round(path)+' m below 10 m');
      show('to-lab',true);
    }

    function reset(next) {
      controller?.abort();
      mode=next; rows=mode==='sample'?sample():[]; index=mode==='sample'?12:0; zone='UTC';
      location=''; status(''); el('places').replaceChildren();
      for (const button of el('modes').children) {
        const active=button.dataset.mode===mode;
        button.setAttribute('aria-pressed',String(active));
        show(button.dataset.mode+'-controls',active);
      }
      render();
    }

    async function request(url, pending, done) {
      reset('forecast');
      const current=new AbortController();
      controller=current;
      const timeout=setTimeout(()=>current.abort(),14000);
      status(pending);
      try {
        const response=await fetch(url,{signal:current.signal,referrerPolicy:'no-referrer',credentials:'omit'});
        if (!response.ok) throw Error('Request failed');
        const data=await response.json();
        if (controller===current && mode==='forecast') done(data);
      } catch {
        if (controller===current && mode==='forecast') {
          rows=[]; render();
          status('Forecast unavailable. Check the location and connection, retry, or use Manual with field readings.');
        }
      } finally { clearTimeout(timeout); }
    }

    function load(lat,lon,name) {
      if (!finite(lat)||!finite(lon)||Math.abs(lat)>90||Math.abs(lon)>180) {
        reset('forecast');status('Use a latitude from −90 to 90 and a longitude from −180 to 180.');return;
      }
      const query=new URLSearchParams({
        latitude:lat.toFixed(4),longitude:lon.toFixed(4),timezone:'auto',timeformat:'unixtime',
        forecast_days:'3',temperature_unit:'celsius',wind_speed_unit:'kmh',
        hourly:'temperature_2m,soil_temperature_0cm,wind_speed_10m,is_day'
      });
      request('https://api.open-meteo.com/v1/forecast?'+query,'Loading '+name+'…',data=>{
        fetchedAt=Date.now(); rows=unpack(data,fetchedAt);
        zone=data.timezone; location=name;
        status(name+' · Next 24 full hours · Surface values are model grid estimates.');
        index=0; render();
      });
    }

    el('search-form').onsubmit=e=>{
      e.preventDefault();
      const query=el('place').value.trim();
      const pair=query.match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+))$/);
      if (pair) { load(+pair[1],+pair[2],'Custom location');return; }
      if (query.length<2 || /^[\d.\s+,-]+$/.test(query)) {
        reset('forecast');status('Enter a city or a pair of decimal coordinates.');return;
      }
      request('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({
        name:query,count:'5',language:'en',format:'json'
      }),'Finding places…',data=>{
        status(data.results?.length?'Choose a location.':'No results. Try a nearby city or decimal coordinates.');
        for (const p of data.results||[]) {
          const btn=document.createElement('button');
          btn.textContent=[...new Set([p.name,p.admin1,p.country].filter(Boolean))].join(', ');
          btn.onclick=()=>load(p.latitude,p.longitude,btn.textContent);
          el('places').append(btn);
        }
      });
    };
    el('sydney').onclick=()=>{
      el('place').value='';
      load(-33.94,151.18,'Sydney Airport area');
    };
    el('choose-forecast').onclick=()=>{ reset('forecast');el('place').focus(); };
    for (const b of el('modes').children) b.onclick=()=>{ if (mode!==b.dataset.mode) reset(b.dataset.mode); };
    for (const key of ['height-a','height-b','terrain','air-input','ground-input','breeze-input','earlier-input']) {
      el(key).addEventListener('input',render);
    }
    el('distance').addEventListener('input',()=>{
      el('range-m').value=el('distance').value;render();
    });
    el('range-m').addEventListener('input',()=>{
      el('distance').value=el('range-m').value;
      el('distance').dispatchEvent(new Event('input'));
    });
    el('to-lab').onclick=()=>{ el('attach').checked=!!attached; };
    el('range-m').value=el('distance').value;
    render();
    return () => el('attach').checked && attached ? {...attached} : {};
  }

  function csvKeys(records) {
    return [...new Set(records.flatMap(r=>Object.keys(r)))];
  }
  return {lowPath,assess,daylight,unpack,sample,csvKeys,init};
})();
if (typeof module!=='undefined') module.exports=Atmosphere;
