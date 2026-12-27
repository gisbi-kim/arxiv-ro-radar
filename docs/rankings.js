const reports=['volume','institutions','countries','fields','authors']
let report=0
let institutionSize=1000,combineNames=false
const bylineKey=name=>'byline:'+name.normalize('NFC').toLowerCase().replace(/[\s.\-]+/g,'')
let rankFilters=[],ranking=[],rankPage=0,rankQuery='',rankFull=false
const regionName=c=>countries[L('ko','en')].of(c)
const pct=(n,d)=>!d?'—':n&&n/d<0.0005?'&lt;0.1%':(100*n/d).toFixed(1)+'%'
const aliases=new Map([
 ['DGIST','Daegu Gyeongbuk Institute of Science and Technology'],['KAIST','Korea Advanced Institute of Science and Technology'],
 ['SJTU','Shanghai Jiao Tong University'],['SCUT','South China University of Technology'],
 ['HUST','Huazhong University of Science and Technology'],['NJU','Nanjing University'],
 ['NVIDIA','Nvidia (United States)'],['Google','Google (United States)']
])
const shortNames=new Map([...aliases].map(([short,long])=>[long,short]))
const canonical=org=>aliases.get(org)||org
const orgKey=(p,i)=>JSON.stringify([canonical(p.org.top[i][0]),p.org.countries[i]||''])
function addEntity(e){
 if(!rankFilters.some(f=>f.country===e.country&&f.key===e.key))rankFilters.push(e)
 rankQuery=''
}
const selectedOrg=()=>rankFilters.find(e=>!e.country&&!e.author)
function openAuthors(org,area=-1){
 rankFilters=rankFilters.filter(e=>e.country&&org.codes.includes(e.key))
 addEntity(org)
 if(area>=0)pickAxis(area)
 if($('detail').open){
  activePaper=''
  $('detail').close()
 }
 view=2
 setReport(4)
 scrollTo(0,0)
}
function paperAuthors(idx,i){
 const p=archiveReady?records[idx]:records.find(row=>row.idx===idx)
 const [name,cc]=JSON.parse(orgKey(p,i))
 openAuthors({key:orgKey(p,i),label:name,country:false,codes:cc.split(' ')})
}
function institutionAuthors(idx,area=-1){openAuthors(ranking[idx],area)}
function authorListBack(){
 rankFilters=rankFilters.filter(e=>e.country)
 setReport(1)
 scrollTo(0,0)
}
function localInstitutions(idx,area=-1){
 rankFilters=rankFilters.filter(e=>!e.country)
 addEntity(ranking[idx])
 if(area>=0)pickAxis(area)
 setReport(1)
 scrollTo(0,0)
}
function countryList(){
 rankFilters=rankFilters.filter(e=>!e.country)
 setReport(2)
 scrollTo(0,0)
}
function geo(p){
 if(!p.org)return []
 return p.regions??=[...new Set(p.org.countries.flatMap(c=>c.split(' ').filter(Boolean)))]
}
function hasEntity(p,e){
 if(!e)return true
 if(e.author)return !!p.org?.people?.some((list,i)=>orgKey(p,i)===e.org&&list.some(([name,id])=>id===e.key||bylineKey(name)===e.key))
 if(!p.org)return false
 return e.country?geo(p).includes(e.key):p.org.top.some((_,i)=>orgKey(p,i)===e.key)
}
function setReport(i){
 if(report===0)volumeFull=statsArchive
 else rankFull=statsArchive
 report=i
 statsArchive=i?rankFull:volumeFull
 rankQuery=''
 render()
}
const reportIcons=[
 '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12.5V3.5M2 12.5H14M4.5 9.5L7.5 6.5L10 8.5L13.5 4.5"/></svg>',
 '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 13.5H13.5M4 13.5V6.5M8 13.5V6.5M12 13.5V6.5M2 6.5L8 2.5L14 6.5Z"/></svg>',
 '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M2.8 8H13.2M8 2.5C9.7 4.2 9.7 11.8 8 13.5C6.3 11.8 6.3 4.2 8 2.5Z"/></svg>',
 '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="9" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="2.5" y="9" width="4.5" height="4.5" rx="1"/><rect x="9" y="9" width="4.5" height="4.5" rx="1"/></svg>'
]
function reportTabs(){
 if(report===4&&!selectedOrg())report=1
 $('reportTabs').hidden=view!==2
 $('reportTabs').innerHTML=[L('수집 동향','Trends'),L('기관별','Institutions'),L('국가별','Countries'),L('분야별','Research areas')].map((t,i)=>btn(reportIcons[i]+'<span>'+t+'</span>','setReport('+i+')',i===report||(report===4&&i===1),'report-tab')).join('')
}
function flagLabel(e){
 return e.codes.map(c=>'<img class="org-flag" width="16" height="12" src="./flags/'+c.toLowerCase()+'.svg" alt="" title="'+esc(regionName(c))+'">').join('')+esc(e.label)
}
function selectEntity(idx,area=-1,trend=false){
 addEntity(ranking[idx])
 pickAxis(area)
 rankQuery=''
 if(trend){
  volumeFull=statsArchive
  setReport(0)
 }else{
  archive=statsArchive
  view=0
  render()
 }
 scrollTo(0,0)
}
function rankRows(rows){
 const orgs=new Map(),places=new Map(),people=new Map()
 const target=report===4?selectedOrg():null
 let linked=0
 const domestic=rankFilters.find(e=>e.country)
 let known=0,international=0,partial=0
 function add(map,key,label,codes,p,cross){
  if(!map.has(key))map.set(key,{key,label,codes,country:map===places,total:0,cross:0,by:axis().map(()=>0)})
  const r=map.get(key)
  r.total++
  r.cross+=Number(cross)
  r.by[axisId(p)]++
 }
 for(const p of rows){
  if(!p.org)continue
  known++
  if(p.org.covered<p.org.total)partial++
  const codes=geo(p)
  const cross=codes.length>1 && new Set(p.org.countries.filter(Boolean)).size>1
  if(cross)international++
  for(const code of codes)add(places,code,code,[code],p,cross)
  const seen=new Set()
  if(target){
   const names=new Map()
   p.org.people?.forEach((list,i)=>{
    if(orgKey(p,i)===target.key)for(const [name,id] of list)names.set(combineNames?bylineKey(name):id,name)
   })
   if(names.size)linked++
   for(const [id,name] of names)add(people,id,name,[],p,cross)
  }
  p.org.top.forEach(([org],i)=>{
   const cc=p.org.countries[i].split(' ').filter(Boolean)
   if(domestic&&!cc.includes(domestic.key))return
   const key=orgKey(p,i)
   if(seen.has(key))return
   seen.add(key)
   add(orgs,key,canonical(org),cc,p,cross)
  })
 }
 for(const e of orgs.values()){
  if(shortNames.has(e.label)&&!e.label.includes('('))e.label+=' ('+shortNames.get(e.label)+')'
 }
 for(const e of places.values())e.label=regionName(e.key)
 const order=(a,b)=>b.total-a.total||a.label.localeCompare(b.label)
 const inst=[...orgs.values()].sort(order),nation=[...places.values()].sort(order)
 const authors=[...people.values()].sort(order)
 let previousTotal=-1
 let place=0
 authors.forEach((e,i)=>{
  if(e.total!==previousTotal){place=i+1;previousTotal=e.total}
  e.place=place
 })
 const duplicates=new Map()
 for(const e of authors)duplicates.set(e.label,(duplicates.get(e.label)||0)+1)
 for(const e of authors){
  e.author=true
  e.org=target.key
  if(duplicates.get(e.label)>1)e.label+=' · '+e.key
 }
 ranking=inst.concat(nation,authors)
 ranking.forEach((e,i)=>e.idx=i)
 return {inst,nation,known,partial,international,authors,linked}
}
function showRanks(rows,full){
 const {inst,nation,known,partial,international,authors,linked}=rankRows(rows)
 const unit=full?L('건',' notices'):L('편',' papers')
 const covPct=rows.length?100*known/rows.length:0
 const intlPct=known?100*international/known:0
 const labels=[L('소속 확인','With affiliations'),L('기관','Institutions'),L('국가·지역','Countries / regions'),L('국제 공동연구','International')]
 const vals=[number(known)+unit,number(inst.length),number(nation.length),pct(international,known)]
 const facts=[L('미확인 ','Missing ')+number(rows.length-known)+L(' · 일부 확인 ',' · Partial ')+number(partial),L('기관명과 소재지 기준','By name and location'),L('소속기관 소재지 기준','Institution locations'),number(international)+unit+L(' · 2개국 이상',' · 2+ countries')]
 const badges=[pct(known,rows.length),'','','']
 const bars=[covPct,null,null,intlPct]
 if(report===4){
  labels[1]=L('소속 저자','Authors')
  vals[1]=number(authors.length)
  facts[1]=L('저자·기관 연결 확인 ','Bylines matched on ')+number(linked)+unit
  labels[2]=L('참여 국가·지역','Countries involved')
 }
 const info=labels.map((label,i)=>'<div class="rank-metric"><div class="rank-metric-top"><span class="rank-metric-label">'+label+'</span>'+(badges[i]?'<span class="rank-metric-pct">'+badges[i]+'</span>':'')+'</div><strong>'+vals[i]+'</strong>'+(bars[i]!==null?'<div class="metric-bar'+(i===3?' is-emerald':'')+'"><i style="width:'+Math.min(100,bars[i]).toFixed(1)+'%"></i></div>':'')+'<small>'+facts[i]+'</small></div>').join('')
 const choices='<select class="select-input compact" id="rankField" aria-label="'+L('연구 분야','Research area')+'"><option value="-1">'+L('전체 분야','All areas')+'</option>'+groups.map((g,i)=>'<option value="'+i+'" '+(i===group?'selected':'')+'>'+name(i)+'</option>').join('')+'</select>'
 const subChoices=group<0?'':'<select class="select-input compact" id="rankSub" aria-label="'+L('세부 분야','Subfield')+'"><option value="-1">'+L('전체 세부 분야','All subfields')+'</option>'+data.fields[group].map((_,j)=>'<option value="'+j+'" '+(j===sub?'selected':'')+'>'+childName(group,j)+'</option>').join('')+'</select>'
 const explanation=report===4&&combineNames?L('이 기관 안에서 대소문자, 공백, 마침표, 하이픈 차이를 무시하고 같은 이름을 합산합니다. 동명이인이 포함될 수 있습니다.','Groups names within this institution ignoring case, spaces, periods and hyphens. Different people may share a name.'):report===4?L('이 기관 소속으로 확인된 저자만 집계합니다. 논문별 최신에서는 arXiv ID당 한 편, 전체 공지에서는 공지당 한 건입니다. OpenAlex 저자 ID가 없으면 같은 기관의 이름 표기로 연결하므로 동명이인이나 표기 차이로 오차가 생길 수 있습니다.','Only authors affiliated with this institution are counted. Latest counts each arXiv ID once. All notices counts each announcement. When OpenAlex IDs are missing, name matching within the institution may merge namesakes or split name variants.'):L('논문당 표시된 상위 5개 기관 기준입니다. 홍콩·마카오는 중국에 포함합니다. 같은 기관·국가는 한 번씩 집계하고, 비율은 소속이 확인된 결과를 기준으로 계산합니다. 공동연구로 비율 합계가 100%를 넘을 수 있습니다.','Up to five displayed affiliations per paper. China includes Hong Kong and Macao. Each institution or country counts once per record. Shares use records with affiliations and may total over 100% due to collaboration.')
 const domestic=report===1&&rankFilters.find(e=>e.country)
 const heading=domestic?L(regionName(domestic.key)+' 기관별 순위','Institution rankings · '+regionName(domestic.key)):L('기관별 순위','Institution rankings')
 const back=report===4?btn(L('← 기관별 순위','← Institutions'),'authorListBack()',false,'chip authors-back'):domestic?btn(L('← 국가별 순위','← Countries'),'countryList()',false,'chip countries-back'):''
 const head=report===4?esc(selectedOrg().label)+L(' · 저자별 순위',' · Author rankings'):report===3?L('분야별 주요 기관과 국가','Leading institutions and countries by area'):report===1?heading:L('국가별 순위','Country rankings')
 $('list').innerHTML='<section id="rankings" class="stats-shell">'+(back?'<div>'+back+'</div>':'')+'<div class="rank-top-bar"><h3>'+head+'</h3><div class="chip-row">'+choices+subChoices+'</div></div><div class="rank-facts">'+info+'</div><p class="rank-note">'+explanation+'</p><div id="rankBody"></div></section>'
 $('rankField').onchange=e=>{group=Number(e.target.value);sub=-1;tag='';rankQuery='';render()}
 if(group>=0)$('rankSub').onchange=e=>{sub=Number(e.target.value);tag='';rankQuery='';render()}
 if(!known){$('rankBody').innerHTML='<div class="stats-card empty-cell">'+L('현재 조건에서 소속을 확인한 논문이 없습니다.','No affiliation data for these results.')+'</div>';return}
 if(report===3){
  function leaders(list,i){
   const top=list.filter(e=>e.by[i]).sort((a,b)=>b.by[i]-a.by[i]||a.label.localeCompare(b.label)).slice(0,5)
   const topMax=Math.max(1,...top.map(e=>e.by[i]))
   return top.map((e,k)=>'<button class="leader" style="--fill:'+(100*e.by[i]/topMax).toFixed(1)+'%" onclick="'+(e.country?'localInstitutions(':e.author?'selectEntity(':'institutionAuthors(')+e.idx+','+i+')"><span class="leader-left"><span class="leader-rank">'+(k+1)+'</span><span class="leader-label">'+flagLabel(e)+'</span></span><b>'+number(e.by[i])+'</b></button>').join('')
  }
  $('rankBody').innerHTML='<div class="area-grid">'+axis().map((g,i)=>{
   const count=rows.filter(p=>axisId(p)===i&&p.org).length
   if(!count)return ''
   return '<article class="stats-card area-card" style="--area-color:'+g[2]+'"><div class="area-card-head"><h4><i style="background:'+g[2]+'"></i>'+esc(axisName(i))+'</h4><span class="stats-badge">'+number(count)+unit+'</span></div><div class="area-card-cols">'+[L('상위 기관','Institutions'),L('상위 국가·지역','Countries / regions')].map((t,j)=>'<section><h5>'+t+'</h5>'+leaders(j?nation:inst,i)+'</section>').join('')+'</div></article>'
  }).join('')+'</div>'
  return
 }
 const list=report===4?authors:report===1?inst:nation
 const placeholder=report===4?L('저자명 검색','Find author'):report===1?L('기관명 검색','Find institution'):L('국가명 또는 코드 검색','Find country or code')
 $('rankBody').innerHTML='<div class="stats-card rank-card"><div class="rank-tools"><div class="rank-search-wrap"><span class="search-icon">⌕</span><input type="search" class="select-input" id="rankFind" aria-label="'+placeholder+'" placeholder="'+placeholder+'"></div><span class="rank-tools-hint">'+(report===2?L('국가명을 누르면 해당 국가의 기관별 순위가 열립니다.','Select a country to rank its institutions.'):report===4?L('저자명을 누르면 이 기관 소속으로 쓴 논문이 열립니다.','Select an author to see papers at this institution.'):L('기관명을 누르면 소속 저자별 순위가 열립니다.','Select an institution to rank its authors.'))+'</span></div><div class="rank-key">'+axis().map((g,i)=>'<span><i style="background:'+g[2]+'"></i>'+esc(axisName(i))+'</span>').join('')+'</div><div id="rankTable"></div></div>'
 $('rankFind').value=rankQuery
 if(report===4){
  const toggle=document.createElement('label')
  toggle.className='author-mode'
  const checkbox=document.createElement('input')
  checkbox.type='checkbox'
  checkbox.id='combineNames'
  checkbox.checked=combineNames
  checkbox.onchange=()=>{combineNames=checkbox.checked;render()}
  toggle.append(checkbox,L('같은 이름 합산','Group by name'))
  $('rankFind').parentElement.after(toggle)
 }
 if(report===1||report===4){
  const size=document.createElement('select')
  size.id='institutionSize'
  size.className='select-input compact'
  size.setAttribute('aria-label',report===4?L('페이지당 저자 수','Authors per page'):L('페이지당 기관 수','Institutions per page'))
  for(const n of rankSizes){
   size.add(new Option(number(n)+L('개씩 보기',' per page'),n))
  }
  size.value=institutionSize
  size.onchange=()=>{institutionSize=Number(size.value);rankPage=0;draw();syncLink()}
  $('rankFind').parentElement.after(size)
 }
 function draw(){
  const q=rankQuery.toLowerCase().trim()
  const filtered=list.filter(e=>!q||[e.label,...e.codes,...e.codes.map(c=>countries.en.of(c)),...e.codes.map(c=>countries.ko.of(c))].join(' ').toLowerCase().includes(q))
  const size=report===2?20:institutionSize
  const pages=Math.ceil(filtered.length/size)
  rankPage=Math.min(rankPage,Math.max(0,pages-1))
  const slice=filtered.slice(rankPage*size,(rankPage+1)*size)
  const topTotal=Math.max(1,filtered[0]?.total||1)
  const head=[L('순위','Rank'),report===4?L('저자','Author'):report===1?L('기관','Institution'):L('국가·지역','Country / region'),full?L('공지','Notices'):L('논문','Papers'),L('참여 비율','Share'),L('분야 구성','Research mix'),L('국제 공동','Intl.'),L('상세','Explore')]
  const body=slice.map(e=>{
   const rank=e.place||list.indexOf(e)+1
   const rankBadge=rank<=3?'<span class="rank-medal is-'+rank+'">'+rank+'</span>':'<span class="rank-num">'+rank+'</span>'
   const mix=e.by.map((v,i)=>{
    if(!v)return ''
    const hint=esc(axisName(i))+' · '+number(v)+unit+' ('+pct(v,e.total)+')'
    return '<button title="'+hint+'" aria-label="'+hint+'" onclick="selectEntity('+e.idx+','+i+')" style="background:'+axis()[i][2]+';width:'+v*100/e.total+'%"></button>'
   }).join('')
   const shareW=Math.min(100,100*e.total/topTotal).toFixed(1)
   const papers=!e.author?btn(L('논문','Papers'),'selectEntity('+e.idx+')',false,'rank-act is-primary'):''
   const entityHtml='<span class="entity-name">'+flagLabel(e)+'</span>'+(e.author?'':'<span class="entity-chev" aria-hidden="true">›</span>')
   return '<tr><td>'+rankBadge+'</td><td>'+btn(entityHtml,(e.country?'localInstitutions(':e.author?'selectEntity(':'institutionAuthors(')+e.idx+')',false,'entity')+'</td><td><b>'+number(e.total)+'</b></td><td><div class="share-cell"><span>'+pct(e.total,known)+'</span><i class="share-mini"><b style="width:'+shareW+'%"></b></i></div></td><td><div class="stack">'+mix+'</div></td><td title="'+number(e.cross)+unit+'">'+pct(e.cross,e.total)+'</td><td><div class="rank-actions">'+btn(L('추이','Trend'),'selectEntity('+e.idx+',-1,true)',false,'rank-act')+papers+'</div></td></tr>'
  }).join('')
  $('rankTable').innerHTML=!slice.length?'<div class="empty-cell">'+L('검색 결과가 없습니다.','No matches.')+'</div>':'<div class="rank-scroll"><table><thead><tr>'+head.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div><div class="rank-pager"><button class="chip" id="prevRank" '+(!rankPage?'disabled':'')+'>←</button><span>'+number(rankPage+1)+' / '+number(pages)+'</span><button class="chip" id="nextRank" '+(rankPage+1>=pages?'disabled':'')+'>→</button></div>'
  if(slice.length){
   $('prevRank').onclick=()=>{rankPage--;draw();syncLink();$('rankFind').scrollIntoView({block:'center'})}
   $('nextRank').onclick=()=>{rankPage++;draw();syncLink();$('rankFind').scrollIntoView({block:'center'})}
  }
 }
 rankPage=restoring?pendingRankPage:0
 $('rankFind').oninput=e=>{rankQuery=e.target.value;rankPage=0;draw();syncLink('find')}
 draw()
}
