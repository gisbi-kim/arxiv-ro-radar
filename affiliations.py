"""Rank institutions using paper-specific authorship links. No author profiles."""
from collections import Counter, defaultdict
from pathlib import Path
from datetime import date
from difflib import SequenceMatcher
from urllib.parse import urlencode
from urllib.request import urlopen
from urllib.error import URLError
import json, re, unicodedata, time

path = Path('affiliations.json')

def normalize(text):
    return ''.join(c for c in unicodedata.normalize('NFKD', text or '').casefold() if c.isalnum())

def rank(authors, source):
    counts = Counter()
    covered = 0
    for names in authors:
        names = {name for name in names if name and len(name) < 180 and not re.search(r'@|https?://|[<>\n]',name)}
        covered += bool(names)
        counts.update(names)
    if not counts:
        return None
    top = sorted(counts.items(),key=lambda pair:(-pair[1],pair[0].casefold(),pair[0]))[:5]
    return dict(top=top, covered=covered, total=len(authors), source=source)

def attach_people(row, affiliations, people):
    # Keep only public byline names and optional OpenAlex author identifiers.
    linked = [[] for _ in row['top']]
    for orgs, (name, aid) in zip(affiliations, people, strict=True):
        name = ' '.join((name or '').split())
        if not name or len(name)>110 or re.search(r'@|https?://|[<>]|www\.|slack\.com|xox[bp]-',name,re.I):
            continue
        aid = (aid or '').split('/')[-1]
        if not re.fullmatch(r'A[0-9]+',aid) or aid in ('A9999999999','A0000000000'):
            aid=''
        for i,(org,_) in enumerate(row['top']):
            if org in orgs:
                linked[i].append([name,aid])
    if any(linked):
        row['people']=linked

def openalex_people(row,work):
    authors=work['authorships']
    attach_people(row, [[i['display_name'] for i in a['institutions']] for a in authors],
                  [(a['author'].get('display_name') or a.get('raw_author_name'),a['author'].get('id')) for a in authors])

def index_titles(papers):
    titles = defaultdict(set)
    for p in papers:
        titles[p['id']].add(normalize(p['t']))
    return titles

def matches(batch, works, titles):
    # OpenAlex can merge a preprint with a journal or conference version.
    by_title = defaultdict(set)
    for pid in batch:
        for t in titles[pid]:
            by_title[t].add(pid)
    for w in works:
        title = normalize(w.get('title'))
        ids = by_title.get(title,set())
        doi = (w.get('doi') or '').lower().split('10.48550/arxiv.')[-1]
        if doi in ids or (doi in batch and len(title)>25 and any(
            SequenceMatcher(None,title,t).ratio()>=0.94 for t in titles[doi])):
            pid = doi
        elif len(ids)==1 and len(title)>20 and '10.48550/arxiv.' not in (w.get('doi') or '').lower():
            pid = next(iter(ids))
        else:
            continue
        source = w['id'].split('/')[-1]
        if not re.fullmatch('W[0-9]+',source):
            continue
        authors = [[i['display_name'] for i in a['institutions']] for a in w['authorships']]
        result = rank(authors,source)
        if result:
            locations=defaultdict(set)
            for author in w['authorships']:
                for inst in author['institutions']:
                    code=inst.get('country_code') or ''
                    if re.fullmatch('[A-Z]{2}',code):
                        locations[inst['display_name']].add(code)
            result['countries']=[' '.join(sorted(locations[name])) for name,_ in result['top']]
            openalex_people(result,w)
            yield pid,result

def save(db):
    text = '{\n'+',\n'.join(json.dumps(k)+':'+json.dumps(db[k],ensure_ascii=False,separators=(',',':')) for k in sorted(db))+'\n}\n'
    tmp = path.with_suffix('.tmp')
    tmp.write_text(text,encoding='utf8',newline='\n')
    tmp.replace(path)

def update():
    db = json.loads(path.read_text(encoding='utf8'))
    titles = index_titles(json.loads(Path('docs/papers.json').read_text(encoding='utf8'))['papers'])
    pending = [pid for pid in titles if pid not in db or db[pid]['covered']<db[pid]['total']]
    # Check recent papers first and cycle through older gaps.
    recent,older = pending[:400],pending[400:]
    if older:
        start = (date.today().toordinal()*600)%len(older)
        recent += (older[start:]+older[:start])[:600]
    for start in range(0,len(recent),100):
        batch = recent[start:start+100]
        q = urlencode(dict(filter='doi:'+'|'.join('10.48550/arxiv.'+k for k in batch),
                           per_page=100,select='id,doi,title,authorships'))
        try:
            with urlopen('https://api.openalex.org/works?'+q,timeout=20) as r:
                works = json.load(r)['results']
            for pid,result in matches(batch,works,titles):
                prev=db.get(pid)
                if not prev or result['covered']/result['total']>prev['covered']/prev['total']:
                    db[pid]=result
        except (URLError,TimeoutError,ValueError,KeyError) as err:
            print('::warning::Affiliation refresh incomplete',type(err).__name__)
            break
        time.sleep(0.3)
    save(db)
    print('Papers with institution data:',len(db))
if __name__=='__main__':
    update()
