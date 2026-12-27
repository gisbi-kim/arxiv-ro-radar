// Qwen3-Embedding Hyperspace Affinity Map & Detail Similar-Papers Module
let mapData=null, mapPromise=null, mapById=null, mapGrid=null
let mapColorMode='area', mapShowEdges=true, mapShowLabels=true
let mapSelectedId='', mapHoverIdx=-1, mapPendingFlyId=''
let mapLastFilterKey='', mapListLimit=60
let mapCam={cx:5000,cy:5000,zoom:1}, mapAnimId=0
let mapState={rows:null,activeIds:null,paperById:null,raf:0,resizeObs:null}
const MAP_GRID=64

const inFlight=new Map()
function payload(file){
 if(inFlight.has(file))return inFlight.get(file)
 const request=(async()=>{
  if(window.DecompressionStream){
   try{
    const packed=await fetch(file+'.gz')
    if(packed.ok){
     const bytes=new Uint8Array(await packed.arrayBuffer())
     if(bytes[0]===31 && bytes[1]===139){
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
      return await new Response(stream).json()
     }
     return JSON.parse(new TextDecoder().decode(bytes))
    }
   }catch{/* Retry the uncompressed fallback below. */}
  }
  const r=await fetch(file)
  if(!r.ok)throw Error(file)
  return await r.json()
 })().finally(()=>inFlight.delete(file))
 inFlight.set(file,request)
 return request
}

// Only an unfiltered map uses the small point index. The full graph remains
// available for archive views and downloads, with identical point ordering.
let pointPromise=null
function loadPoints(){
 if(!pointPromise){
  pointPromise=Promise.resolve(earlyPoints).then(points=>points||payload(data.pointFile)).then(points=>{
   const n=data.mapCount
   if(points.ids.length!==n||points.xy.length!==2*n||points.g.length!==n||points.dates.length!==n)throw Error('Incomplete points')
   return {...points,nn:[],papers:new Map()}
  }).catch(()=>{
   pointPromise=null
   loadArchive()
   return null
  })
 }
 return pointPromise
}
function loadMap(){
 if(!data?.mapFile)return null
 if(!mapPromise)mapPromise=payload(data.mapFile).catch(err=>{mapPromise=null;console.error(err);return null})
 return mapPromise
}
function indexMap(graph){
 if(mapData===graph)return
 mapById=new Map()
 mapGrid=Array.from({length:MAP_GRID*MAP_GRID},()=>[])
 const cell=value=>Math.max(0,Math.min(MAP_GRID-1,Math.floor(value/10000*MAP_GRID)))
 for(let i=0;i<graph.ids.length;i++){
  mapById.set(graph.ids[i],i)
  mapGrid[cell(graph.xy[i*2+1])*MAP_GRID+cell(graph.xy[i*2])].push(i)
 }
 mapData=graph
}

// A short hover reads one block. Only a selection needs the six other cards.
async function loadCard(graph,i){
 if(graph.nn[i])return
 const block=Math.floor(i/data.cardSize)
 const cards=await payload(data.cardFiles[block])
 const start=block*data.cardSize
 if(cards.length!==Math.min(data.cardSize,graph.ids.length-start))throw Error('Incomplete cards')
 for(let j=0;j<cards.length;j++){
  const n=start+j,id=graph.ids[n]
  const [v,k,t,tHtml,brief,nn]=cards[j]
  graph.papers.set(id,{id,v,k,t,tHtml,d:graph.dates[n],g:graph.g[n],
   ...(Array.isArray(brief)?{tldr:brief}:{summary:brief})})
  graph.nn[n]=nn
 }
}

async function loadSelection(graph,i,box){
 const current=()=>mapData===graph&&box.isConnected&&mapSelectedId===graph.ids[i]
 try{
  await loadCard(graph,i)
  if(!current())return
  const neighbors=graph.nn[i].filter((_,k)=>k%2===0)
  await Promise.all(neighbors.map(n=>loadCard(graph,n)))
  if(current()){updateMapInspector();scheduleMapDraw()}
 }catch{
  if(current()){
   box.textContent=L('전체 이력 확인 중…','Checking archive…')
   loadArchive()
  }
 }
}

function openMapAbstract(){
 const p=mapState.paperById.get(mapSelectedId)
 if(archiveReady){
  const match=p.idx==null?unique.find(row=>row.id===p.id):p
  if(match)openPaper(match.idx)
  return
 }
 activePaper=paperKey(p)
 $('detail').innerHTML=btn('✕','this.closest(&quot;dialog&quot;).close()',false,'btn')+
  '<h2>'+(p.tHtml||esc(p.t))+'</h2><p role="status">'+L('전체 이력 확인 중…','Checking archive…')+'</p>'
 $('detail').showModal()
 syncLink()
 loadArchive()
}

function mapPaperLookup(){
 const m=new Map()
 if(typeof unique!=='undefined'&&unique){
  for(const p of unique)m.set(p.id,p)
 }else if(typeof records!=='undefined'&&records){
  for(const p of records)if(!m.has(p.id)||p.v>m.get(p.id).v)m.set(p.id,p)
 }
 return m
}

function mapRecencyColor(d,minT,spanT){
 const t=Math.max(0,Math.min(1,(Date.parse(d)-minT)/Math.max(1,spanT)))
 // Indigo -> Sky -> Emerald -> Amber -> Rose
 const stops=[[79,70,229],[2,132,199],[16,185,129],[245,158,11],[225,29,72]]
 const s=t*(stops.length-1)
 const i=Math.min(stops.length-2,Math.floor(s))
 const f=s-i
 const a=stops[i],b=stops[i+1]
 return 'rgb('+Math.round(a[0]+(b[0]-a[0])*f)+','+Math.round(a[1]+(b[1]-a[1])*f)+','+Math.round(a[2]+(b[2]-a[2])*f)+')'
}

function mapIsDark(){return document.documentElement.dataset.theme==='dark'}

function mapWorldToScreen(wx,wy,w,h){
 const pad=Math.min(w,h)*0.05
 const scale=(Math.min(w,h)-pad*2)/10000*mapCam.zoom
 return [w/2+(wx-mapCam.cx)*scale,h/2+(wy-mapCam.cy)*scale,scale]
}

function mapScreenToWorld(sx,sy,w,h){
 const pad=Math.min(w,h)*0.05
 const scale=(Math.min(w,h)-pad*2)/10000*mapCam.zoom
 return [mapCam.cx+(sx-w/2)/scale,mapCam.cy+(sy-h/2)/scale,scale]
}

function mapFindNearest(sx,sy,w,h){
 if(!mapData||!mapGrid)return -1
 const [wx,wy,scale]=mapScreenToWorld(sx,sy,w,h)
 const radiusWorld=Math.max(20,11/Math.max(0.001,scale))
 const gx0=Math.max(0,Math.floor((wx-radiusWorld)/10000*MAP_GRID))
 const gx1=Math.min(MAP_GRID-1,Math.floor((wx+radiusWorld)/10000*MAP_GRID))
 const gy0=Math.max(0,Math.floor((wy-radiusWorld)/10000*MAP_GRID))
 const gy1=Math.min(MAP_GRID-1,Math.floor((wy+radiusWorld)/10000*MAP_GRID))
 let bestActive=-1,bestActiveD2=radiusWorld*radiusWorld
 let bestBg=-1,bestBgD2=radiusWorld*radiusWorld
 const xy=mapData.xy,active=mapState.activeIds
 const isFiltered=active&&active.size<mapData.ids.length
 for(let gy=gy0;gy<=gy1;gy++){
  for(let gx=gx0;gx<=gx1;gx++){
   const bucket=mapGrid[gy*MAP_GRID+gx]
   for(let k=0;k<bucket.length;k++){
    const idx=bucket[k]
    const dx=xy[idx*2]-wx,dy=xy[idx*2+1]-wy
    const d2=dx*dx+dy*dy
    if(d2>radiusWorld*radiusWorld)continue
    if(!isFiltered||active.has(mapData.ids[idx])){
     if(d2<bestActiveD2){bestActiveD2=d2;bestActive=idx}
    }else if(d2<bestBgD2){
     bestBgD2=d2;bestBg=idx
    }
   }
  }
 }
 return bestActive>=0?bestActive:bestBg
}

function mapSummaryText(p){
 if(!p)return ''
 const ai=p.tldr?.[lang==='ko'?0:1]
 if(ai)return ai
 if(typeof p.summary==='string'&&p.summary)return p.summary
 if(typeof p.b==='string'&&p.brief)return p.b.slice(...p.brief)
 return ''
}

function flyToPaper(id){
 if(!id)return
 mapSelectedId=id
 if(view!==3){
  mapPendingFlyId=id
  if($('detail')?.open){activePaper='';$('detail').close()}
  view=3
  render()
  return
 }
 if(!mapData||!mapById)return
 const idx=mapById.get(id)
 if(idx==null)return
 mapAnimateCam(mapData.xy[idx*2],mapData.xy[idx*2+1],Math.max(mapCam.zoom,4.5),460)
 updateMapInspector()
}

function mapAnimateCam(tx,ty,tz,dur=420){
 const sx=mapCam.cx,sy=mapCam.cy,sz=mapCam.zoom
 cancelAnimationFrame(mapAnimId)
 const t0=performance.now()
 function step(now){
  const u=Math.min(1,(now-t0)/dur)
  const ease=1-Math.pow(1-u,3)
  mapCam.cx=sx+(tx-sx)*ease
  mapCam.cy=sy+(ty-sy)*ease
  mapCam.zoom=sz+(tz-sz)*ease
  scheduleMapDraw()
  if(u<1)mapAnimId=requestAnimationFrame(step)
 }
 mapAnimId=requestAnimationFrame(step)
}

function mapClearSelection(){
 mapSelectedId=''
 updateMapInspector()
 scheduleMapDraw()
}

function mapShowMoreResults(){
 mapListLimit+=80
 updateMapInspector()
}

function mapFitActive(){
 if(!mapData||!mapById||!mapState.activeIds||!mapState.activeIds.size)return
 const xy=mapData.xy,active=mapState.activeIds
 if(active.size===1){
  const onlyId=active.values().next().value
  const idx=mapById.get(onlyId)
  if(idx!=null)mapAnimateCam(xy[idx*2],xy[idx*2+1],4.2,420)
  return
 }
 const xs=[],ys=[]
 for(const pid of active){
  const idx=mapById.get(pid)
  if(idx!=null){xs.push(xy[idx*2]);ys.push(xy[idx*2+1])}
 }
 if(!xs.length)return
 xs.sort((a,b)=>a-b);ys.sort((a,b)=>a-b)
 const lo=Math.floor(xs.length*0.05),hi=Math.min(xs.length-1,Math.ceil(xs.length*0.95))
 const x0=xs[lo],x1=xs[hi],y0=ys[lo],y1=ys[hi]
 const cx=(x0+x1)/2,cy=(y0+y1)/2
 const span=Math.max(800,x1-x0,y1-y0)
 const tz=Math.max(1.0,Math.min(10,8200/span))
 mapAnimateCam(cx,cy,tz,420)
}

function mapResetCam(){
 mapAnimateCam(5000,5000,1,320)
}

function mapZoomBy(factor){
 cancelAnimationFrame(mapAnimId)
 mapCam.zoom=Math.max(0.75,Math.min(48,mapCam.zoom*factor))
 scheduleMapDraw()
}

function scheduleMapDraw(){
 if(mapState.raf)return
 mapState.raf=requestAnimationFrame(()=>{mapState.raf=0;drawMapCanvas()})
}

function drawMapCanvas(){
 const canvas=$('mapCanvas')
 if(!canvas||!mapData)return
 const rect=canvas.getBoundingClientRect()
 if(rect.width<10||rect.height<10)return
 const dpr=Math.min(2,window.devicePixelRatio||1)
 const bw=Math.round(rect.width*dpr),bh=Math.round(rect.height*dpr)
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh}
 const ctx=canvas.getContext('2d')
 ctx.setTransform(dpr,0,0,dpr,0,0)
 const w=rect.width,h=rect.height
 const dark=mapIsDark()

 // Background & subtle coordinate grid
 ctx.fillStyle=dark?'#070c17':'#f8fafc'
 ctx.fillRect(0,0,w,h)
 ctx.strokeStyle=dark?'rgba(148,163,184,0.06)':'rgba(15,23,42,0.05)'
 ctx.lineWidth=1
 const gridStep=2000
 for(let g=0;g<=10000;g+=gridStep){
  const [sx]=mapWorldToScreen(g,0,w,h)
  const [,sy]=mapWorldToScreen(0,g,w,h)
  if(sx>0&&sx<w){ctx.beginPath();ctx.moveTo(sx,0);ctx.lineTo(sx,h);ctx.stroke()}
  if(sy>0&&sy<h){ctx.beginPath();ctx.moveTo(0,sy);ctx.lineTo(w,sy);ctx.stroke()}
 }

 const xy=mapData.xy,ids=mapData.ids,n=ids.length
 const pMap=mapState.paperById,active=mapState.activeIds
 const isFiltered=active&&active.size<n
 const ptSize=mapCam.zoom<1.8?2.1:mapCam.zoom<4?2.8:mapCam.zoom<9?3.6:4.6
 const half=ptSize/2
 const [,,scale]=mapWorldToScreen(5000,5000,w,h)
 const baseX=w/2-mapCam.cx*scale, baseY=h/2-mapCam.cy*scale

 // Bucket active & inactive points by fillStyle for batched 60FPS rendering
 const inactive=[]
 const buckets=new Map()
 const centroids=Array.from({length:groups.length},()=>({xs:[],ys:[]}))

 let minT=Infinity,maxT=-Infinity
 if(mapColorMode==='time'){
  for(const item of mapData.dates||pMap.values()){
   const ts=Date.parse(mapData.dates?item:item.d)
   if(ts<minT)minT=ts
   if(ts>maxT)maxT=ts
  }
 }
 const spanT=Math.max(1,maxT-minT)

 for(let i=0;i<n;i++){
  const sx=baseX+xy[i*2]*scale
  const sy=baseY+xy[i*2+1]*scale
  if(sx<-8||sx>w+8||sy<-8||sy>h+8)continue
  const pid=ids[i]
  const g=mapData.g?mapData.g[i]:pMap.get(pid)?.g
  if(g==null)continue
  if(isFiltered&&!active.has(pid)){
   inactive.push(sx,sy)
   continue
  }
  if(mapShowLabels&&centroids[g]&&centroids[g].xs.length<600){
   centroids[g].xs.push(sx)
   centroids[g].ys.push(sy)
  }
  const color=mapColorMode==='time'?mapRecencyColor(mapData.dates?.[i]||pMap.get(pid).d,minT,spanT):groups[g][2]
  let arr=buckets.get(color)
  if(!arr){arr=[];buckets.set(color,arr)}
  arr.push(sx,sy)
 }

 // Draw background (filtered-out) context stars first
 if(inactive.length){
  ctx.fillStyle=dark?'rgba(148,163,184,0.08)':'rgba(100,116,139,0.10)'
  const s=Math.max(1.4,ptSize*0.72),hs=s/2
  for(let k=0;k<inactive.length;k+=2){
   ctx.fillRect(inactive[k]-hs,inactive[k+1]-hs,s,s)
  }
 }

 // Draw active points in batched color passes
 const activeCount=isFiltered?active.size:n
 const boldFilter=isFiltered&&activeCount<=800
 const medFilter=isFiltered&&!boldFilter&&activeCount<=3000
 const useCircle=boldFilter||medFilter||mapCam.zoom>=4.5
 const drawR=boldFilter?Math.max(3.6,ptSize*1.25):medFilter?Math.max(2.6,ptSize*0.9):half
 ctx.globalAlpha=boldFilter?0.96:medFilter?0.9:(mapCam.zoom<2?(dark?0.72:0.68):(dark?0.88:0.86))
 for(const [color,coords] of buckets){
  ctx.fillStyle=color
  if(useCircle){
   ctx.beginPath()
   for(let k=0;k<coords.length;k+=2){
    const x=coords[k],y=coords[k+1]
    ctx.moveTo(x+drawR,y)
    ctx.arc(x,y,drawR,0,Math.PI*2)
   }
   ctx.fill()
   if(boldFilter){
    ctx.strokeStyle=dark?'#070c17':'#ffffff'
    ctx.lineWidth=1.2
    ctx.stroke()
   }
  }else{
   for(let k=0;k<coords.length;k+=2){
    ctx.fillRect(coords[k]-half,coords[k+1]-half,ptSize,ptSize)
   }
  }
 }
 ctx.globalAlpha=1

 // Draw collision-avoided cluster centroid labels
 if(mapShowLabels&&mapCam.zoom<8){
  const labels=[]
  ctx.font='700 11px '+getComputedStyle(document.body).fontFamily
  for(let g=0;g<groups.length;g++){
   const c=centroids[g]
   if(c.xs.length<Math.max(8,isFiltered?1:25))continue
   c.xs.sort((a,b)=>a-b);c.ys.sort((a,b)=>a-b)
   const cx=c.xs[Math.floor(c.xs.length/2)]
   const cy=c.ys[Math.floor(c.ys.length/2)]
   const text=name(g)
   const tw=ctx.measureText(text).width+18
   labels.push({g,cx,cy,text,tw,th:22,color:groups[g][2],count:c.xs.length})
  }
  labels.sort((a,b)=>b.count-a.count)
  const placed=[]
  for(const lb of labels){
   let x=Math.max(lb.tw/2+8,Math.min(w-lb.tw/2-8,lb.cx))
   let y=Math.max(lb.th/2+8,Math.min(h-lb.th/2-8,lb.cy))
   const overlaps=o=>Math.abs(o.x-x)<(o.tw+lb.tw)/2+4&&Math.abs(o.y-y)<(o.th+lb.th)/2+4
   for(let tries=0;tries<10&&placed.some(overlaps);tries++){
    y=lb.cy+(tries%2===0?1:-1)*(lb.th+6)*(Math.floor(tries/2)+1)
    y=Math.max(lb.th/2+8,Math.min(h-lb.th/2-8,y))
   }
   if(placed.some(overlaps))continue
   placed.push({...lb,x,y})
   ctx.fillStyle=dark?'rgba(15,23,42,0.84)':'rgba(255,255,255,0.88)'
   ctx.strokeStyle=lb.color
   ctx.lineWidth=1.2
   roundRect(ctx,x-lb.tw/2,y-lb.th/2,lb.tw,lb.th,11)
   ctx.fill();ctx.stroke()
   ctx.fillStyle=lb.color
   ctx.beginPath();ctx.arc(x-lb.tw/2+9,y,3.2,0,Math.PI*2);ctx.fill()
   ctx.fillStyle=dark?'#f1f5f9':'#0f172a'
   ctx.textBaseline='middle';ctx.textAlign='left'
   ctx.fillText(lb.text,x-lb.tw/2+16,y+0.5)
  }
 }

 // Draw glowing constellation edges + neighbor markers for selected paper
 const selIdx=mapSelectedId?mapById.get(mapSelectedId):null
 if(selIdx!=null){
  const sx=baseX+xy[selIdx*2]*scale,sy=baseY+xy[selIdx*2+1]*scale
  const selPaper=pMap.get(ids[selIdx])
  const selColor=selPaper?groups[selPaper.g][2]:'#0284c7'
  const nn=mapData.nn[selIdx]||[]
  const nbrCoords=[]
  for(let j=0;j<nn.length;j+=2){
   const ni=nn[j],sim=nn[j+1]
   const nx=baseX+xy[ni*2]*scale,ny=baseY+xy[ni*2+1]*scale
   nbrCoords.push({ni,sim,nx,ny})
   if(mapShowEdges){
    const mx=(sx+nx)/2-(ny-sy)*0.12
    const my=(sy+ny)/2+(nx-sx)*0.12
    ctx.strokeStyle=dark?'rgba(56,189,248,'+(0.28+sim/140)+')':'rgba(2,132,199,'+(0.28+sim/150)+')'
    ctx.lineWidth=1.2+(sim-50)/35
    ctx.beginPath();ctx.moveTo(sx,sy);ctx.quadraticCurveTo(mx,my,nx,ny);ctx.stroke()
   }
  }
  for(const {ni,sim,nx,ny} of nbrCoords){
   const np=pMap.get(ids[ni])
   const nc=np?groups[np.g][2]:'#38bdf8'
   ctx.fillStyle=dark?'#070c17':'#ffffff'
   ctx.beginPath();ctx.arc(nx,ny,7,0,Math.PI*2);ctx.fill()
   ctx.fillStyle=nc
   ctx.beginPath();ctx.arc(nx,ny,5,0,Math.PI*2);ctx.fill()
   const badge=sim+'%'
   ctx.font='700 10px '+getComputedStyle(document.body).fontFamily
   const bw2=ctx.measureText(badge).width+8
   ctx.fillStyle=dark?'rgba(15,23,42,0.92)':'rgba(255,255,255,0.95)'
   ctx.strokeStyle=dark?'rgba(56,189,248,0.65)':'rgba(2,132,199,0.5)'
   ctx.lineWidth=1
   roundRect(ctx,nx+8,ny-8,bw2,16,8)
   ctx.fill();ctx.stroke()
   ctx.fillStyle=dark?'#38bdf8':'#0284c7'
   ctx.textBaseline='middle';ctx.textAlign='left'
   ctx.fillText(badge,nx+12,ny+0.5)
  }
  // Selected node beacon
  ctx.fillStyle=selColor+'44'
  ctx.beginPath();ctx.arc(sx,sy,15,0,Math.PI*2);ctx.fill()
  ctx.fillStyle=dark?'#ffffff':'#0f172a'
  ctx.beginPath();ctx.arc(sx,sy,7.5,0,Math.PI*2);ctx.fill()
  ctx.fillStyle=selColor
  ctx.beginPath();ctx.arc(sx,sy,5,0,Math.PI*2);ctx.fill()
 }

 // Hover highlight ring
 if(mapHoverIdx>=0&&mapHoverIdx!==selIdx){
  const hx=baseX+xy[mapHoverIdx*2]*scale,hy=baseY+xy[mapHoverIdx*2+1]*scale
  ctx.strokeStyle=dark?'#f8fafc':'#0f172a'
  ctx.lineWidth=2
  ctx.beginPath();ctx.arc(hx,hy,6.5,0,Math.PI*2);ctx.stroke()
 }
}

function roundRect(ctx,x,y,w,h,r){
 ctx.beginPath()
 ctx.moveTo(x+r,y)
 ctx.arcTo(x+w,y,x+w,y+h,r)
 ctx.arcTo(x+w,y+h,x,y+h,r)
 ctx.arcTo(x,y+h,x,y,r)
 ctx.arcTo(x,y,x+w,y,r)
 ctx.closePath()
}

function updateMapInspector(){
 const box=$('mapInspector')
 if(!box)return
 if(!mapData){
  box.innerHTML='<div class="map-empty">'+L('임베딩 지도를 불러오는 중…','Loading embedding map…')+'</div>'
  return
 }
 const pMap=mapState.paperById
 const total=mapData.ids.length
 const shown=mapState.activeIds?mapState.activeIds.size:total
 const isFiltered=shown<total
 const selIdx=mapSelectedId?mapById.get(mapSelectedId):null
 if(selIdx==null){
  if(!shown&&mapState.rows?.length){
   box.innerHTML='<div class="map-empty">'+L('현재 결과에 지도 좌표가 있는 논문이 없습니다.','None of these papers have map coordinates yet.')+
    '<p>'+btn(L('피드에서 보기','View in feed'),'view=0;render()',false,'btn')+'</p></div>'
   return
  }
  if(isFiltered&&mapState.rows?.length){
   const qText=$('searchInput')?.value?.trim()||''
   const seen=new Set(),dedup=[]
   for(const rp of mapState.rows){
    if(rp.unmapped||seen.has(rp.id))continue
    seen.add(rp.id)
    dedup.push(rp)
   }
   const headLabel=qText
    ?L('검색 결과 "'+esc(qText)+'" · '+number(dedup.length)+'편','Results for "'+esc(qText)+'" · '+number(dedup.length))
    :L('필터 결과 · '+number(dedup.length)+'편','Filtered results · '+number(dedup.length))
   const slice=dedup.slice(0,mapListLimit)
   let rowsHtml=''
   for(const rp of slice){
    const tldr=mapSummaryText(rp)
    rowsHtml+='<button class="map-result-row" onclick="flyToPaper(\''+rp.id+'\')">'+
     '<div class="map-nbr-top"><span class="map-nbr-area"><i style="background:'+groups[rp.g][2]+'"></i>'+esc(name(rp.g))+' · '+rp.d+'</span></div>'+
     '<div class="map-nbr-title">'+(rp.tHtml||esc(rp.t))+'</div>'+
     (tldr?'<div class="map-result-tldr">'+esc(tldr.slice(0,110))+(tldr.length>110?'…':'')+'</div>':'')+
     '</button>'
   }
   const rem=dedup.length-slice.length
   box.innerHTML='<div class="map-results-head"><span>'+headLabel+'</span>'+
    btn(L('⌖ 결과 맞춤','⌖ Fit'),'mapFitActive()',false,'chip')+
    '</div><div class="map-results-list">'+rowsHtml+'</div>'+
    (rem>0?'<button class="btn map-more-btn" onclick="mapShowMoreResults()">'+L('더 보기 (+'+Math.min(80,rem)+' / 남은 '+number(rem)+'편)','Show more (+'+Math.min(80,rem)+' / '+number(rem)+' left)')+'</button>':'')
   return
  }
  const modelName=mapData.model||'Qwen3-Embedding-4B'
  const modelDim=mapData.dim||2560
  box.innerHTML='<div class="map-inspector-empty"><h4>'+L('✦ 하이퍼스페이스 탐색 안내','✦ Explore Hyperspace')+'</h4><p>'+
   L('각 점은 '+modelName+'('+modelDim+'차원)로 임베딩된 논문이며, 의미적으로 가까운 논문일수록 서로 가까이 모입니다.','Each dot is a paper embedded with '+modelName+' ('+modelDim+'D). Semantically closer papers form nearby constellations.')+
   '</p><ul><li>'+L('점을 클릭하면 가장 친밀한 상위 6편과 연결선이 표시됩니다.','Click any dot to reveal its top 6 hyperspace neighbors and affinity arcs.')+
   '</li><li>'+L('마우스 휠로 확대·축소, 드래그로 이동할 수 있습니다.','Scroll to zoom and drag to pan.')+
   '</li><li>'+L('왼쪽 검색·분야·기관 필터를 바꾸면 해당 논문의 위치가 밝게 강조됩니다.','Use filters on the left to spotlight matching papers across the universe.')+
   '</li></ul><div class="map-stat-pill">'+L('표시 중 ','Highlighted ')+'<b>'+number(shown)+'</b> / '+number(total)+L('편',' papers')+'</div>'+
   '<div class="map-dl-card"><h5>'+L('⬇ 데이터 다운로드','⬇ Download Data')+'</h5>'+
    '<a class="map-dl-item" href="./'+data.mapFile+'" download="arxiv-ro-map-qwen3-4b.json">'+
     '<div class="map-dl-item-head"><span>'+L('지도 데이터 JSON','Map Data JSON')+'</span><span class="map-dl-size">2.0 MB</span></div>'+
     '<div class="map-dl-meta">'+number(total)+L('편 · ids / xy (UMAP 2D) / nn (Top-6)',' papers · ids / xy (UMAP 2D) / nn (Top-6)')+'</div>'+
     '<div class="map-dl-desc">'+L('UMAP 2D 좌표와 2560D 코사인 기반 상위 6개 유사 논문 그래프입니다.','UMAP 2D coordinates and exact 2560D top-6 cosine neighbor graph.')+'</div>'+
    '</a>'+
    '<a class="map-dl-item" href="https://github.com/gisbi-kim/arxiv-ro-radar/releases/download/embeddings-qwen3-4b/ro_qwen3_embedding_4b.npz" target="_blank" rel="noopener">'+
     '<div class="map-dl-item-head"><span>'+L('전체 임베딩 (.npz)','Full Embeddings (.npz)')+'</span><span class="map-dl-size">136.4 MB</span></div>'+
     '<div class="map-dl-meta">'+number(total)+' × '+modelDim+' · float16 · L2 norm</div>'+
     '<div class="map-dl-desc">'+L('제목+초록 '+modelName+' 원본 벡터(embeddings)와 매칭 arXiv ID(ids) 배열입니다.','Raw '+modelName+' title+abstract vectors (embeddings) and aligned arXiv IDs (ids).')+'</div>'+
     '<code class="map-dl-code">d = np.load("ro_qwen3_embedding_4b.npz")</code>'+
    '</a>'+
   '</div></div>'
  return
 }
 const pid=mapData.ids[selIdx]
 if(mapData.papers&&(!mapData.nn[selIdx]||mapData.nn[selIdx].some((n,k)=>k%2===0&&!mapData.nn[n]))){
  box.textContent=L('유사 논문 불러오는 중…','Loading similar papers…')
  loadSelection(mapData,selIdx,box)
  return
 }
 const p=pMap.get(pid)
 if(!p){box.innerHTML='';return}
 const nn=mapData.nn[selIdx]||[]
 const tldr=mapSummaryText(p)
 let nbrHtml=''
 for(let j=0;j<nn.length;j+=2){
  const ni=nn[j],sim=nn[j+1]
  const np=pMap.get(mapData.ids[ni])
  if(!np)continue
  nbrHtml+='<button class="map-neighbor-row" onclick="flyToPaper(\''+np.id+'\')">'+
   '<div class="map-nbr-top"><span class="map-nbr-area"><i style="background:'+groups[np.g][2]+'"></i>'+esc(name(np.g))+' · '+np.d+'</span><span class="sim-badge">'+sim+'%</span></div>'+
   '<div class="map-nbr-title">'+(np.tHtml||esc(np.t))+'</div>'+
   '<div class="sim-bar"><i style="width:'+sim+'%;background:'+groups[np.g][2]+'"></i></div></button>'
 }
 const backBtn=isFiltered
  ?'<button class="chip map-back-btn" onclick="mapClearSelection()">'+L('← 검색 결과 ('+number(shown)+'편)','← Filtered results ('+number(shown)+')')+'</button>'
  :''
 box.innerHTML=backBtn+'<div class="map-sel-card">'+
  '<div class="map-sel-meta"><span class="l1-badge" style="color:'+groups[p.g][2]+';background:'+groups[p.g][2]+'18">'+esc(name(p.g))+'</span><span>'+p.d+'</span></div>'+
  '<h4>'+(p.tHtml||esc(p.t))+'</h4>'+
  (tldr?'<p class="map-sel-tldr">'+esc(tldr)+'</p>':'')+
  '<div class="map-sel-actions">'+
  '<button class="btn" onclick="openMapAbstract()">'+L('상세 초록','Abstract')+'</button>'+
  '<a class="arxiv-link" target="_blank" rel="noopener" href="https://arxiv.org/abs/'+p.id+'v'+p.v+'">'+p.id+' ↗</a>'+
  '</div></div>'+
  '<div class="map-nbr-head">'+L('하이퍼스페이스 친밀도 상위 6편','Top 6 Hyperspace Neighbors')+'</div>'+
  '<div class="map-nbr-list">'+nbrHtml+'</div>'
}

function bindMapEvents(){
 const canvas=$('mapCanvas')
 if(!canvas||canvas.dataset.bound)return
 canvas.dataset.bound='1'
 let dragging=false,moved=false,lx=0,ly=0,hoverTimer
 const tip=$('mapTooltip')
 canvas.addEventListener('pointerdown',e=>{
  dragging=true;moved=false;lx=e.clientX;ly=e.clientY
  canvas.setPointerCapture(e.pointerId)
 })
 canvas.addEventListener('pointermove',e=>{
  const rect=canvas.getBoundingClientRect()
  const sx=e.clientX-rect.left,sy=e.clientY-rect.top
  if(dragging){
   const dx=e.clientX-lx,dy=e.clientY-ly
   if(Math.abs(dx)>3||Math.abs(dy)>3)moved=true
   lx=e.clientX;ly=e.clientY
   const pad=Math.min(rect.width,rect.height)*0.05
   const scale=(Math.min(rect.width,rect.height)-pad*2)/10000*mapCam.zoom
   mapCam.cx-=dx/scale;mapCam.cy-=dy/scale
   scheduleMapDraw()
   if(tip)tip.hidden=true
   return
  }
  const hit=mapFindNearest(sx,sy,rect.width,rect.height)
  if(hit!==mapHoverIdx){mapHoverIdx=hit;scheduleMapDraw()}
  if(hit>=0&&tip){
   const graph=mapData
   const show=()=>{
    if(mapData!==graph||!tip.isConnected||dragging||mapHoverIdx!==hit)return
    const p=mapState.paperById.get(graph.ids[hit])
    if(!p)return
    const tldr=mapSummaryText(p)
    tip.innerHTML='<div class="map-tip-head"><i style="background:'+groups[p.g][2]+'"></i><span>'+esc(name(p.g))+' · '+p.d+'</span></div>'+
     '<div class="map-tip-title">'+(p.tHtml||esc(p.t))+'</div>'+
     (tldr?'<div class="map-tip-tldr">'+esc(tldr.slice(0,130))+(tldr.length>130?'…':'')+'</div>':'')
    tip.style.left=Math.min(rect.width-290,Math.max(10,sx+14))+'px'
    tip.style.top=Math.min(rect.height-120,Math.max(10,sy+14))+'px'
    tip.hidden=false
    canvas.style.cursor='pointer'
   }
   if(graph.papers&&!graph.nn[hit]){
    tip.hidden=true
    canvas.style.cursor='pointer'
    clearTimeout(hoverTimer)
    hoverTimer=setTimeout(()=>{
     if(mapHoverIdx!==hit||!tip.isConnected||dragging)return
     loadCard(graph,hit).then(show).catch(()=>loadArchive())
    },80)
   }else show()
   return
  }
  if(tip)tip.hidden=true
  canvas.style.cursor=dragging?'grabbing':'grab'
 })
 canvas.addEventListener('pointerup',e=>{
  dragging=false
  canvas.releasePointerCapture(e.pointerId)
  if(!moved){
   const rect=canvas.getBoundingClientRect()
   const hit=mapFindNearest(e.clientX-rect.left,e.clientY-rect.top,rect.width,rect.height)
   if(hit>=0){
    mapSelectedId=mapData.ids[hit]
    updateMapInspector()
    scheduleMapDraw()
   }
  }
 })
 canvas.addEventListener('pointerleave',()=>{if(tip)tip.hidden=true;if(mapHoverIdx>=0){mapHoverIdx=-1;scheduleMapDraw()}})
 canvas.addEventListener('wheel',e=>{
  e.preventDefault()
  cancelAnimationFrame(mapAnimId)
  const rect=canvas.getBoundingClientRect()
  const sx=e.clientX-rect.left,sy=e.clientY-rect.top
  const [wx0,wy0]=mapScreenToWorld(sx,sy,rect.width,rect.height)
  const factor=e.deltaY<0?1.24:1/1.24
  mapCam.zoom=Math.max(0.75,Math.min(48,mapCam.zoom*factor))
  const [wx1,wy1]=mapScreenToWorld(sx,sy,rect.width,rect.height)
  mapCam.cx+=wx0-wx1;mapCam.cy+=wy0-wy1
  scheduleMapDraw()
 },{passive:false})
}

async function renderMap(rows){
 const direct=rows===null
 mapState.rows=rows
 const missing=new Set()
 mapState.activeIds=direct?null:new Set()
 if(!direct)for(const p of rows)(p.unmapped?missing:mapState.activeIds).add(p.id)
 if(!data.mapFile){
  $('list').innerHTML='<div class="empty-cell">'+L('임베딩 지도 데이터가 아직 준비되지 않았습니다.','Embedding map data is not available yet.')+'</div>'
  return
 }
 const total=data.mapCount
 const missingCount=direct?data.latest.total-total:missing.size
 const shown=direct?total:mapState.activeIds.size
 const isFiltered=shown<total
 const qText=$('searchInput')?.value?.trim()||''
 const filterKey=isFiltered?qText+'|'+shown+'|'+(rows[0]?.id||'')+'|'+(rows[rows.length-1]?.id||''):'all'
 if(mapSelectedId&&isFiltered&&!mapState.activeIds.has(mapSelectedId))mapSelectedId=''
 $('list').innerHTML='<div class="map-shell">'+
  '<div class="map-toolbar">'+
  '<div class="seg-toggle">'+
   btn(L('연구 분야','Area'),"mapColorMode='area';renderMap(mapState.rows)",mapColorMode==='area')+
   btn(L('발행 시기','Recency'),"mapColorMode='time';renderMap(mapState.rows)",mapColorMode==='time')+
  '</div>'+
  '<div class="chip-row">'+
   btn(L('연결선','Edges'),"mapShowEdges=!mapShowEdges;renderMap(mapState.rows)",mapShowEdges)+
   btn(L('분야 라벨','Labels'),"mapShowLabels=!mapShowLabels;renderMap(mapState.rows)",mapShowLabels)+
  '</div>'+
  '<div class="map-zoom-group">'+
   btn('+','mapZoomBy(1.4)',false,'chip')+
   btn('−','mapZoomBy(1/1.4)',false,'chip')+
   (shown>0&&shown<total?btn(L('⌖ 결과 맞춤','⌖ Fit'),'mapFitActive()',false,'chip'):'')+
   btn(L('⟲ 전체 보기','⟲ Reset'),'mapResetCam()',false,'chip')+
  '</div>'+
  (missingCount?btn(L('좌표 없는 논문 '+number(missingCount)+'편 · 피드 보기',number(missingCount)+' without coordinates · View feed'),'view=0;render()',false,'chip'):'')+
  '<div class="map-dl-group">'+
   '<a class="chip map-dl-btn" href="./'+data.mapFile+'" download="arxiv-ro-map-qwen3-4b.json" title="'+L('UMAP 2D 좌표 및 Top-6 유사 논문 그래프 JSON 다운로드 (27,581편, 2.0 MB)','Download UMAP 2D coordinates and Top-6 neighbor graph JSON (27,581 papers, 2.0 MB)')+'">'+L('⬇ 지도 JSON (2.0 MB)','⬇ Map JSON (2.0 MB)')+'</a>'+
   '<a class="chip map-dl-btn" href="https://github.com/gisbi-kim/arxiv-ro-radar/releases/download/embeddings-qwen3-4b/ro_qwen3_embedding_4b.npz" target="_blank" rel="noopener" title="'+L('전체 Qwen3-Embedding-4B 벡터 + arXiv ID 다운로드 (27,581×2560, float16, 136.4 MB)','Download full Qwen3-Embedding-4B vectors + arXiv IDs (27,581×2560, float16, 136.4 MB)')+'">'+L('⬇ 27,581×2560 · 136 MB (.npz)','⬇ 27,581×2560 · 136 MB (.npz)')+'</a>'+
  '</div>'+
  '<span class="map-meta-badge">'+(mapData?.model||'Qwen3-Embedding-4B')+' · '+(mapData?.dim||2560)+'D → UMAP 2D · '+number(shown)+' / '+number(total)+L('편',' papers')+'</span>'+
  '</div>'+
  '<div class="map-workspace">'+
   '<div class="map-stage"><canvas id="mapCanvas"></canvas><div id="mapTooltip" class="map-tooltip" hidden></div>'+
    (mapColorMode==='time'?'<div class="map-time-legend"><span>'+L('과거','Older')+'</span><i class="map-time-bar"></i><span>'+L('최신','Newest')+'</span></div>':'')+
   '</div>'+
   '<aside class="map-inspector" id="mapInspector"></aside>'+
  '</div></div>'
 const canvas=$('mapCanvas')
 $('mapInspector').textContent=L('임베딩 지도를 불러오는 중…','Loading embedding map…')
 const graph=await (direct?loadPoints():loadMap())
 if(!canvas.isConnected)return
 if(!graph){
  $('mapInspector').textContent=L('임베딩 지도를 불러오지 못했습니다.','Could not load embedding map.')
  return
 }
 indexMap(graph)
 mapState.paperById=direct?graph.papers:mapPaperLookup()
 mapHoverIdx=-1
 if(mapPendingFlyId&&mapById.has(mapPendingFlyId)){
  const targetId=mapPendingFlyId
  mapPendingFlyId=''
  mapSelectedId=targetId
  mapLastFilterKey=filterKey
  const idx=mapById.get(targetId)
  bindMapEvents()
  drawMapCanvas()
  updateMapInspector()
  mapAnimateCam(mapData.xy[idx*2],mapData.xy[idx*2+1],4.5,460)
 }else{
  if(mapSelectedId&&(!mapById.has(mapSelectedId)||(isFiltered&&!mapState.activeIds.has(mapSelectedId))))mapSelectedId=''
  const filterChanged=filterKey!==mapLastFilterKey
  if(filterChanged){
   const hadPrev=mapLastFilterKey!==''
   mapLastFilterKey=filterKey
   mapListLimit=60
   if(shown>0&&shown<mapData.ids.length)mapFitActive()
   else if(hadPrev&&shown===mapData.ids.length)mapResetCam()
  }
  bindMapEvents()
  drawMapCanvas()
  updateMapInspector()
 }
 if(mapState.resizeObs)mapState.resizeObs.disconnect()
 if(window.ResizeObserver&&$('mapCanvas')){
  mapState.resizeObs=new ResizeObserver(([entry])=>{
   const {width,height}=entry.contentRect,dpr=Math.min(2,window.devicePixelRatio||1)
   if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr))scheduleMapDraw()
  })
  mapState.resizeObs.observe($('mapCanvas'))
 }
}

async function renderSimilarInDetail(p){
 const box=$('similarBox')
 if(!box||!data.mapFile||p.unmapped)return
 box.innerHTML='<div class="detail-similar"><h3>'+L('하이퍼스페이스 유사 논문 (Qwen3-Embedding)','Similar papers in hyperspace (Qwen3-Embedding)')+'</h3><div class="meta">'+L('유사 논문 불러오는 중…','Loading similar papers…')+'</div></div>'
 const loaded=await loadMap()
 if(!box.isConnected||!loaded)return
 const idx=loaded.ids.indexOf(p.id)
 if(idx<0){box.innerHTML='';return}
 const pMap=mapPaperLookup()
 const nn=loaded.nn[idx]||[]
 let html=''
 for(let j=0;j<nn.length;j+=2){
  const ni=nn[j],sim=nn[j+1]
  const np=pMap.get(loaded.ids[ni])
  if(!np)continue
  html+='<button class="detail-sim-row" onclick="openPaper('+np.idx+')">'+
   '<span class="sim-badge">'+sim+'%</span>'+
   '<span class="detail-sim-main"><i style="background:'+groups[np.g][2]+'"></i><span>'+(np.tHtml||esc(np.t))+'</span><small>'+np.d+' · '+esc(name(np.g))+'</small></span></button>'
 }
 box.innerHTML='<div class="detail-similar"><div class="detail-sim-head"><h3>'+L('하이퍼스페이스 유사 논문','Similar papers in hyperspace')+'</h3>'+
  btn(L('✦ 지도에서 위치 보기','✦ View on Map'),"flyToPaper('"+p.id+"')",false,'chip')+'</div>'+
  '<div class="detail-sim-list">'+html+'</div></div>'
}
