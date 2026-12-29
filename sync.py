import re, json, html, datetime, urllib.request, sys
import xml.etree.ElementTree as ET
from pathlib import Path
from email.utils import parsedate_to_datetime

KST = datetime.timezone(datetime.timedelta(hours=9))
file = Path('docs/papers.json')
archive = json.loads(file.read_text(encoding='utf8')) if file.exists() else {'papers': []}
db = archive['papers']
seen = {(p['id'],p['v'],p['k']) for p in db}

def validate(p):
    assert set(p)=={'id','v','k','d','t','b'}
    assert type(p['v']) is int and p['v']>0
    datetime.date.fromisoformat(p['d'])
    assert re.fullmatch(r'\d{4}\.\d{4,5}',p['id']) and p['t']
    assert p['k'] in ('new','cross','replace','replace-cross')
    assert not re.search(r'slack\.com|zapier\.com|Message TS:|xox[bp]-|[\w.+-]+@[\w.-]+\.[^\W\d_]{2,}\b',str(p),re.I)

def add(p):
    for key in ('b','t'):
        p[key] = re.sub(r'[\w.+-]+@[\w.-]+\.[^\W\d_]{2,}\b', '[contact omitted]', ' '.join(html.unescape(p[key]).split()))
    validate(p)
    key = p['id'],p['v'],p['k']
    if key not in seen:
        db.append(p)
        seen.add(key)

def parse(xml):
    ch = ET.fromstring(xml).find('channel')
    assert 'cs.RO' in ch.findtext('title')
    day = parsedate_to_datetime(ch.findtext('pubDate')).astimezone(KST).date().isoformat()
    for item in ch.findall('item'):
        raw = item.findtext('description').strip()
        m = re.match(r'arXiv:(\d{4}\.\d+)(?:v(\d+))?\s+Announce Type:\s*(\S+)\s+Abstract:\s*(.*)',raw,re.S)
        if not m:
            raise ValueError('Unexpected RSS description format')
        pid,v,k,b = m.groups()
        add(dict(id=pid,v=int(v or 1),k=k,b=b,t=item.findtext('title'),d=day))
    return day

if __name__ == '__main__':
    before = len(db)
    try:
        with urllib.request.urlopen('https://rss.arxiv.org/rss/cs.RO',timeout=60) as r:
            feed = parse(r.read())
    except (OSError, ValueError, ET.ParseError, AssertionError) as error:
        print('::warning::RSS unavailable. Using arXiv listings:', type(error).__name__)
        feed = archive['feed']
    from reconcile import recover
    for paper in recover('cs.RO', db, len(db) > before):
        add(paper)
    papers = sorted(db,key=lambda p:(p['d'],p['id'],p['v']),reverse=True)
    assert len(papers)>=39147
    for p in papers:
        validate(p)
    print(len(papers),papers[-1]['d'],papers[0]['d'],feed)
    meta = dict(checked=datetime.datetime.now(KST).isoformat(timespec='minutes'),feed=feed)
    with file.open('w',encoding='utf8',newline='\n') as out:
        out.write(json.dumps(meta)[:-1]+', "papers":[\n')
        out.write(',\n'.join(json.dumps(p,ensure_ascii=False,separators=(',',':')) for p in papers))
        out.write('\n]}\n')
