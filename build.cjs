const makeMapIndex=require('./map-index.cjs')
const fs=require('node:fs')
const {createHash}=require('node:crypto')
const {groups,classify}=require('./docs/topics.js')
const {fields,subfield}=require('./subfields.cjs')
if(fields.length!==groups.length)throw Error('Missing subfield definitions')
const read=name=>fs.readFileSync('docs/'+name,'utf8')
const {checked,papers}=JSON.parse(read('papers.json'))
const institutions=JSON.parse(fs.readFileSync('affiliations.json','utf8'))
const summaries=fs.existsSync('summaries.json')?JSON.parse(fs.readFileSync('summaries.json','utf8')):{}
const reportingCodes=require('./docs/regions.js')
// Normalize before producing both the instant preview and the full archive.
for(const org of Object.values(institutions))org.countries=org.countries.map(reportingCodes)
// Link a name-only byline to OpenAlex only if that institution has one matching ID.
const identity=new Map()
const nameKey=name=>name.normalize('NFC').toLowerCase().replace(/[\s.\-]+/g,'')
function eachByline(fn){
 for(const org of Object.values(institutions)){
  org.people?.forEach((list,i)=>{
   const place=JSON.stringify([org.top[i][0],org.countries[i]])
   for(const pair of list)fn(pair,place+'|'+nameKey(pair[0]))
  })
 }
}
eachByline(([,id],k)=>{
 if(id)identity.set(k,identity.has(k)&&identity.get(k)!==id?'':id)
})
eachByline((pair,k)=>{
 pair[1]=pair[1]||identity.get(k)||'name:'+nameKey(pair[0])
})
const renderText=require('./math.cjs')
const summarize=require('./summary.cjs')
const {gzipSync}=require('node:zlib')
const byID=new Map()
for(const p of papers){
 summarize(p)
 classify(p)
 for(const key of ['t','b']){
  const rendered=renderText(p[key])
  if(rendered)p[key+'Html']=rendered
 }
 p.sub=subfield(p)
 if(!fields[p.g]?.[p.sub])throw Error("Invalid subfield for "+p.id)
 if(institutions[p.id])p.org=institutions[p.id]
 if(Array.isArray(summaries[p.id])&&summaries[p.id].length===2)p.tldr=summaries[p.id]
 if(!byID.has(p.id)||byID.get(p.id).v<p.v)byID.set(p.id,p)
}
const unique=papers.filter(p=>p.current=byID.get(p.id)===p)
const weekStart=new Date(Date.parse(checked.slice(0,10))-6*86400000).toISOString().slice(0,10)
const stats=rows=>({
 total:rows.length,
 week:rows.filter(p=>p.d>=weekStart).length,
 last:rows.filter(p=>p.d===rows[0].d).length,
 counts:groups.map((_,i)=>rows.filter(p=>p.g===i).length),
 children:fields.map((children,i)=>children.map((_,j)=>rows.filter(p=>p.g===i&&p.sub===j).length))
})
// Keep each completed quarter cacheable across daily refreshes.
const buckets=new Map()
for(const p of papers){
 const period=p.d.slice(0,4)+'-q'+Math.ceil(Number(p.d.slice(5,7))/3)
 if(!buckets.has(period))buckets.set(period,[])
 buckets.get(period).push(p)
}
fs.mkdirSync('dist',{recursive:true})
const flagDir='node_modules/flag-icons'
fs.mkdirSync('dist/flags',{recursive:true})
const codes=new Set(Object.values(institutions).flatMap(o=>o.countries||[]).flatMap(s=>s.split(' ')))
for(const code of codes){
 if(!code)continue
 if(!/^[A-Z]{2}$/.test(code))throw Error('Invalid region code')
 const file=code.toLowerCase()+'.svg'
 fs.copyFileSync(flagDir+'/flags/4x3/'+file,'dist/flags/'+file)
}
fs.copyFileSync(flagDir+'/LICENSE','dist/flags/LICENSE.txt')
function emit(prefix,items){
 const json=JSON.stringify(items)
 const file=prefix+'-'+createHash('sha256').update(json).digest('hex').slice(0,16)+'.json'
 fs.writeFileSync('dist/'+file,json)
 fs.writeFileSync('dist/'+file+'.gz',gzipSync(json))
 return file
}
let mapFile='',mapIndex
if(fs.existsSync('map.json')){
 const mapBytes=fs.readFileSync('map.json')
 const graph=JSON.parse(mapBytes)
 const mapped=new Set(graph.ids)
 for(const p of papers)if(!mapped.has(p.id))p.unmapped=true
 mapIndex=makeMapIndex(graph,id=>{
  const p=byID.get(id)
  if(!p)return null
  const {v,k,g,d,t,tHtml,tldr}=p
  return {v,k,g,d,t,tHtml,tldr,summary:tldr?null:p.b.slice(...p.brief)}
 },emit)
 mapFile='map-'+createHash('sha256').update(mapBytes).digest('hex').slice(0,16)+'.json'
 fs.writeFileSync('dist/'+mapFile,mapBytes)
 fs.writeFileSync('dist/'+mapFile+'.gz',gzipSync(mapBytes))
}
const files=[]
for(const [period,rows] of buckets)files.push(emit(period,rows))
const ids=new Set([...unique.slice(0,50),...papers.slice(0,50)].map(p=>p.id))
const first=[]
papers.forEach((p,idx)=>{if(ids.has(p.id))first.push({...p,idx})})
const snapshot={fields:fields.map(items=>items.map(([ko,en])=>[ko,en])),checked,files,...(mapFile?{mapFile,...mapIndex}:{}),first,months:[...new Set(papers.map(p=>p.d.slice(0,7)))],latest:stats(unique),notices:stats(papers)}
const safe=JSON.stringify(snapshot).replaceAll('<','\\u003c')
const html=read('index.html')
 .replace('<!--MAP-PRELOAD-->',()=>snapshot.pointFile?'<script>'+read('preload.js').replace('POINT_FILE',snapshot.pointFile)+'</script>':'')
 .replace('<link rel="stylesheet" href="styles.css?v=3">',()=>'<style>'+read('styles.css')+'</style>')
 .replace('<!--BOOT-->',()=>'<script id="snapshot" type="application/json">'+safe+'</script><script>'+read('topics.js')+'\n'+read('regions.js')+'\n'+read('rankings.js')+'\n'+read('links.js')+'\n'+read('map.js')+'\n'+read('app.js')+'</script>')
if(!html.includes('id="snapshot"')||html.includes('rel="stylesheet"'))throw Error('Check page template')
fs.writeFileSync('dist/index.html',html)
fs.copyFileSync('docs/papers.json','dist/papers.json')
console.log('First page bytes',Buffer.byteLength(html),'papers',unique.length,'notices',papers.length)
