// Preserve map.json ordering: a neighbor is an index in these same arrays.
// No abstracts, titles, bylines or neighbor lists are needed to plot the dots.
module.exports=function makeMapIndex(graph,lookup,emit){
 const {ids,xy,model,dim,nn}=graph
 const mapCount=ids.length
 if(new Set(ids).size!==mapCount||xy.length!==2*mapCount||nn.length!==mapCount)throw Error('Invalid map')
 const g=[],dates=[],cardFiles=[],cardSize=128
 for(let start=0;start<mapCount;start+=cardSize){
  const cards=[]
  for(let i=start;i<Math.min(mapCount,start+cardSize);i++){
   const p=lookup(ids[i])
   if(!p)throw Error('Missing map paper '+ids[i])
   if(nn[i].length%2||nn[i].some((n,k)=>k%2===0&&!ids[n]))throw Error('Invalid neighbors '+ids[i])
   g.push(p.g)
   dates.push(p.d)
   cards.push([p.v,p.k,p.t,p.tHtml,p.tldr||p.summary,nn[i]])
  }
  cardFiles.push(emit('cards',cards))
 }
 const pointFile=emit('points',{ids,xy,model,dim,g,dates})
 return {mapCount,pointFile,cardSize,cardFiles}
}
