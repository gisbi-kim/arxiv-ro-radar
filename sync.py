import re, json, html, datetime, urllib.request, sys
import xml.etree.ElementTree as ET
from pathlib import Path
from email.utils import parsedate_to_datetime

KST = datetime.timezone(datetime.timedelta(hours=9))
file = Path('docs/papers.json')
db = json.loads(file.read_text(encoding='utf8'))['papers'] if file.exists() else []
index = {p['id']:p for p in db}

def add(p):
    for key in ('b','t'):
        p[key] = ' '.join(html.unescape(p[key]).split())
    assert re.fullmatch(r'\d{4}\.\d{4,5}',p['id']) and p['t']
    assert p['k'] in ('new','cross','replace','replace-cross')
    assert not re.search(r'slack\.com|Message TS:|xox[bp]-|[\w.-]+@[\w.-]+\.',str(p),re.I)
    if p['id'] not in index or index[p['id']]['v'] < p['v']:
        index[p['id']] = p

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
        add(dict(id=pid,v=int(v or 1),k=k,b=b[:500]+('…' if len(b)>500 else ''),t=item.findtext('title'),d=day))
    return day

if __name__ == '__main__':
    if '--seed' in sys.argv:
        for path in Path('..').glob('s[0-9]*.json'):
            for p in json.loads(path.read_text(encoding='utf-8-sig')):
                add(p)
    with urllib.request.urlopen('https://rss.arxiv.org/rss/cs.RO',timeout=60) as r:
        feed = parse(r.read())
    papers = sorted(index.values(),key=lambda p:(p['d'],p['id']),reverse=True)
    assert papers
    print(len(papers),papers[-1]['d'],papers[0]['d'],feed)
    file.write_text(json.dumps(dict(checked=datetime.datetime.now(KST).isoformat(timespec='minutes'),feed=feed,papers=papers),ensure_ascii=False,indent=1)+'\n',encoding='utf8')
