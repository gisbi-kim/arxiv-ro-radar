"""Conservative first-page affiliation fallback for missing arXiv records."""
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen
import json, re, time, unicodedata
import xml.etree.ElementTree as ET
from affiliations import rank, save, attach_people

def clean(s):
    s = unicodedata.normalize('NFKC', s)
    return ' '.join(re.sub(r'(?<=[a-z])-\s+(?=[a-z])', '', s).split())

def key(s):
    return re.sub(r'[^\w]+', ' ', clean(s).casefold()).strip()

def catalog(db):
    regions = defaultdict(set)
    for row in db.values():
        for (name,_),codes in zip(row['top'],row.get('countries',[])):
            regions[name].update(codes.split())
    regions['Actibot Intelligence'].add('CN')
    regions['LinkerBot Evolabs'].add('CN')
    regions['Xiaomi Corporation'].add('CN')
    regions['Woven by Toyota'].add('JP')
    regions['Massachusetts Institute of Technology'].add('US')
    regions['Beijing Zhongguancun Academy'].add('CN')
    for name,code in {
        'Mitsubishi Electric Research Laboratories':'US',
        'Sardar Vallabhbhai National Institute of Technology':'IN',
        'Indian Institute of Science':'IN','Sanda University':'CN',
        'Guangzhou Institutes of Biomedicine and Health':'CN',
        'Taobao & Tmall Group of Alibaba':'CN','Technical University of Munich':'DE',
        'Technological University Dublin':'IE','EPFL':'CH',
    }.items():regions[name].add(code)
    for name in ('Safe AI','Focus AI','DeepCybo','SynapX','Light Origins'):regions.setdefault(name,set())
    regions['Tsinghua Shenzhen International Graduate School'].add('CN')
    names = {}
    for name in sorted(regions):
        label=key(name)
        if label in ('national university','university of science and technology','institute of technology','university of technology','university of science','research institute','university of applied sciences'):continue
        if len(label)>=8 or name in ('NVIDIA','KAIST','MIT','ETH Zurich','EPFL','AGIBOT'):
            names.setdefault(label,name)
    names.update({'mit lids':'Massachusetts Institute of Technology','safe ai':'Safe AI',
                  'focus ai':'Focus AI','synapx':'SynapX','baidu':'Baidu','nvidia':'NVIDIA'})
    def identify(text):
        text=' '+key(text)+' '
        hits=[k for k in names if ' '+k+' ' in text]
        candidates=[names[k] for k in hits if not any(k!=v and k in v for v in hits)]
        if len(candidates)==1:
            return candidates[0]
    return identify,regions

def parse(blocks,authors,version,lookup):
    identify,regions=lookup
    names=[key(a) for a in authors]
    if not names or '' in names or len(names)!=len(set(names)):
        return
    initials=[n[0]+' '+n.split()[-1] for n in names]
    linked=[set() for _ in names]
    # Read the lower corners independently of column reading order.
    head=[]
    lines=[]
    foot=[]
    for x,y,r,b,text in blocks:
        s=clean(text)
        if not s or s.startswith('arXiv:'):continue
        if y<285 and not re.match(r'Abstract\b|Introduction\b',s,re.I):
            head.append(s)
            lines.extend(clean(line) for line in text.splitlines())
        if b>465 and len(s)<1800:
            foot.append(s)
    header=' '.join(head)
    for block in foot:
        for sentence in re.split(r'(?<!\b[A-Z]\.)(?<=[.;])\s+',block):
            match=re.search(r'\b(?:is|are)\s+(?:affiliated\s+)?(?:with|at|from)\s+',sentence,re.I)
            if not match:continue
            subject=re.sub(r'^\d+\s*','',key(sentence[:match.start()]))
            if re.search(r'\b(?:funded|supported|grant|except|internship|previously)\b',subject):continue
            org=identify(sentence[match.end():])
            if not org:continue
            everyone=subject in ('the authors','all authors','all the authors','authors')
            for i,name in enumerate(names):
                short=initials[i]
                unique_short=initials.count(short)==1 and (' '+short+' ') in (' '+subject+' ')
                if everyone or unique_short or (' '+name+' ') in (' '+subject+' '):
                    linked[i].add(org)
    # Map superscript markers only when the author's full name precedes them.
    marks=defaultdict(set)
    for i,name in enumerate(names):
        pattern=r'(?<!\w)'+r'[\W_]*'.join(map(re.escape,name.split()))+r'[\s*†‡∗,]*([1-9]\d?(?:\s*,\s*[1-9]\d?)*)(?!\d)'
        m=re.search(pattern,header,re.I)
        if m:
            for n in re.findall(r'\d+',m[1]):marks[n].add(i)
    if marks:
        numbered=defaultdict(set)
        for block in head+foot:
            parts=re.split(r'(?<!\w)([1-9]\d?)\s*(?=[A-Z])',block)
            for n,desc in zip(parts[1::2],parts[2::2]):
                if n not in marks or len(desc)>400 or re.search(r'\b(grant|funded|support|internship|award)\b',desc,re.I):continue
                org=identify(desc)
                if org:numbered[n].add(org)
        for n,indices in marks.items():
            if len(numbered[n])==1:
                for i in indices:linked[i].update(numbered[n])
    # A standalone institution directly below an unnumbered byline.
    if not marks and not any(linked) and all((' '+n+' ') in (' '+key(header)+' ') for n in names):
        orgs=set()
        for line in lines:
            if not line or len(line)>150:continue
            label=re.split(r'[*∗†@]|https?://',line)[0].strip()
            org=identify(label)
            if org and key(org)==key(label):orgs.add(org)
        if len(orgs)==1 and not any(re.search(r'\b(?:are|is) with\b',line,re.I) for line in foot):
            for row in linked:row.update(orgs)
    result=rank(linked,'v'+str(version))
    if result:
        result['countries']=[next(iter(regions[o])) if len(regions[o])==1 else '' for o,_ in result['top']]
        attach_people(result,linked,[(name,'') for name in authors])
        result['pdf']=True
        return result

def page_blocks(pid):
    import pymupdf
    with urlopen('https://arxiv.org/pdf/'+pid,timeout=35) as response:
        raw=response.read(32*1024*1024+1)
    if len(raw)>32*1024*1024 or not raw.startswith(b'%PDF'):return []
    with pymupdf.open(stream=raw,filetype='pdf') as pdf:
        return [block[:5] for block in pdf[0].get_text('blocks')]

def update(limit=60):
    db=json.loads(Path('affiliations.json').read_bytes())
    papers=json.loads(Path('docs/papers.json').read_bytes())['papers']
    seen_file=Path('pdf-checked.json')
    seen=set(json.loads(seen_file.read_bytes())) if seen_file.exists() else set()
    latest={}
    for p in papers:
        if p['id'] not in db:
            latest[p['id']]=max(p['v'],latest.get(p['id'],0))
    todo={k+'v'+str(v):(k,v) for k,v in latest.items() if k+'v'+str(v) not in seen}
    # Rotate older records so unreadable files never block later ones.
    keys=list(todo)
    extra=keys[limit//2:]
    start=(int(time.time()//86400)*(limit//2))%max(1,len(extra))
    batch=keys[:limit//2]+(extra[start:]+extra[:start])[:limit-limit//2]
    if not batch:return
    lookup=catalog(db)
    query='https://export.arxiv.org/api/query?id_list='+','.join(batch)+'&max_results='+str(limit)
    with urlopen(query,timeout=40) as response:
        feed=ET.fromstring(response.read())
    for entry in feed.findall('{*}entry'):
        pid=entry.findtext('{*}id').split('/')[-1]
        if pid not in batch:continue
        authors=[a.findtext('{*}name') for a in entry.findall('{*}author')]
        k,v=todo[pid]
        time.sleep(3.2)
        try:
            blocks=page_blocks(pid)
            result=parse(blocks,authors,v,lookup)
            if result:db[k]=result
            if blocks:seen.add(pid)
        except Exception as exc:
            print('PDF unavailable',pid,type(exc).__name__)
    save(db)
    seen_file.write_text(json.dumps(sorted(seen))+'\n',encoding='utf8')
    print('PDFs checked:',len(seen),'papers with affiliations:',len(db))

if __name__=='__main__':
    update()
