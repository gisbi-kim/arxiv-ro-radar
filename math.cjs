const katex=require('katex')
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const symbols={alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ϵ',varepsilon:'ε',theta:'θ',lambda:'λ',mu:'μ',pi:'π',rho:'ρ',sigma:'σ',tau:'τ',phi:'ϕ',varphi:'φ',psi:'ψ',omega:'ω',chi:'χ',Delta:'Δ',Phi:'Φ',Psi:'Ψ',Omega:'Ω',infty:'∞',deg:'°',times:'×',nabla:'∇'}
function formula(src){
 const tex=src.trim()
 if(!tex||tex.length>600)return null
 if(tex==='\\unicode{x2014}')return '—'
 if(tex==='\\unicode{x2013}')return '–'
 const symbol=tex.match(/^\\([a-zA-Z]+)$/)
 if(symbol&&Object.hasOwn(symbols,symbol[1]))return symbols[symbol[1]]
 const script=tex.match(/^([_^])(?:\{([a-zA-Z0-9.+*-]+)\}|([a-zA-Z0-9]))$/)
 if(script){
  const tag=script[1]==='^'?'sup':'sub'
  return '<'+tag+'>'+(script[2]||script[3])+'</'+tag+'>'
 }
 try{
  return katex.renderToString(tex,{output:'mathml',trust:false,throwOnError:true,strict:'ignore',maxExpand:250,maxSize:4})
   .replace(/<annotation [^>]*>[\s\S]*?<\/annotation>/g,'')
 }catch{return null}
}
function plain(text){
 return escape(text).replaceAll('\\$','$')
  .replace(/\{\\([A-Za-z]+)\}|\\([A-Za-z]+)\b/g,(raw,a,b)=>Object.hasOwn(symbols,a||b)?symbols[a||b]:raw)
  .replace(/\\text(sup|sub)script\{([a-zA-Z0-9.+*-]+)\}/g,'<$1>$2</$1>')
  .replace(/\\(?:textit|textbf|textsc|texttt|emph|mathrm|mathbf)\{([^{}]*)\}/g,'$1')
  .replace(/\{\\(?:sf|rm|bf)\s+([^{}]+)\}/g,'$1')
  .replace(/\{([^{}]*<(?:sup|sub)>[^{}]*)\}/g,'$1')
}
function renderText(text){
 if(!/[\\$]/.test(text))return null
 const pattern=/(?<!\\)(\${1,2})([^$\n]+?)\1|\\\((.+?)\\\)|\\\[(.+?)\\\]/g
 let last=0,out=''
 for(const m of text.matchAll(pattern)){
  const src=m[2]||m[3]||m[4]
  // Two prices in one sentence are not math delimiters.
  if(m[1]&&/^\d[\d,.]*\s+[A-Za-z(]/.test(src)&&/\d/.test(text[m.index+m[0].length]||''))continue
  const html=formula(src)
  if(!html)continue
  out+=plain(text.slice(last,m.index))+html
  last=m.index+m[0].length
 }
 out+=plain(text.slice(last))
 return out===escape(text)?null:out
}
module.exports=renderText
