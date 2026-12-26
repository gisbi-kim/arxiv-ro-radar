function reportingCodes(codes){
 const mapped=codes.split(' ').map(c=>c==='HK'||c==='MO'?'CN':c)
 return [...new Set(mapped.filter(Boolean))].sort().join(' ')
}
if(typeof module!=='undefined')module.exports=reportingCodes
