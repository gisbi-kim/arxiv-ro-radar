const renderText=require('./math.cjs')

// Select a complete contribution sentence. Keep offsets into the version's own
// abstract so we don't transmit the sentence twice or mix revisions.
const terms=s=>new Set(s.toLowerCase().match(/[a-z0-9]{4,}/g)?.filter(t=>!/^(?:this|that|with|using|from|into|towards|through|based|their|which|under|over|than|when|where|these|have|paper|work)$/.test(t)))
const contribution=/\b(?:we (?:here |also |first )?|this (?:paper|work|study|article|survey) |our work )(?:present|introduce|propose|develop|design|investigate|study|benchmark|survey|systematically review|explore|address|provide|analyze|describe|demonstrate|show|evaluate|report|compare|review|formulate|establish|derive|build|construct|contribute|examine|prove|find|release|create|suggest|offer|characterize)s?\b/i
function summarize(p){
 const title=terms(p.t)
 let start=0,best=-Infinity,range
 function consider(end){
  let s=p.b.slice(start,end)
  const tokens=terms(s)
  let overlap=0
  for(const token of title)if(tokens.has(token))overlap++
  let score=12*overlap/Math.max(3,title.size)+Math.min(4,overlap)
  if(contribution.test(s))score+=8
  if(/\b(?:this gap|this challenge|these challenges|this problem|this limitation|this issue|this end)\b/i.test(s))score-=2
  if(/\b(?:introduce|present|propose|develop|design)s?\b/i.test(s))score+=3
  if(/\b(?:outperforms?|reduces?|improves?|achieves?|enables?|surpasses?|demonstrates?)\b/i.test(s))score+=3
  if(/^(?:it|these|this (?:is|allows|enables)|however|furthermore|moreover|additionally|finally|second|in contrast|they|such|also)\b/i.test(s))score-=5
  if(/https?:|available at|project (?:page|site)|source code|supplementary|video at/i.test(s))score-=16
  score-=Math.max(0,s.length-170)/19+Math.max(0,65-s.length)/5
  if(score>best){range=[start,end];best=score}
 }
 for(const m of p.b.matchAll(/[.!?]["”)]? +(?=[A-Z0-9$\\("“])/g)){
  if(/\b(?:[A-Z]|et al|e\.g|i\.e|Fig|Eq|Dr|vs|Sec|No|Mr|Prof|Ref)\.$/.test(p.b.slice(Math.max(0,m.index-8),m.index+1)))continue
  const end=m.index+m[0].trimEnd().length
  if((p.b.slice(start,end).match(/(?<!\\)\$/g)||[]).length%2)continue
  consider(end)
  start=m.index+m[0].length
 }
 consider(p.b.length)
 const text=p.b.slice(...range)
 if(!text.trim())throw Error('Missing summary for '+p.id)
 p.brief=range
 const html=renderText(text)
 if(html)p.briefHtml=html
}
module.exports=summarize
