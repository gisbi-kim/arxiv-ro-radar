// Run after build.cjs. Match every point and card to the download and feed.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {createHash}=require('node:crypto')
const {gunzipSync}=require('node:zlib')
const html=readFileSync('dist/index.html','utf8')
const data=JSON.parse(html.match(/<script id="snapshot" type="application\/json">([\s\S]*?)<\/script>/)[1])
function load(file){
 const bytes=readFileSync('dist/'+file)
 const hash=createHash('sha256').update(bytes).digest('hex').slice(0,16)
 assert.ok(file.endsWith('-'+hash+'.json'),file)
 assert.ok(gunzipSync(readFileSync('dist/'+file+'.gz')).equals(bytes),file+'.gz')
 return JSON.parse(bytes)
}

const graph=JSON.parse(readFileSync('map.json','utf8'))
assert.deepEqual(load(data.mapFile),graph,'Map download differs from source')
const {ids,xy,model,dim,nn}=graph
const {g,dates,...points}=load(data.pointFile)
assert.deepEqual(points,{ids,xy,model,dim},'Point data must preserve the graph order')
assert.equal(new Set(ids).size,ids.length)
assert.equal(data.mapCount,ids.length)
assert.equal(g.length,ids.length)
assert.equal(dates.length,ids.length)
assert.equal(data.cardFiles.length,Math.ceil(ids.length/data.cardSize))

const latest=new Map()
let idx=0
for(const file of data.files){
 for(const p of load(file)){
  if(p.current){
   assert.ok(!latest.has(p.id),p.id)
   const brief=p.tldr??p.b.slice(...p.brief)
   latest.set(p.id,{area:p.g,date:p.d,card:[p.v,p.k,p.t,p.tHtml??null,brief]})
  }
  idx++
 }
}
assert.equal(idx,data.notices.total)
assert.equal(latest.size,data.latest.total)
let i=0
for(const file of data.cardFiles){
 const cards=load(file)
 assert.equal(cards.length,Math.min(data.cardSize,ids.length-i),file)
 for(const card of cards){
  const id=ids[i],paper=latest.get(id)
  assert.ok(paper,'Missing current paper '+id)
  assert.equal(g[i],paper.area,id)
  assert.equal(dates[i],paper.date,id)
  assert.deepEqual(card,[...paper.card,nn[i]],'Card mismatch for '+id)
  i++
 }
}
assert.equal(i,ids.length)
console.log('Verified',i,'map points, cards and neighbor lists across',data.cardFiles.length,'card files.')
