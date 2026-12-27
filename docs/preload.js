// Start the map transfer alongside the rest of the HTML. Filtered links
// use the full archive. A failed fast request falls back to the usual loader.
const earlyPoints=(()=>{
 const q=new URLSearchParams(location.search)
 if(q.get('view')!=='map'||!window.DecompressionStream)return null
 if(['q','area','sub','tag','type','month','date','days','org','country','author','sort','page','paper'].some(k=>q.has(k)))return null
 return fetch('POINT_FILE.gz').then(response=>{
  if(!response.ok)return null
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).json()
 }).catch(()=>null)
})()
