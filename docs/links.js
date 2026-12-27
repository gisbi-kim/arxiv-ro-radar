// Stable link values use arXiv IDs and institution names, never row offsets.
let restoring=false, editKey='', searchTimer, activePaper='', pendingRankPage=0
let panel=''
const positions=new Map()
let entry=history.state?.radar||crypto.randomUUID()
function rememberPosition(){
 positions.set(entry,{y:scrollY,rail:$('rail').scrollTop,detail:$('detail').scrollTop,
  mobile:$('rail').classList.contains('open')})
 if(positions.size>300)positions.delete(positions.keys().next().value)
}
function setupNavigation(){
 history.scrollRestoration='manual'
 history.replaceState({...history.state,radar:entry},'',location.href)
 // Capture before the handler redraws a shorter list or moves to the top.
 for(const event of ['click','input','change','keydown']){
  document.addEventListener(event,rememberPosition,true)
 }
 document.addEventListener('focusout',()=>{editKey=''})
 window.addEventListener('popstate',()=>{
  rememberPosition()
  entry=history.state?.radar||crypto.randomUUID()
  restoreLink()
  const pos=positions.get(entry)
  $('rail').classList.toggle('open',!!pos?.mobile)
  $('rail').scrollTop=pos?.rail||0
  $('detail').scrollTop=pos?.detail||0
  scrollTo(0,pos?.y||0)
 })
 for(const dialog of [$('detail'),$('typeHelp')]){
  dialog.onclose=()=>{
   if(document.querySelector('dialog[open]')||(!activePaper&&!panel))return
   // Close the entire version stack, but never leave a directly opened link.
   const depth=history.state?.overlayDepth||0
   if(depth){history.go(-depth);return}
   activePaper=panel=''
   syncLink('',true)
  }
 }
}
function showPanel(name){
 panel=name
 syncLink()
}
const views=['feed','saved','stats','map']
const rankSizes=[20,50,100,500,1000]
function linkState(){
 const u=new URL(location.href)
 u.search=''
 const q=u.searchParams
 function set(key,value){if(value)q.set(key,value)}
 set('lang',lang)
 set('view',view&&views[view])
 set('q',$('searchInput').value)
 set('area',group+1)
 set('sub',sub+1)
 set('tag',tag)
 set('type',kind)
 set('days',days)
 set('month',month)
 set('date',date)
 set('tree',treeMode!=='auto'&&treeMode)
 set('sort',$('sort').selectedIndex===1&&'oldest')
 set('size',pageSize)
 set('page',view!==2&&page&&page+1)
 if(view===2){
  set('report',reports[report])
  set('rankSize',institutionSize!==1000&&institutionSize)
  set('scope',statsArchive?'all':'latest')
  set('chart',!report&&shareMode&&'share')
  if(report===1||report===2||report===4){
   set('find',rankQuery)
   set('rankPage',rankPage&&rankPage+1)
  }
 }else set('scope',view===0&&archive&&'all')
 for(const e of rankFilters){
  if(e.author)q.append('author',JSON.stringify([e.org,e.key,e.label]))
  else q.append(e.country?'country':'org',e.key)
 }
 set('names',combineNames&&'group')
 set('paper',activePaper)
 set('help',panel)
 return u.href
}
function syncLink(edit='',replace=false){
 if(restoring)return
 const next=linkState()
 if(next===location.href)return
 const method=replace||(edit&&edit===editKey)?'replaceState':'pushState'
 const pushing=method==='pushState'
 if(pushing)entry=crypto.randomUUID()
 const overlayDepth=(activePaper||panel)?(history.state?.overlayDepth||0)+Number(pushing):0
 history[method]({radar:entry,overlayDepth},'',next)
 editKey=edit
}
function readLink(){
 const q=new URLSearchParams(location.search)
 const get=k=>q.get(k)||''
 const num=(k,options,fallback)=>options.includes(+get(k))?+get(k):fallback
 const offset=k=>Math.max(0,Math.min(parseInt(get(k),10)||1,1000000)-1)
 lang=['ko','en'].includes(get('lang'))?get('lang'):localStorage.lang==='en'?'en':'ko'
 view=Math.max(0,views.indexOf(get('view')))
 report=Math.max(0,reports.indexOf(get('report')))
 archive=view===0&&get('scope')==='all'
 volumeFull=true
 rankFull=false
 statsArchive=report===0
 if(view===2&&['all','latest'].includes(get('scope')))statsArchive=get('scope')==='all'
 shareMode=get('chart')==='share'
 treeMode=['all','none'].includes(get('tree'))?get('tree'):'auto'
 $('searchInput').value=get('q')
 if(!$('sort').options.length)$('sort').append(new Option(),new Option())
 $('sort').selectedIndex=Number(get('sort')==='oldest')
 pageSize=num('size',sizes,sizes.includes(+localStorage.roPageSize)?+localStorage.roPageSize:1000)
 page=offset('page')
 group=groups[+get('area')-1]?+get('area')-1:-1
 sub=data.fields[group]?.[+get('sub')-1]?+get('sub')-1:-1
 tag=groups.some(g=>Object.hasOwn(g[3],get('tag')))?get('tag'):''
 kind=announcementTypes.some(([k])=>k===get('type'))?get('type'):''
 month=months.some(m=>m===get('month')||m.slice(0,4)===get('month'))?get('month'):''
 days=num('days',[7,14,30,90],0)
 date=/^\d{4}-\d\d-\d\d$/.test(get('date'))?get('date'):''
 combineNames=get('names')==='group'
 rankQuery=get('find')
 pendingRankPage=offset('rankPage')
 rankPage=pendingRankPage
 institutionSize=num('rankSize',rankSizes,1000)
 rankFilters=[]
 for(const [k,key] of q){
  if(k==='country'&&/^[A-Z]{2}$/.test(key)){
   const code=reportingCodes(key)
   if(!rankFilters.some(e=>e.country&&e.key===code))rankFilters.push({country:true,key:code})
  }
  if(k==='author'){
   try{
    const values=JSON.parse(key)
    if(!Array.isArray(values)||values.length!==3||!values.every(v=>typeof v==='string'))continue
    const [org,id,label]=values
    rankFilters.push({author:true,country:false,org,key:id,label})
   }catch{/* Ignore malformed author links. */}
  }
  if(k==='org'){
   try{
    const pair=JSON.parse(key)
    if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||typeof pair[1]!=='string')continue
    const [name,cc]=pair
    const label=shortNames.has(name)&&!name.includes('(')?name+' ('+shortNames.get(name)+')':name
    rankFilters.push({country:false,key:JSON.stringify([name,reportingCodes(cc)]),label})
   }catch{/* Ignore malformed institution links. */}
  }
 }
 activePaper=get('paper')
 panel=!activePaper&&['source','scope','types'].includes(get('help'))?get('help'):''
}
function paperKey(p){return p.id+'v'+p.v+'_'+p.d+'_'+p.k}
function restoreLink(read=true){
 clearTimeout(searchTimer)
 editKey=''
 restoring=true
 try{
  if(read){
   for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close()
   readLink()
  }
  render(page)
  if(read&&panel==='source')$('about').onclick()
  if(read&&panel==='scope')$('scopeHelp').onclick()
  if(read&&panel==='types')showTypes()
  if(activePaper&&archiveReady){
   const p=records.find(row=>paperKey(row)===activePaper)
   if(p)openPaper(p.idx)
   else activePaper=''
  }
 }finally{restoring=false}
 syncLink('',true)
}
