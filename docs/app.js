const $=id=>document.getElementById(id)
const url=new URL(location.href)
let lang=url.searchParams.get('lang')||localStorage.lang||'ko'
const L=(ko,en)=>lang==='ko'?ko:en
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const groups=[
 ['인지 · 지도','Perception','#0284c7',{SLAM:/slam|odometry|localization|place recognition|loop closure|lidar|point cloud/i,'3D':/3d|reconstruction|gaussian splat|nerf|depth estimation/i,Vision:/detection|tracking|segmentation|perception|vision/i}],
 ['조작 · 촉각','Manipulation','#7c3aed',{Grasp:/grasp|dexter|robotic hand/i,Tactile:/tactile|haptic/i,Manipulation:/manipulat|pick.and.place|insertion|robot arm/i}],
 ['이동 · 자율주행','Mobility','#059669',{Navigation:/navigation|exploration|path planning/i,Driving:/driving|autonomous vehicle|traffic|trajectory prediction/i,Aerial:/drone|uav|aerial|quadrotor/i,Locomotion:/locomotion|humanoid|legged|biped|quadruped|walking/i}],
 ['로봇 학습','Learning','#db2777',{VLA:/vision.language.action|\bvla\w*|embodied ai/i,'LLM · VLM':/language model|\b[lv]lms?\b|vision.language/i,RL:/reinforcement learning|\brl\b/i,Imitation:/imitation|demonstration|diffusion polic/i,'Sim2Real':/sim.to.real|sim2real|domain random/i,Learning:/learning|neural|transformer|diffusion|foundation model/i}],
 ['계획 · 제어','Control','#d97706',{'Multi-robot':/multi.robot|multi.agent|swarm|multi.uav/i,Planning:/planning|trajectory optimi/i,Control:/control|dynamics|stability|safety/i}],
 ['인간 · 하드웨어','Systems','#0d9488',{Medical:/surg|medical|rehab|prosthe|exoskeleton/i,HRI:/human.robot|teleoperat|social robot|\bhri\b/i,Hardware:/actuator|soft robot|mechanism|sensor|hardware/i}],
 ['기타','Other','#64748b',{}]]
const saved=new Set(JSON.parse(localStorage.roStars||'[]'))
let records,unique,months,archive=false,month='',data,all,view=0,group=-1,tag='',kind='',days=0,date='',page=0
const name=i=>groups[i][lang==='ko'?0:1]
const classify=p=>{
 const matches=[]
 for(const field of [p.t,p.b]) groups.forEach((g,i)=>{
  for(const [key,re] of Object.entries(g[3]))if(re.test(field)&&!matches.some(x=>x.key===key))matches.push({key,i})
 })
 p.g=matches[0]?.i??6
 p.tags=matches.map(x=>x.key)
 p.search=[p.id,p.t,p.b,...p.tags].join(' ').toLowerCase()
 return p
}
const number=n=>n.toLocaleString('en-US')
const btn=(label,action,active=false,cls='chip')=>'<button class="'+cls+(active?' active':'')+'" onclick="'+action+'">'+label+'</button>'
function reset(v=0){view=v;group=-1;month=tag=kind=date=$('searchInput').value='';days=0;$('sort').selectedIndex=0;render()}
function star(id){
 if(saved.has(id))saved.delete(id);else saved.add(id)
 localStorage.roStars=JSON.stringify([...saved]);render(page)
}
function openPaper(i){const p=records[i];
 $('detail').innerHTML='<div class="rail-header">arXiv · '+p.id+'v'+p.v+btn('✕', 'this.closest(&quot;dialog&quot;).close()',false,'btn')+'</div><br><h2>'+esc(p.t)+'</h2><p class="meta">'+p.d+' · '+p.k+' · '+p.tags.join(' / ')+'</p><a class="btn" target="_blank" rel="noopener" href="https://arxiv.org/abs/'+p.id+'v'+p.v+'">arXiv ↗</a> <a class="btn" target="_blank" rel="noopener" href="https://arxiv.org/pdf/'+p.id+'v'+p.v+'">PDF ↗</a><p>'+L('초록 발췌','Abstract excerpt')+'</p><p>'+esc(p.b)+'</p>'
 const versions=records.filter(x=>x.id===p.id)
 if(versions.length>1){
  $('detail').innerHTML+='<h3>'+L('전체 공지 이력','Announcement history')+' · '+versions.length+'</h3><div class="chip-row">'+versions.map(x=>btn(x.d+' · v'+x.v+' · '+x.k,'openPaper('+x.idx+')',x===p)).join('')+'</div>'
 }
 $('detail').scrollTop=0
 $('detail').showModal()
}
const announcementTypes=[
 ['new','신규 논문','로봇공학(cs.RO)이 주 분야인 새 논문입니다.','New submission','A new paper with Robotics (cs.RO) as its primary category.'],
 ['cross','교차 등록','다른 분야의 논문이 로봇공학에도 등록된 경우입니다. 예를 들어 컴퓨터 비전(cs.CV) 논문을 로봇공학에서도 볼 수 있습니다.','Cross-listing','A paper listed in Robotics whose primary category is another field, such as Computer Vision (cs.CV).'],
 ['replace','수정본','로봇공학이 주 분야인 기존 논문의 새 버전입니다.','Revision','A new version of a paper whose primary category is Robotics.'],
 ['replace-cross','교차 등록 논문의 수정본','로봇공학에 교차 등록된 논문의 새 버전입니다.','Cross-listed revision','A new version of a paper cross-listed in Robotics from another field.']
]
function showTypes(){
 const dialog=$('typeHelp')
 dialog.innerHTML='<div class="rail-header"><h2 id="typeTitle">'+L('공지 유형','Announcement types')+'</h2><button class="btn" autofocus aria-label="'+L('닫기','Close')+'" onclick="this.closest(&quot;dialog&quot;).close()">✕</button></div><dl>'+
  announcementTypes.map(([key,ko,desc,en,description])=>'<dt><span>'+key+'</span> '+L(ko,en)+'</dt><dd>'+L(desc,description)+'</dd>').join('')+
  '</dl><a href="https://info.arxiv.org/help/cross.html" target="_blank" rel="noopener">'+L('arXiv 교차 등록 안내','arXiv cross-listing guide')+' ↗</a> · <a href="https://info.arxiv.org/help/replace.html" target="_blank" rel="noopener">'+L('수정본 안내','Revision guide')+' ↗</a>'
 dialog.showModal()
}
$('typeHelp').onclick=e=>{
 const r=e.currentTarget.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.currentTarget.close()
}
function render(n=0){
 document.documentElement.lang=lang
 $('stamp').textContent='cs.RO · '+data.checked.slice(0,16).replace('T',' ')+' KST'
 for(let l of ['ko','en'])$(l).classList.toggle('active',l===lang)
 $('about').textContent=L('ⓘ 출처','ⓘ Source')
 $('mobile').textContent=L('필터','Filters')
 $('tabs').innerHTML=[L('▤ 피드','▤ Feed'),L('☆ 보관함','☆ Saved'),L('▦ 통계','▦ Trends')].map((x,i)=>btn(x+' <kbd>'+(i+1)+'</kbd>','view='+i+';render()',view===i,'nav-tab')).join('')
 const full=archive&&view!==1
 all=full?records:unique
 const latest=all[0].d
 $('scope').innerHTML=btn(L('논문별 최신','Latest per ID')+' '+number(unique.length),'archive=false;render()',!full)+btn(L('전체 공지','All notices')+' '+number(records.length),'archive=true;if(view===1)view=0;render()',full)
 $('month').innerHTML='<option value="">'+L('전체 월','All months')+'</option>'+months.map(m=>'<option>'+m+'</option>').join('')
 $('month').value=month
 $('month').onchange=e=>{month=e.target.value;days=0;date='';render()}
 const recent=(p,d)=>Date.parse(data.checked.slice(0,10))-Date.parse(p.d)<86400000*d
 $('kpi').innerHTML=[[full?L('전체 공지','All notices'):L('전체 논문','Papers'),all.length,'','reset()'],[L('최근 7일','Last 7 days'),all.filter(p=>recent(p,7)).length,'sky','reset();days=7;render()'],[L('최근 공지 ','Latest ')+latest.slice(5),all.filter(p=>p.d===latest).length,'emerald','reset();date=all[0].d;render()'],[L('보관함','Saved'),saved.size,'amber','reset(1)']].map(([x,y,c,a])=>btn('<span class="kpi-label">'+x+'</span><span class="kpi-value accent-'+c+'">'+number(y)+'</span>',a,false,'kpi-card clickable')).join('')
 $('searchInput').placeholder=L('제목, 초록, 키워드, arXiv ID 검색  /','Search title, abstract, keyword or ID  /')
 let sort=$('sort').selectedIndex===1
 $('sort').innerHTML='<option>'+L('최신순','Newest')+'</option><option>'+L('오래된 순','Oldest')+'</option>'
 $('sort').selectedIndex=+sort
 const words=$('searchInput').value.toLowerCase().trim().split(/\s+/)
 const pool=all.filter(p=>(!month||p.d.startsWith(month))&&(view!==1||saved.has(p.id))&&(!kind||p.k===kind)&&(!days||recent(p,days))&&(!date||date===p.d)&&words.every(w=>p.search.includes(w)))
 const rows=pool.filter(p=>(group<0||p.g===group)&&(!tag||p.tags.includes(tag)))
 if(sort)rows.reverse()
 const section=(x,b)=>'<div class="filter-group"><div class="filter-title">'+x+'</div><div class="chip-row">'+b+'</div></div>'
 $('rail').innerHTML='<div class="rail-header">'+L('필터','Filters')+btn(L('초기화','Reset'),'reset(view)',false,'link-btn')+'</div><div class="filter-title">'+L('연구 분야','Research areas')+'</div><div class="taxonomy-tree">'+groups.map((g,i)=>btn('<span class="tax-left"><i class="dot" style="background:'+g[2]+'"></i>'+name(i)+'</span><span class="count-pill">'+pool.filter(p=>p.g===i).length+'</span>','group=group==='+i+'?-1:'+i+';tag=\'\';render()',group===i,'tax-l1-btn')).join('')+'</div>'+section('<button class="type-trigger" aria-haspopup="dialog" aria-controls="typeHelp" onclick="showTypes()">'+L('공지 유형','Announcement')+' <span aria-hidden="true">?</span></button>',announcementTypes.map(([k])=>btn(k,"kind=kind==='"+k+"'?'':'"+k+"';render()",kind===k)).join(''))+section(L('수집 기간','Period'),[0,7,14,30,90].map(d=>btn(d?d+'d':L('전체','All'),'month=date=\'\';days='+d+';render()',days===d&&!date&&!month)).join(''))+section(L('세부 주제','Topics'),groups.flatMap(g=>Object.keys(g[3])).filter(k=>pool.some(p=>(group<0||p.g===group)&&p.tags.includes(k))).map(k=>btn(k,"tag=tag==='"+k+"'?'':'"+k+"';render()",tag===k)).join(''))
 $('count').textContent=number(rows.length)+(full?L('건',' notices'):L('편',' papers'))
 $('filters').innerHTML=[[group>=0?name(group):'','group=-1'],[tag,"tag=''"],[kind,"kind=''"],[date,"date=''"],[days?days+'d':'','days=0']].filter(x=>x[0]).map(([x,a])=>btn(x+' ×',a+';render()',true)).join(' ')
 page=Math.max(0,Math.min(n,Math.ceil(rows.length/50)-1))
 $('pages').innerHTML=''
 if(!rows.length){$('list').innerHTML='<div class="empty-cell">'+(view===1&&!saved.size?L('☆를 눌러 이 브라우저에 논문을 보관하세요.','Click ☆ to save papers in this browser.'):L('조건에 맞는 논문이 없습니다.','No matching papers.'))+'</div>';return}
 if(view===2){
  function chart(title,values){
   const max=Math.max(...values.map(v=>v[1]))
   return '<section><h3>'+title+'</h3>'+values.map(([x,y,c,a])=>btn('<span>'+x+'</span><i style="width:'+100*y/max+'%;background:'+c+'"></i>'+y,a+';view=0;render()',false,'bar')).join('')+'</section>'
  }
  const dates={}
  for(let p of rows)dates[p.d]=(dates[p.d]||0)+1
  $('list').innerHTML='<div id="chart">'+chart(L('연구 분야별 분포','By area'),groups.map((g,i)=>[name(i),rows.filter(p=>p.g===i).length,g[2],'group='+i]).sort((a,b)=>b[1]-a[1]))+chart(L('수집일별 분포 · 최근 30회','By date · latest 30'),Object.keys(dates).sort().reverse().slice(0,30).map(d=>[d,dates[d],'var(--sky)',"date='"+d+"'"]))+'</div>'
  return
 }
 $('list').innerHTML='<table class="feed-table"><thead><tr>'+[L('수집일','Date'),L('연구 분야','Area'),L('논문 제목 · 주제','Paper · Topics'),'arXiv','☆'].map((x,i)=>'<th style="width:'+['105px','130px','auto','118px','48px'][i]+'">'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(page*50,page*50+50).map(p=>'<tr onclick="openPaper('+p.idx+')"><td class="col-date">'+p.d+'<div class="meta">'+p.k+' · v'+p.v+'</div></td><td><span class="l1-badge" style="color:'+groups[p.g][2]+';background:'+groups[p.g][2]+'15">'+name(p.g)+'</span></td><td><button class="paper">'+esc(p.t)+'</button><div class="meta">'+p.tags.slice(0,5).join('　·　')+'</div></td><td><a onclick="event.stopPropagation()" target="_blank" rel="noopener" href="https://arxiv.org/abs/'+p.id+'v'+p.v+'">'+p.id+' ↗</a></td><td>'+btn(saved.has(p.id)?'★':'☆',"event.stopPropagation();star('"+p.id+"')",false,'star')+'</td></tr>').join('')+'</tbody></table>'
 if(rows.length>50)$('pages').innerHTML=(page?btn('←','render(page-1);scrollTo(0,0)'):'')+(page+1)+' / '+Math.ceil(rows.length/50)+(rows.length>(page+1)*50?btn('→','render(page+1);scrollTo(0,0)'):'')
}
function theme(t){
 document.documentElement.dataset.theme=localStorage.roTheme=t
 $('theme').textContent=t==='light'?'☾ Dark':'☀ Light'
}
theme(localStorage.roTheme||'light')
$('theme').onclick=()=>theme(localStorage.roTheme==='light'?'dark':'light')
$('mobile').onclick=()=>{$('rail').classList.toggle('open');scrollTo(0,0)}
$('detail').onclick=e=>{if(e.clientX<$('detail').getBoundingClientRect().left)$('detail').close()}
$('about').onclick=()=>{
 $('detail').innerHTML=btn('✕','this.closest(&quot;dialog&quot;).close()',false,'btn')+'<h2>arXiv Robotics Radar</h2><p>'+L('2024년 12월 30일부터 2026년 12월 25일까지 채널의 논문 공지 39,147건을 수집했습니다. 전체 공지에는 반복 공지와 이전 버전도 포함됩니다. 이후 매일 한국 시간 15시 17분에 공식 RSS를 확인합니다. 날짜는 수신일 또는 피드 발행일입니다.','All 39,147 paper notices received Dec 30, 2024 – Dec 25, 2026, including repeats and revisions. Daily official RSS check at 15:17 KST thereafter. Dates reflect receipt or feed publication.')+'</p><p>'+L('분야와 주제는 제목과 초록 일부에서 키워드로 추정합니다. 별표는 현재 브라우저에만 저장됩니다.','Areas and topics are keyword estimates from titles and excerpts. Stars stay in this browser.')+'</p><a href="https://rss.arxiv.org/rss/cs.RO">arXiv cs.RO RSS ↗</a><p>Thank you to arXiv for use of its open access interoperability. This site is independent of arXiv.</p>'
 $('detail').showModal()
}
fetch('papers.json',{cache:'no-cache'}).then(r=>r.json()).then(d=>{
 data=d
 const byID=new Map()
 records=d.papers.map((p,i)=>{
  p.idx=i
  if(!byID.has(p.id)||byID.get(p.id).v<p.v)byID.set(p.id,p)
  return classify(p)
 })
 unique=[...byID.values()].sort((a,b)=>a.idx-b.idx)
 months=[...new Set(records.map(p=>p.d.slice(0,7)))]
 let timer
 $('searchInput').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>render(),120)}
 $('sort').onchange=()=>render()
 for(const l of ['ko','en'])$(l).onclick=()=>{
  lang=localStorage.lang=l;url.searchParams.set('lang',l);history.replaceState(null,'',url);render(page)
 }
 document.onkeydown=e=>{
  if($('typeHelp').open||$('detail').open||e.target.matches('input,select')||e.ctrlKey||e.metaKey)return
  if(e.key==='/'){e.preventDefault();$('searchInput').focus()}
  if(['1','2','3'].includes(e.key)){view=+e.key-1;render()}
 }
 render()
}).catch(e=>{$('list').textContent=L('데이터를 불러오지 못했습니다. 새로고침해 주세요.','Could not load data. Please refresh.');console.error(e)})
