"""Reconcile arXiv's rolling listings with the archive. Dates are listing dates."""
from datetime import datetime
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET
from bs4 import BeautifulSoup
import time


def get(url):
    for i in range(4):
        time.sleep(3.2 * (2**i))
        try:
            with urlopen(Request(url, headers={'User-Agent':'Radar/1.1 (https://github.com/gisbi-kim)'}),timeout=60) as r:
                return r.read()
        except OSError:
            if i == 3:
                raise


def reconcile(category, rows):
    base = 'https://arxiv.org/list/' + category
    have = {(p['id'],p['v']) for p in rows}
    revised = {(p['id'],p['d']) for p in rows if p['v'] > 1}
    pending = {}
    page = BeautifulSoup(get(base+'/recent?show=2000'), 'html.parser')
    count = 0
    for node in page.select('h3,dt'):
        if node.name == 'h3':
            day = datetime.strptime(node.get_text(strip=True).split(' (')[0].strip(), '%a, %d %b %Y').date().isoformat()
            continue
        pid = node.select_one('a[title="Abstract"]')['id']
        count += 1
        if (pid,1) not in have:
            pending[pid+'v1'] = (day, 'cross' if 'cross-list' in node.text else 'new')
    if not count:
        raise ValueError('Empty recent list')
    latest = BeautifulSoup(get(base+'/new'), 'html.parser')
    date = datetime.strptime(latest.select_one('h3').get_text(strip=True).split('for ')[1],'%A, %d %B %Y').date().isoformat()
    # A revision can also appear in RSS. Only fetch metadata once per listing.
    for dt in latest.select('dt'):
        pid = dt.select_one('a[title="Abstract"]')['id']
        if '(replaced)' in dt.text:
            if (pid,date) in revised:
                continue
            primary = dt.find_next_sibling('dd').select_one('.primary-subject').text
            pending[pid] = (date, 'replace' if '('+category+')' in primary else 'replace-cross')
        elif (pid,1) not in have:
            pending[pid+'v1'] = (date, 'cross' if 'cross-list' in dt.text else 'new')
    print(category, count, 'checked, fetching',len(pending),flush=True)
    result = []
    keys = list(pending)
    for i in range(0,len(keys),60):
        batch = keys[i:i+60]
        xml = get('https://export.arxiv.org/api/query?max_results=60&id_list='+','.join(batch))
        got = set()
        for entry in ET.fromstring(xml).findall('{*}entry'):
            full = entry.findtext('{*}id').split('/')[-1]
            pid, v = full.split('v')
            key = full if full in batch else pid
            day, kind = pending[key]
            got.add(key)
            if (pid,int(v)) in have:
                continue
            if kind.startswith('replace') != (int(v)>1):
                raise ValueError(full)
            result.append(dict(id=pid,d=day,t=entry.findtext('{*}title'),v=int(v),k=kind,b=entry.findtext('{*}summary')))
        if set(batch)-got:
            raise ValueError('Missing Atom results '+str(set(batch)-got))
        print(i+len(batch),flush=True)
    return result


def recover(category, rows, rss_has_updates):
    try:
        return reconcile(category, rows)
    except Exception as error:
        if not rss_has_updates:
            raise
        print('::warning::Listing check failed. Saving RSS updates and retrying on the next run:', type(error).__name__)
        return []
