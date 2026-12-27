const $=id=>document.getElementById(id)
let lang='ko'
const L=(ko,en)=>lang==='ko'?ko:en
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const sizes=[10,25,50,100,200,500,1000]
let pageSize=sizes.find(k=>k===Number(localStorage.roPageSize))||1000
const saved=new Set(JSON.parse(localStorage.roStars||'[]'))
let records,unique,months,archive=false,month='',data,all,view=0,group=-1,sub=-1,tag='',kind='',days=0,date='',page=0
const name=i=>groups[i][lang==='ko'?0:1]
const childName=(g,j)=>data.fields[g][j][lang==='ko'?0:1]
const colors=['#0284c7','#7c3aed','#059669','#db2777','#d97706','#0d9488','#9333ea','#64748b','#c2410c','#4f46e5']
const axis=()=>group<0?groups:data.fields[group].map((labels,i)=>[...labels,colors[i]])
const axisId=p=>group<0?p.g:p.sub
const axisName=i=>group<0?name(i):childName(group,i)
function pickAxis(i){
 if(i<0)return
 if(group<0){group=i;sub=-1}
 else sub=i
}
let treeMode='auto'
function setTreeMode(mode){
 treeMode=mode
 render(page)
}
function chooseGroup(i){
 if(treeMode==='none'){
  treeMode='auto'
  if(group===i){render(page);return}
 }
 group=group===i?-1:i
 sub=-1
 tag=''
 render()
}
function chooseSub(parent,i){
 sub=group===parent&&sub===i?-1:i
 group=parent
 tag=''
 render()
}
const foldText=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const parseQuery=raw=>foldText(raw).replace(/[,;()]+/g,' ').trim().split(/\s+/).filter(Boolean)
const wordMatches=(hay,w)=>{if(!hay)return false;if(hay.includes(w))return true;const wc=w.replace(/[-_.'’]+/g,'');return wc.length>=2&&wc!==w&&hay.includes(wc)}
const number=n=>n.toLocaleString('en-US')
const btn=(label,action,active=false,cls='chip')=>'<button class="'+cls+(active?' active':'')+'" onclick="'+action+'">'+label+'</button>'
function reset(v=0){treeMode='auto';rankFilters=[];rankQuery="";view=v;group=sub=-1;month=tag=kind=date=$('searchInput').value='';days=0;$('sort').selectedIndex=0;render()}
function star(id){
 if(saved.has(id))saved.delete(id);else saved.add(id)
 localStorage.roStars=JSON.stringify([...saved]);render(page)
}
const countries={ko:new Intl.DisplayNames(['ko'],{type:'region'}),en:new Intl.DisplayNames(['en'],{type:'region'})}
function orgName(p,org,index){
 const flags=(p.org.countries?.[index]||'').split(' ').filter(code=>/^[A-Z]{2}$/.test(code)).map(code=>{
  const region=esc(countries[L('ko','en')].of(code))
  return '<img class="org-flag" loading="lazy" width="16" height="12" src="./flags/'+code.toLowerCase()+'.svg" alt="'+region+'" title="'+region+'">'
 }).join('')
 return '<button class="org-authors" title="'+L('소속 저자별 순위','Rank authors at this institution')+'" onclick="event.stopPropagation();paperAuthors('+p.idx+','+index+')">'+flags+esc(org)+'</button>'
}
function pickTag(t){tag=tag===t?'':t;render()}
function orgLine(p){
 if(!p.org)return '<div class="org-list"><span class="org-missing">'+L('소속 미확인','Affiliations unavailable')+'</span></div>'
 const {top,covered,total}=p.org
 return '<div class="org-list">'+top.map(([org,n],i)=>'<span class="org-chip">'+orgName(p,org,i)+'<b class="org-count">'+n+L('명','')+'</b></span>').join('')+
  (covered<total?'<span class="org-partial">'+L('일부 확인','Partial')+'</span>':'')+'</div>'
}
function orgDetail(p){
 const heading='<h3>'+L('저자 소속 · 상위 5곳','Author affiliations · Top 5')+'</h3>'
 if(!p.org)return heading+'<div class="meta">'+L('이 논문의 저자별 소속을 확인하지 못했습니다.','No verified author–institution links for this paper.')+'</div>'
 const {top,source,covered,total}=p.org
 const [label,href]=source.startsWith('W')?['OpenAlex','https://openalex.org/'+source]:
  p.org.pdf?['arXiv PDF · '+source+' p.1','https://arxiv.org/pdf/'+p.id+source+'#page=1']:
  source.startsWith('v')?['arXiv '+source,'https://arxiv.org/abs/'+p.id+source]:
  ['COMET','https://huggingface.co/datasets/cometadata/arxiv-author-affiliations-matched-ror-ids']
 return heading+'<div class="org-note">'+L('출처에 수록된 저자 '+total+'명 중 '+covered+'명 소속 확인','Affiliations found for '+covered+' of '+total+' listed authors')+
  ' · <a href="'+esc(href)+'" target="_blank" rel="noopener">'+esc(label)+' ↗</a></div>'+
  '<ol class="org-detail">'+top.map(([org,n],i)=>'<li><span>'+orgName(p,org,i)+'</span><strong>'+n+L('명','')+'</strong></li>').join('')+'</ol>'+
  '<div class="org-note">'+L('깃발은 기관의 국가·지역을 나타냅니다. 논문 ID 기준으로 모든 버전에 같은 집계를 표시합니다. 공동 소속은 각 기관에 한 번씩 집계하며 동률은 기관명순입니다.','Flags indicate institutional countries or regions. All versions share paper-level counts. Each author counts once per affiliated institution. Ties are sorted by institution name.')+'</div>'
}
function brief(p,showBadge=true){
 const ai=p.tldr?.[lang==='ko'?0:1]
 const color=groups[p.g]?.[2]||''
 const title=ai
  ?L('AI가 초록을 바탕으로 핵심 방법과 결과를 한 줄로 요약했습니다.','AI-generated one-line summary of the method and key results.')
  :L('이 버전의 초록에서 기여나 결과를 설명하는 문장을 자동으로 골랐습니다.','A sentence automatically selected from this version’s abstract to summarize its contribution or results.')
 const cls='brief'+(showBadge?'':' brief-cell')+(ai?' is-ai':'')
 const badge=showBadge?(ai?'<b>AI TL;DR</b>':'<b>TL;DR</b>'):''
 const body=ai?esc(ai):(p.briefHtml||esc(p.b.slice(...p.brief)))
 const style=color?' style="--brief-accent:'+color+'"':''
 return '<div class="'+cls+'"'+style+' title="'+title+'">'+badge+body+'</div>'
}
function highlightAbstract(){
 const words=$('searchInput').value.trim().split(/\s+/).filter(Boolean).sort((a,b)=>b.length-a.length)
 if(!words.length)return
 const walker=document.createTreeWalker($('detail').querySelector('.abstract'),NodeFilter.SHOW_TEXT)
 const nodes=[]
 while(walker.nextNode())if(!walker.currentNode.parentElement.closest('math'))nodes.push(walker.currentNode)
 for(const node of nodes){
  const text=node.data
  const lower=text.toLowerCase()
  if(lower.length!==text.length)continue
  let start=0
  const parts=[]
  while(start<text.length){
   let next=-1,len=0
   for(const w of words){
    const i=lower.indexOf(w.toLowerCase(),start)
    if(i>=0&&(next<0||i<next)){next=i;len=w.length}
   }
   if(next<0)break
   const mark=document.createElement('mark')
   mark.textContent=text.slice(next,next+len)
   parts.push(text.slice(start,next),mark)
   start=next+len
  }
  if(parts.length)node.replaceWith(...parts,text.slice(start))
 }
}
function openPaper(i){const p=archiveReady?records[i]:records.find(x=>x.idx===i);
 $('detail').innerHTML='<div class="rail-header">arXiv · '+p.id+'v'+p.v+btn('✕', 'this.closest(&quot;dialog&quot;).close()',false,'btn')+'</div><br><h2>'+(p.tHtml||esc(p.t))+'</h2>'+brief(p)+'<p class="meta">'+name(p.g)+' › '+childName(p.g,p.sub)+'<br>'+p.d+' · '+p.k+' · '+p.tags.join(' / ')+'</p><a class="btn" target="_blank" rel="noopener" href="https://arxiv.org/abs/'+p.id+'v'+p.v+'">arXiv ↗</a> <a class="btn" target="_blank" rel="noopener" href="https://arxiv.org/pdf/'+p.id+'v'+p.v+'">PDF ↗</a>'+'<h3>'+L('전체 초록','Full abstract')+'</h3><p class="abstract">'+(p.bHtml||esc(p.b))+'</p>'+orgDetail(p)+'<div id="similarBox"></div>'
 const versions=records.filter(x=>x.id===p.id)
 if(versions.length>1){
  $('detail').innerHTML+='<h3>'+L('전체 공지 이력','Announcement history')+' · '+versions.length+'</h3><div class="chip-row">'+versions.map(x=>btn(x.d+' · v'+x.v+' · '+x.k,'openPaper('+x.idx+')',x===p)).join('')+'</div>'
 }
 highlightAbstract()
 if(typeof renderSimilarInDetail==='function')renderSimilarInDetail(p)
 $('detail').scrollTop=0
 $('detail').showModal()
 activePaper=paperKey(p)
 syncLink()
}
const announcementTypes=[
 ['new','신규 논문','로봇공학(cs.RO)이 주 분야인 새 논문입니다.','New submission','A new paper with Robotics (cs.RO) as its primary category.'],
 ['cross','교차 등록','다른 분야의 논문이 로봇공학에도 등록된 경우입니다. 예를 들어 컴퓨터 비전(cs.CV) 논문을 로봇공학에서도 볼 수 있습니다.','Cross-listing','A paper listed in Robotics whose primary category is another field, such as Computer Vision (cs.CV).'],
 ['replace','수정본','로봇공학이 주 분야인 기존 논문의 새 버전입니다.','Revision','A new version of a paper whose primary category is Robotics.'],
 ['replace-cross','교차 등록 논문의 수정본','로봇공학에 교차 등록된 논문의 새 버전입니다.','Cross-listed revision','A new version of a paper cross-listed in Robotics from another field.']
]
function helpHeader(title){
 return '<div class="rail-header"><h2 id="typeTitle">'+title+'</h2><button class="btn" autofocus aria-label="'+L('닫기','Close')+'" onclick="this.closest(&quot;dialog&quot;).close()">✕</button></div>'
}
function showScopeHelp(full){
 const dialog=$('typeHelp')
 const selected='<span>'+L('현재 선택','Selected')+'</span>'
 const latest=L('논문별 최신','Latest per ID')
 const notices=L('전체 공지','All notices')
 dialog.innerHTML=helpHeader(L('논문 수와 공지 수는 왜 다른가요?','Why are the counts different?'))+
  '<dl><dt>'+latest+' · '+number(data.latest.total)+L('편',' papers')+(!full?selected:'')+'</dt><dd>'+
  L('같은 arXiv ID의 논문은 수집한 버전 중 가장 최신 버전만 한 번 셉니다. 피드에서 논문을 찾아볼 때 쓰는 기본 설정입니다.','Each arXiv ID counts once, using the highest version collected. This is the default for browsing papers in the feed.')+
  '</dd><dt>'+notices+' · '+number(data.notices.total)+L('건',' notices')+(full?selected:'')+'</dt><dd>'+
  L('같은 논문도 최초 등록, 수정본, 반복 공지를 각각 셉니다. 언제 어떤 버전이 올라왔는지 살펴볼 때 유용합니다.','Each collected announcement counts separately, including revisions and repeat notices. Use this view to follow the publication history.')+
  '</dd></dl><div class="scope-example">'+L('한 논문의 v1, v2, v3가 한 번씩 공지됐다면','If v1, v2 and v3 of a paper were each announced once')+
  '<br>'+latest+' <strong>'+L('1편','1 paper')+'</strong> (v3) &nbsp; · &nbsp; '+notices+' <strong>'+L('3건','3 notices')+'</strong> (v1, v2, v3)</div>'
 dialog.showModal()
 showPanel('scope')
}
function showTypes(){
 const dialog=$('typeHelp')
 dialog.innerHTML=helpHeader(L('공지 유형','Announcement types'))+'<dl>'+
  announcementTypes.map(([key,ko,desc,en,description])=>'<dt><span>'+key+'</span> '+L(ko,en)+'</dt><dd>'+L(desc,description)+'</dd>').join('')+
  '</dl><a href="https://info.arxiv.org/help/cross.html" target="_blank" rel="noopener">'+L('arXiv 교차 등록 안내','arXiv cross-listing guide')+' ↗</a> · <a href="https://info.arxiv.org/help/replace.html" target="_blank" rel="noopener">'+L('수정본 안내','Revision guide')+' ↗</a>'
 dialog.showModal()
 showPanel('types')
}
$('typeHelp').onclick=e=>{
 const r=e.currentTarget.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.currentTarget.close()
}
let shareMode=false,volumeFull=true,statsArchive=report===0
function openPeriod(period,area){
 // Keep the active search, topic and date constraints when drilling into a bar.
 archive=statsArchive
 if(!month||period.length>month.length)month=period
 pickAxis(area)
 view=0
 render()
 scrollTo(0,0)
}
function annualChart(rows,full){
 const monthly=!!month
 const bins=new Map(),labels=axis()
 for(const p of rows){
  if(!monthly && !date && p.d.startsWith('2024-'))continue
  const key=p.d.slice(0,monthly?7:4)
  if(!bins.has(key))bins.set(key,{key,total:0,counts:labels.map(()=>0),first:p.d,last:p.d})
  const b=bins.get(key)
  b.total++
  b.counts[axisId(p)]++
  if(p.d<b.first)b.first=p.d
  if(p.d>b.last)b.last=p.d
 }
 if(!bins.size)return ''
 const periods=[...bins.values()].sort((a,b)=>a.key.localeCompare(b.key))
 const max=Math.max(...periods.map(b=>b.total))
 const shareVal=(b,i)=>100*b.counts[i]/b.total
 const percent=(b,i)=>shareVal(b,i).toFixed(1)+'%'
 const action=(b,i)=>'openPeriod(&quot;'+b.key+'&quot;,'+i+')'
 const title=monthly?month.slice(0,4)+L('년 월별 수집량',' monthly volume'):L('연도별 수집량','Annual volume')
 const unit=full?L('건',' notices'):L('편',' papers')
 const note=full?L('수정·반복 공지를 포함한 수집일 기준','By receipt date, including revisions and repeats'):L('논문별 최신 버전의 수집일 기준','By receipt date of the latest version per paper')
 const legend=labels.map((g,i)=>btn('<i style="background:'+g[2]+'"></i>'+esc(axisName(i)),'pickAxis('+i+');archive=statsArchive;view=0;render()',false,'legend-pill')).join('')
 const bars=periods.map(b=>{
  const range=b.first.slice(5).replace('-','/')+' – '+b.last.slice(5).replace('-','/')
  const barRatio=shareMode?1:b.total/max
  const segments=b.counts.map((n,i)=>{
   if(!n)return ''
   const pctNum=shareVal(b,i)
   const visualPct=pctNum*barRatio
   const label=b.key+' · '+axisName(i)+' · '+number(n)+unit+' ('+percent(b,i)+')'
   const inner=visualPct>=8.5?'<span class="seg-pct">'+Math.round(pctNum)+'%</span>':''
   return '<button title="'+label+'" aria-label="'+label+'" onclick="'+action(b,i)+'" style="background:'+labels[i][2]+';width:'+pctNum+'%">'+inner+'</button>'
  }).join('')
  return '<div class="year-row">'+btn('<strong>'+b.key+'</strong><small>'+range+'</small>',action(b,-1),false,'period')+
   '<div class="track"><div class="stack" style="width:'+100*barRatio+'%">'+segments+'</div></div>'+
   btn(number(b.total)+unit,action(b,-1),false,'year-total')+'</div>'
 }).join('')
 const showDelta=periods.length>=2&&periods.length<=6
 const maxShare=Math.max(1,...periods.flatMap(b=>b.counts.map((_,i)=>shareVal(b,i))))
 const table=labels.map((g,i)=>{
  let deltaCell=''
  if(showDelta){
   const d=shareVal(periods[periods.length-1],i)-shareVal(periods[periods.length-2],i)
   const cls=d>=0.15?'delta-up':d<=-0.15?'delta-down':'delta-flat'
   const sign=d>=0.05?'+':''
   deltaCell='<td><span class="delta-pill '+cls+'">'+sign+d.toFixed(1)+'%p</span></td>'
  }
  return '<tr><th scope="row"><i style="background:'+g[2]+'"></i>'+esc(axisName(i))+'</th>'+periods.map(b=>{
   const n=b.counts[i]
   const w=Math.min(100,100*shareVal(b,i)/maxShare)
   return '<td>'+(n?btn('<strong>'+percent(b,i)+'</strong><small>'+number(n)+L(full?'건':'편','')+'</small><span class="cell-bar" style="width:'+w.toFixed(1)+'%;background:'+g[2]+'"></span>',action(b,i),false,'area-cell'):'—')+'</td>'
  }).join('')+deltaCell+'</tr>'
 }).join('')
 return '<section class="stats-card annual-card"><div class="stats-card-head"><div><h3>'+title+'</h3><p class="stats-sub">'+note+L(' · 날짜는 해당 기간의 첫 수집일과 마지막 수집일입니다.',' · Dates indicate the first and last matching records.')+'</p></div><div class="seg-toggle">'+
  btn(L('수집 수','Count'),'shareMode=false;render()',!shareMode)+btn(L('분야 비율','Share'),'shareMode=true;render()',shareMode)+'</div></div>'+
  '<div class="stats-legend">'+legend+'</div><div class="annual-bars">'+bars+'</div></section>'+
  '<section class="stats-card matrix-card"><div class="stats-card-head"><div><h3>'+L('연구 분야별 비율','Research area shares')+'</h3><p class="stats-sub">'+L('비율이나 막대를 누르면 해당 논문 목록이 열립니다.','Select a share or bar to view matching papers.')+'</p></div></div>'+
  '<div class="matrix"><table><thead><tr><th>'+(group<0?L('주 연구 분야','Primary area'):L('세부 분야','Subfield'))+'</th>'+periods.map(b=>'<th>'+b.key+'</th>').join('')+(showDelta?'<th>'+L('증감','Δ')+'</th>':'')+'</tr></thead><tbody>'+table+'</tbody></table></div></section>'
}

function render(n=0,edit=''){
 drawView(n)
 if(!restoring)queueMicrotask(()=>syncLink(edit))
}
function drawView(n){
 document.documentElement.lang=lang
 $('cvLink').innerHTML='<span class="radar-switch-badge is-cv" aria-hidden="true">CV</span><span>'+L('컴퓨터 비전','Vision')+'</span><span class="radar-switch-arrow" aria-hidden="true">↗</span>'
 $('cvLink').href='https://gisbi-kim.github.io/arxiv-cv-radar/?lang='+lang+'&size='+pageSize+(view===3?'&view=map':view===2?'&view=stats'+(report&&report<4?'&report='+reports[report]:''):'')
 $('cvLink').title=L('arXiv Computer Vision Radar (cs.CV)로 이동','Open arXiv Computer Vision Radar (cs.CV)')
 $('stamp').textContent='cs.RO · '+data.checked.slice(0,16).replace('T',' ')+' KST'
 for(let l of ['ko','en'])$(l).classList.toggle('active',l===lang)
 $('about').textContent=L('ⓘ 출처','ⓘ Source')
 $('mobile').textContent=L('필터','Filters')
 $('tabs').innerHTML=[L('▤ 피드','▤ Feed'),L('☆ 보관함','☆ Saved'),L('▦ 통계','▦ Trends'),L('✦ 지도','✦ Map')].map((x,i)=>btn(x+' <kbd>'+(i+1)+'</kbd>','view='+i+';render()',view===i,'nav-tab')).join('')
 reportTabs()
 const full=view===2?statsArchive:archive&&view!==1
 $('scopeHelp').innerHTML='<span aria-hidden="true">?</span>'+L('집계 기준','How counts work')
 $('scopeHelp').onclick=()=>showScopeHelp(full)
 all=full?records:unique
 const stats=full?data.notices:data.latest
 const latest=all[0].d
 $('scope').innerHTML=btn(L('논문별 최신','Latest per ID')+' '+number(data.latest.total),'if(view===2)statsArchive=false;else archive=false;render()',!full)+btn(L('전체 공지','All notices')+' '+number(data.notices.total),'if(view===2)statsArchive=true;else archive=true;if(view===1)view=0;render()',full)
 $('month').innerHTML='<option value="">'+L('전체 기간','All dates')+'</option>'+[...new Set(months.map(m=>m.slice(0,4)))].map(y=>'<option value="'+y+'">'+y+L('년','')+'</option>').join('')+months.map(m=>'<option>'+m+'</option>').join('')
 $('month').value=month
 $('month').onchange=e=>{month=e.target.value;days=0;date='';render()}
 const cutoff=new Date(Date.parse(data.checked.slice(0,10))-(days-1)*86400000).toISOString().slice(0,10)
 $('kpi').innerHTML=[[full?L('전체 공지','All notices'):L('전체 논문','Papers'),stats.total,'','archive='+full+';reset()'],[L('최근 7일','Last 7 days'),stats.week,'sky','archive='+full+';reset();days=7;render()'],[L('최근 공지 ','Latest ')+latest.slice(5),stats.last,'emerald','archive='+full+';reset();date=all[0].d;render()'],[L('보관함','Saved'),saved.size,'amber','reset(1)']].map(([x,y,c,a])=>btn('<span class="kpi-label">'+x+'</span><span class="kpi-value accent-'+c+'">'+number(y)+'</span>',a,false,'kpi-card clickable')).join('')
 $('searchInput').placeholder=L('제목, 전체 초록, 저자, 소속기관, 주제, ID 검색  /','Search title, abstract, author, institution, topic or ID  /')
 const sizeMenu=$('pageSize')
 sizeMenu.hidden=view===2||view===3
 $('sort').hidden=view===2||view===3
 sizeMenu.setAttribute('aria-label',L('페이지당 보기','Items per page'))
 sizeMenu.innerHTML=sizes.map(k=>'<option value="'+k+'">'+L(number(k)+(full?'건씩 보기':'편씩 보기'),number(k)+' / page')+'</option>').join('')
 sizeMenu.value=pageSize
 let sort=$('sort').selectedIndex===1
 $('sort').innerHTML='<option>'+L('최신순','Newest')+'</option><option>'+L('오래된 순','Oldest')+'</option>'
 $('sort').selectedIndex=+sort
 const words=parseQuery($('searchInput').value)
 // The direct map is complete without the archive. Filtered totals always
 // wait for the full index so a preview can never become a search result.
 const constrained=!!(n||rankFilters.length||month||kind||days||date||words[0]||group>=0||tag||sort)
 const directMap=!archiveReady&&data.pointFile&&view===3&&!full&&!constrained&&(!activePaper||$('detail').open)
 if(!archiveReady&&(!directMap||activePaper))loadArchive()
 const filtered=constrained||(view!==0&&!directMap)
 const preview=!archiveReady&&!filtered
 const pool=all.filter(p=>(!rankFilters.length||rankFilters.every(e=>hasEntity(p,e)))&&(!month||p.d.startsWith(month))&&(view!==1||saved.has(p.id))&&(!kind||p.k===kind)&&(!days||p.d>=cutoff)&&(!date||date===p.d)&&(!words[0]||words.every(w=>{const hay=(p.search??=foldText([p.id,p.t,p.t.replace(/[-_]+/g,''),p.b,(p.tHtml||'').replace(/<[^>]*>/g,''),...data.fields[p.g][p.sub],...p.tags,...(p.tldr||[]),...(p.org?.top.map(pair=>pair[0])||[]),...(p.org?.people?.flatMap(list=>list.flatMap(([a])=>[a,a.replace(/[-.'’]+/g,''),a.replace(/[\s\-.'’]+/g,'')]))||[])].join(' ')));return wordMatches(hay,w)})))
 const rows=pool.filter(p=>(group<0||p.g===group)&&(sub<0||p.sub===sub)&&(!tag||p.tags.includes(tag)))
 // The inline snapshot also contains older versions for the detail dialog.
 if(preview&&rows.length>50)rows.length=50
 if(sort)rows.reverse()
 const section=(x,b)=>'<div class="filter-group"><div class="filter-title">'+x+'</div><div class="chip-row">'+b+'</div></div>'
 const areaCounts=preview?stats.counts:groups.map(()=>0)
 if(!preview)for(const paper of pool)areaCounts[paper.g]++
 const areaHeader='<div class="area-header"><span class="filter-title">'+L('연구 분야','Research areas')+'</span><div>'+
  btn(L('전체 펼치기','Expand all'),"setTreeMode('all')",false,'link-btn expand-all')+
  btn(L('전체 접기','Collapse all'),"setTreeMode('none')",false,'link-btn collapse-all')+'</div></div>'
 const areaButtons=groups.map((g,i)=>{
  const label='<span class="tax-left"><i class="dot" style="background:'+g[2]+'"></i><span>'+esc(name(i))+'</span></span>'
  const count='<span class="count-pill">'+number(areaCounts[i])+'</span>'
  const expanded=treeMode==='all'||(treeMode==='auto'&&group===i)
  const parent=btn('<span class="tree-arrow" aria-hidden="true">'+(expanded?'▾':'▸')+'</span>'+label+count,'chooseGroup('+i+')',group===i,'tax-l1-btn')
  if(!expanded)return parent
  const counts=preview?stats.children[i]:data.fields[i].map(()=>0)
  if(!preview)for(const p of pool)if(p.g===i)counts[p.sub]++
  return parent+'<div class="tax-l2-list">'+counts.map((n,j)=>btn('<span>'+childName(i,j)+'</span><span class="count-pill">'+number(n)+'</span>','chooseSub('+i+','+j+')',group===i&&sub===j,'tax-l2-btn')).join('')+'</div>'
 }).join('')
 $('rail').innerHTML='<div class="rail-header">'+L('필터','Filters')+btn(L('초기화','Reset'),'reset(view)',false,'link-btn')+'</div>'+areaHeader+'<div class="taxonomy-tree">'+areaButtons+'</div>'+section('<button class="type-trigger" aria-haspopup="dialog" aria-controls="typeHelp" onclick="showTypes()">'+L('공지 유형','Announcement')+' <span aria-hidden="true">?</span></button>',announcementTypes.map(([k])=>btn(k,"kind=kind==='"+k+"'?'':'"+k+"';render()",kind===k)).join(''))+section(L('수집 기간','Period'),[0,7,14,30,90].map(d=>btn(d?d+'d':L('전체','All'),'month=date=\'\';days='+d+';render()',days===d&&!date&&!month)).join(''))+section(L('세부 주제','Topics'),groups.flatMap(g=>Object.keys(g[3])).filter(k=>preview||pool.some(p=>(group<0||p.g===group)&&(sub<0||p.sub===sub)&&p.tags.includes(k))).map(k=>btn(k,"tag=tag==='"+k+"'?'':'"+k+"';render()",tag===k)).join(''))
 const total=preview?stats.total:rows.length
 $('count').textContent=!archiveReady&&filtered?L('전체 이력 확인 중…','Checking archive…'):number(total)+(full?L('건',' notices'):L('편',' papers'))
 if(directMap){
  $('filters').innerHTML=$('pages').innerHTML=''
  renderMap(null)
  return
 }
 if(!archiveReady&&filtered){
  page=n
  $('pages').innerHTML=''
  $('list').innerHTML='<div class="empty-cell">'+L('전체 이력 확인 중…','Checking archive…')+'</div>'
  return
 }
 $('filters').innerHTML=[...rankFilters.map((e,i)=>[esc(e.country?regionName(e.key):e.label),'rankFilters.splice('+i+',1)']),[group>=0?name(group):'','group=sub=-1'],[sub>=0?childName(group,sub):'','sub=-1'],[tag,"tag=''"],[kind,"kind=''"],[date,"date=''"],[days?days+'d':'','days=0']].filter(x=>x[0]).map(([x,a])=>btn(x+' ×',a+';render()',true)).join(' ')
 if(words[0]){
  const hint=document.createElement('span')
  hint.className='search-scope'
  hint.textContent=L('검색 범위  ·  제목, 전체 초록, 저자(소속 확인 논문), 세부 분야, 주제, 상위 5개 소속기관, arXiv ID  ·  PDF 본문 제외','Search covers titles, full abstracts, authors (matched papers), subfields, topics, top five institutions and arXiv IDs. PDF text is excluded.')
  $('filters').append(hint)
 }
 page=Math.max(0,Math.min(n,Math.ceil(total/pageSize)-1))
 $('pages').innerHTML=''
 if(!rows.length){$('list').innerHTML='<div class="empty-cell">'+(view===1&&!saved.size?L('☆를 눌러 이 브라우저에 논문을 보관하세요.','Click ☆ to save papers in this browser.'):L('조건에 맞는 논문이 없습니다.','No matching papers.'))+'</div>';return}
 if(view===3){renderMap(rows);return}
 if(view===2){
  if(report){showRanks(rows,full);return}
  const unit=full?L('건',' notices'):L('편',' papers')
  const areaValues=axis().map((g,i)=>[axisName(i),rows.filter(p=>axisId(p)===i).length,g[2],'pickAxis('+i+')']).sort((a,b)=>b[1]-a[1])
  const areaMax=Math.max(1,...areaValues.map(v=>v[1]))
  const distCard='<section class="stats-card dist-card"><div class="stats-card-head"><div><h3>'+(group<0?L('연구 분야별 분포','By area'):L('세부 분야별 분포','By subfield'))+'</h3><p class="stats-sub">'+L('막대를 누르면 해당 분야 피드로 이동합니다.','Select a bar to filter the feed.')+'</p></div><span class="stats-badge">'+number(rows.length)+unit+'</span></div><div class="dist-list">'+
   areaValues.map(([x,y,c,a])=>btn('<span class="dist-label"><i style="background:'+c+'"></i><span>'+esc(x)+'</span></span><span class="dist-track"><i style="width:'+(100*y/areaMax).toFixed(1)+'%;background:'+c+'"></i></span><span class="dist-val"><b>'+number(y)+'</b><small>'+pct(y,rows.length)+'</small></span>',a+';archive=statsArchive;view=0;render()',false,'dist-row')).join('')+'</div></section>'
  const dates={}
  for(let p of rows)dates[p.d]=(dates[p.d]||0)+1
  const recent=Object.keys(dates).sort().reverse().slice(0,30).reverse().map(d=>[d,dates[d]])
  const dayMax=Math.max(1,...recent.map(v=>v[1]))
  const dayAvg=recent.length?recent.reduce((s,v)=>s+v[1],0)/recent.length:0
  const avgPct=Math.min(96,100*dayAvg/dayMax)
  const latestDay=recent[recent.length-1]
  const midDay=recent[Math.floor(recent.length/2)]
  const dailyCols=recent.map(([d,v])=>{
   const h=Math.max(2,100*v/dayMax)
   const lbl=d+' · '+number(v)+unit
   return '<button class="daily-col" aria-label="'+lbl+'" onclick="date=\''+d+'\';archive=statsArchive;view=0;render()"><span class="daily-tip"><b>'+d+'</b> · '+number(v)+unit+'</span><span class="daily-bar" style="height:'+h.toFixed(1)+'%"></span></button>'
  }).join('')
  const dailyCard='<section class="stats-card daily-card"><div class="stats-card-head"><div><h3>'+L('수집일별 추이 · 최근 '+recent.length+'회','Daily trend · latest '+recent.length)+'</h3><p class="stats-sub">'+L('오래된 날짜 → 최신 날짜 · 막대를 누르면 해당 날짜 목록이 열립니다.','Oldest → newest · select any bar to filter by date.')+'</p></div><div class="daily-stats"><span class="daily-stat">'+L('최대','Peak')+'<b>'+number(dayMax)+'</b></span><span class="daily-stat">'+L('평균','Avg')+'<b>'+number(Math.round(dayAvg))+'</b></span>'+(latestDay?'<span class="daily-stat">'+L('최근','Latest')+'<b>'+number(latestDay[1])+'</b></span>':'')+'</div></div><div class="daily-chart-wrap"><div class="daily-plot"><div class="daily-grid-line" style="bottom:100%"><span>'+number(dayMax)+'</span></div><div class="daily-grid-line" style="bottom:50%"><span>'+number(Math.round(dayMax/2))+'</span></div><div class="daily-grid-line" style="bottom:0"><span>0</span></div><div class="daily-avg-line" style="bottom:'+avgPct.toFixed(1)+'%"><span>'+L('평균 ','Avg ')+number(Math.round(dayAvg))+'</span></div>'+dailyCols+'</div><div class="daily-axis"><span>'+(recent[0]?recent[0][0].slice(5):'')+'</span><span>'+(recent.length>2&&midDay?midDay[0].slice(5):'')+'</span><span>'+(latestDay?latestDay[0].slice(5):'')+'</span></div></div></section>'
  $('list').innerHTML='<div class="stats-shell">'+annualChart(rows,full)+'<div class="stats-charts-grid">'+distCard+dailyCard+'</div></div>'
  return
 }
 $('list').innerHTML='<table class="feed-table"><thead><tr>'+[L('수집일','Date'),L('연구 분야','Area'),L('논문 제목 · 키워드 · 소속','Paper · Topics · Affiliations'),'TL;DR','arXiv','☆'].map((x,i)=>'<th style="width:'+['98px','134px','auto','29%','118px','42px'][i]+'">'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(page*pageSize,(page+1)*pageSize).map(p=>'<tr onclick="openPaper('+p.idx+')"><td class="col-date"><div class="date-day">'+p.d+'</div><span class="date-kind">'+p.k+' · v'+p.v+'</span></td><td><span class="l1-badge" style="color:'+groups[p.g][2]+';background:'+groups[p.g][2]+'15">'+name(p.g)+'</span><div class="subfield">'+childName(p.g,p.sub)+'</div></td><td><div class="paper-cell"><button class="paper">'+(p.tHtml||esc(p.t))+'</button>'+(p.tags.length?'<div class="paper-tags">'+p.tags.slice(0,5).map(t=>'<button class="paper-tag'+(tag===t?' active':'')+'" data-tag="'+esc(t)+'" onclick="event.stopPropagation();pickTag(this.dataset.tag)">'+esc(t)+'</button>').join('')+'</div>':'')+orgLine(p)+'</div></td><td class="col-tldr">'+brief(p,false)+'</td><td><div class="link-cell"><a class="arxiv-link" onclick="event.stopPropagation()" target="_blank" rel="noopener" href="https://arxiv.org/abs/'+p.id+'v'+p.v+'">'+p.id+' ↗</a>'+(data.mapFile&&!p.unmapped?'<button class="map-jump-btn" title="'+L('하이퍼스페이스 지도에서 위치 보기','View paper in hyperspace map')+'" onclick="event.stopPropagation();flyToPaper(\''+p.id+'\')">'+L('✦ 지도 보기','✦ On Map')+'</button>':'')+'</div></td><td>'+btn(saved.has(p.id)?'★':'☆',"event.stopPropagation();star('"+p.id+"')",false,'star')+'</td></tr>').join('')+'</tbody></table>'
 if(total>pageSize)$('pages').innerHTML=(page?btn('←','render(page-1);scrollTo(0,0)'):'')+(page+1)+' / '+Math.ceil(total/pageSize)+(total>(page+1)*pageSize?btn('→','render(page+1);scrollTo(0,0)'):'')
}
function theme(t){
 document.documentElement.dataset.theme=localStorage.roTheme=t
 $('theme').textContent=t==='light'?'☾ Dark':'☀ Light'
 if(typeof scheduleMapDraw==='function'&&view===3)scheduleMapDraw()
}
theme(localStorage.roTheme||'light')
$('theme').onclick=()=>theme(localStorage.roTheme==='light'?'dark':'light')
$('mobile').onclick=()=>{$('rail').classList.toggle('open');scrollTo(0,0)}
$('detail').onclick=e=>{if(e.clientX<$('detail').getBoundingClientRect().left)$('detail').close()}
$('about').onclick=()=>{
 $('detail').innerHTML=btn('✕','this.closest(&quot;dialog&quot;).close()',false,'btn')+'<h2>arXiv Robotics Radar</h2><p>'+L('2024년 12월 30일부터 2026년 12월 25일까지 채널의 논문 공지 39,147건을 수집했습니다. 전체 공지에는 반복 공지와 이전 버전도 포함됩니다. 이후 매일 한국 시간 15시 17분에 공식 RSS를 확인합니다. 날짜는 수신일 또는 피드 발행일입니다.','All 39,147 paper notices received Dec 30, 2024 – Dec 25, 2026, including repeats and revisions. Daily official RSS check at 15:17 KST thereafter. Dates reflect receipt or feed publication.')+'</p><p>'+L('검색은 제목, 전체 초록, arXiv ID, 세부 분야, 주제 태그와 상위 5개 소속기관명을 대상으로 합니다. 띄어 쓴 검색어가 모두 포함된 논문을 찾으며 PDF 본문은 검색하지 않습니다. TL;DR은 해당 버전의 초록에서 자동으로 고른 핵심 문장입니다. 분야와 주제는 제목과 초록의 키워드로 추정합니다. 별표는 현재 브라우저에만 저장됩니다.','Search matches all words across the title, full abstract, arXiv ID, subfield, topic tags and top five institutions. It excludes PDF body text. TL;DR selects one key sentence from each version’s abstract. Areas and topics are keyword estimates from titles and abstracts. Stars stay in this browser.')+'</p><a href="https://rss.arxiv.org/rss/cs.RO">arXiv cs.RO RSS ↗</a><p>Thank you to arXiv for use of its open access interoperability. This site is independent of arXiv.</p>'
 $('detail').showModal()
 showPanel('source')
}
let archiveReady=false
function install(rows){
 records=rows
 unique=rows.filter(p=>p.current)
}
function start(snapshot){
 data=snapshot
 months=data.months
 install(data.first)
 setupNavigation()
 $('searchInput').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>render(0,'q'),120)}
 $('pageSize').onchange=e=>{
  const offset=page*pageSize
  pageSize=Number(e.target.value)
  localStorage.roPageSize=pageSize
  render(Math.floor(offset/pageSize))
 }
 $('sort').onchange=()=>render()
 for(const l of ['ko','en'])$(l).onclick=()=>{
  lang=localStorage.lang=l;render(page)
 }
 document.onkeydown=e=>{
  if($('typeHelp').open||$('detail').open||e.target.matches('input,select')||e.ctrlKey||e.metaKey)return
  if(e.key==='/'){e.preventDefault();$('searchInput').focus()}
  if(['1','2','3','4'].includes(e.key)){view=+e.key-1;render()}
 }
 restoreLink()
}
let archiveLoading=false
async function loadArchive(){
 if(archiveReady||archiveLoading)return
 archiveLoading=true
 try{
  const chunks=await Promise.all(data.files.map(payload))
  const rows=chunks.flat()
  if(rows.length!==data.notices.total)throw Error('Incomplete archive')
  rows.forEach((p,i)=>{p.idx=i})
  install(rows)
  archiveReady=true
  $('retry').hidden=true
  restoreLink(false)
  performance.mark('archive-ready')
 }catch(error){
  console.error(error)
  $('retry').hidden=false
  $('retry').textContent=L('전체 이력 불러오기 실패 · 다시 시도','Archive unavailable · Retry')
  $('retry').onclick=()=>{ $('retry').hidden=true;loadArchive() }
 }finally{archiveLoading=false}
}
start(JSON.parse($('snapshot').textContent))
