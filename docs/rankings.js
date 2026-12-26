const reports=['volume','institutions','countries','fields']
let report=Math.max(0,reports.indexOf(new URL(location.href).searchParams.get('report')))
let institutionSize=1000
let rankFilters=[],ranking=[],rankPage=0,rankQuery='',rankFull=false
const regionName=c=>countries[L('ko','en')].of(c)
const pct=(n,d)=>!d?'—':n&&n/d<0.0005?'&lt;0.1%':(100*n/d).toFixed(1)+'%'
const aliases=new Map([
 ['KAIST','Korea Advanced Institute of Science and Technology'],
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
function localInstitutions(idx){
 addEntity(ranking[idx])
 setReport(1)
}
function geo(p){
 if(!p.org)return []
 return p.regions??=[...new Set(p.org.countries.flatMap(c=>c.split(' ').filter(Boolean)))]
}
function hasEntity(p,e){
 if(!e)return true
 if(!p.org)return false
 return e.country?geo(p).includes(e.key):p.org.top.some((_,i)=>orgKey(p,i)===e.key)
}
function setReport(i){
 if(report===0)volumeFull=statsArchive
 else rankFull=statsArchive
 report=i
 statsArchive=i?rankFull:volumeFull
 rankQuery=''
 url.searchParams.set('view','stats')
 url.searchParams.set('report',reports[i])
 history.replaceState(null,'',url)
 render()
}
function reportTabs(){
 $('reportTabs').hidden=view!==2
 $('reportTabs').innerHTML=[L('수집 동향','Trends'),L('기관별','Institutions'),L('국가별','Countries'),L('분야별','Research areas')].map((t,i)=>btn(t,'setReport('+i+')',i===report,'report-tab')).join('')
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
 const orgs=new Map(),places=new Map()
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
 ranking=inst.concat(nation)
 ranking.forEach((e,i)=>e.idx=i)
 return {inst,nation,known,partial,international}
}
function showRanks(rows,full){
 const {inst,nation,known,partial,international}=rankRows(rows)
 const unit=full?L('건',' notices'):L('편',' papers')
 const labels=[L('소속 확인','With affiliations'),L('기관','Institutions'),L('국가·지역','Countries / regions'),L('국제 공동연구','International')]
 const vals=[number(known)+unit,number(inst.length),number(nation.length),pct(international,known)]
 const facts=[L('미확인 ','Missing ')+number(rows.length-known)+L(' · 일부 확인 ',' · Partial ')+number(partial),L('기관명과 소재지 기준','By name and location'),L('소속기관 소재지 기준','Institution locations'),number(international)+unit+L(' · 2개국 이상',' · 2+ countries')]
 const info=labels.map((label,i)=>'<div><span>'+label+'</span><strong>'+vals[i]+'</strong><small>'+facts[i]+'</small></div>').join('')
 const choices='<select class="select-input compact" id="rankField" aria-label="'+L('연구 분야','Research area')+'"><option value="-1">'+L('전체 분야','All areas')+'</option>'+groups.map((g,i)=>'<option value="'+i+'" '+(i===group?'selected':'')+'>'+name(i)+'</option>').join('')+'</select>'
 const subChoices=group<0?'':'<select class="select-input compact" id="rankSub" aria-label="'+L('세부 분야','Subfield')+'"><option value="-1">'+L('전체 세부 분야','All subfields')+'</option>'+data.fields[group].map((_,j)=>'<option value="'+j+'" '+(j===sub?'selected':'')+'>'+childName(group,j)+'</option>').join('')+'</select>'
 const explanation=L('논문당 표시된 상위 5개 기관 기준입니다. 같은 기관·국가는 한 번씩 집계하고, 비율은 소속이 확인된 결과를 기준으로 계산합니다. 공동연구로 비율 합계가 100%를 넘을 수 있습니다.','Up to five displayed affiliations per paper. Each institution or country counts once per record. Shares use records with affiliations and may total over 100% due to collaboration.')
 const head=report===3?L('분야별 주요 기관과 국가','Leading institutions and countries by area'):report===1?L('기관별 순위','Institution rankings'):L('국가별 순위','Country rankings')
 $('list').innerHTML='<section id="rankings"><div class="year-head"><h3>'+head+'</h3><div class="chip-row">'+choices+subChoices+'</div></div><div class="rank-facts">'+info+'</div><p class="rank-note">'+explanation+'</p><div id="rankBody"></div></section>'
 $('rankField').onchange=e=>{group=Number(e.target.value);sub=-1;tag='';rankQuery='';render()}
 if(group>=0)$('rankSub').onchange=e=>{sub=Number(e.target.value);tag='';rankQuery='';render()}
 if(!known){$('rankBody').textContent=L('현재 조건에서 소속을 확인한 논문이 없습니다.','No affiliation data for these results.');return}
 if(report===3){
  function leaders(list,i){
   return list.filter(e=>e.by[i]).sort((a,b)=>b.by[i]-a.by[i]||a.label.localeCompare(b.label)).slice(0,5).map(e=>btn('<span>'+flagLabel(e)+'</span><b>'+number(e.by[i])+'</b>','selectEntity('+e.idx+','+i+')',false,'leader')).join('')
  }
  $('rankBody').innerHTML='<div class="area-grid">'+axis().map((g,i)=>{
   const count=rows.filter(p=>axisId(p)===i&&p.org).length
   if(!count)return ''
   return '<article><h4><i style="background:'+g[2]+'"></i>'+axisName(i)+' · '+number(count)+unit+'</h4><div>'+[L('상위 기관','Institutions'),L('상위 국가·지역','Countries / regions')].map((t,j)=>'<section><h5>'+t+'</h5>'+leaders(j?nation:inst,i)+'</section>').join('')+'</div></article>'
  }).join('')+'</div>'
  return
 }
 const list=report===1?inst:nation
 const placeholder=report===1?L('기관명 검색','Find institution'):L('국가명 또는 코드 검색','Find country or code')
 $('rankBody').innerHTML='<div class="rank-tools"><input type="search" class="select-input" id="rankFind" aria-label="'+placeholder+'" placeholder="'+placeholder+'"><span>'+L('이름을 누르면 목록, 추이를 누르면 연도별 통계가 열립니다.','Select a name for the feed or Trend for annual totals.')+'</span></div><div class="rank-key">'+axis().map((g,i)=>'<span><i style="background:'+g[2]+'"></i>'+axisName(i)+'</span>').join('')+'</div><div id="rankTable"></div>'
 $('rankFind').value=rankQuery
 if(report===1){
  const size=document.createElement('select')
  size.id='institutionSize'
  size.className='select-input compact'
  size.setAttribute('aria-label',L('페이지당 기관 수','Institutions per page'))
  for(const n of [20,50,100,500,1000]){
   size.add(new Option(number(n)+L('개씩 보기',' per page'),n))
  }
  size.value=institutionSize
  size.onchange=()=>{institutionSize=Number(size.value);rankPage=0;draw()}
  $('rankFind').after(size)
 }
 function draw(){
  const q=rankQuery.toLowerCase().trim()
  const filtered=list.filter(e=>!q||[e.label,...e.codes,...e.codes.map(c=>countries.en.of(c)),...e.codes.map(c=>countries.ko.of(c))].join(' ').toLowerCase().includes(q))
  const size=report===1?institutionSize:20
  const pages=Math.ceil(filtered.length/size)
  const slice=filtered.slice(rankPage*size,(rankPage+1)*size)
  const head=[L('순위','Rank'),report===1?L('기관','Institution'):L('국가·지역','Country / region'),full?L('공지','Notices'):L('논문','Papers'),L('참여 비율','Share'),L('분야 구성','Research mix'),L('국제 공동','Intl.'),L('상세','Explore')]
  const body=slice.map(e=>{
   const mix=e.by.map((v,i)=>{
    if(!v)return ''
    const hint=esc(axisName(i))+' · '+number(v)+unit+' ('+pct(v,e.total)+')'
    return '<button title="'+hint+'" aria-label="'+hint+'" onclick="selectEntity('+e.idx+','+i+')" style="background:'+axis()[i][2]+';width:'+v*100/e.total+'%"></button>'
   }).join('')
   const local=e.country?btn(L('기관','Institutions'),'localInstitutions('+e.idx+')',false,'chip local-org'):''
   return '<tr><td>'+(list.indexOf(e)+1)+'</td><td>'+btn(flagLabel(e),'selectEntity('+e.idx+')',false,'entity')+'</td><td><b>'+number(e.total)+'</b></td><td>'+pct(e.total,known)+'</td><td><div class="stack">'+mix+'</div></td><td title="'+number(e.cross)+unit+'">'+pct(e.cross,e.total)+'</td><td>'+btn(L('추이','Trend'),'selectEntity('+e.idx+',-1,true)')+local+'</td></tr>'
  }).join('')
  $('rankTable').innerHTML=!slice.length?'<div class="empty-cell">'+L('검색 결과가 없습니다.','No matches.')+'</div>':'<div class="rank-scroll"><table><thead><tr>'+head.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div><div class="rank-pager"><button class="chip" id="prevRank" '+(!rankPage?'disabled':'')+'>←</button>'+number(rankPage+1)+' / '+number(pages)+'<button class="chip" id="nextRank" '+(rankPage+1>=pages?'disabled':'')+'>→</button></div>'
  if(slice.length){
   $('prevRank').onclick=()=>{rankPage--;draw();$('rankFind').scrollIntoView({block:'center'})}
   $('nextRank').onclick=()=>{rankPage++;draw();$('rankFind').scrollIntoView({block:'center'})}
  }
 }
 rankPage=0
 $('rankFind').oninput=e=>{rankQuery=e.target.value;rankPage=0;draw()}
 draw()
}
