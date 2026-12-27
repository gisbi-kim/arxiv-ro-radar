"""Rank institutions using paper-specific authorship links. No author profiles."""
from collections import Counter, defaultdict
from pathlib import Path
from datetime import date
from difflib import SequenceMatcher
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
import argparse, json, re, unicodedata, time

path = Path('affiliations.json')

COUNTRY_ALIASES = {
    'china': 'CN', 'p r china': 'CN', 'pr china': 'CN', 'peoples republic of china': 'CN',
    'people s republic of china': 'CN', 'mainland china': 'CN',
    'hong kong': 'HK', 'hong kong sar': 'HK', 'macao': 'MO', 'macau': 'MO', 'taiwan': 'TW',
    'usa': 'US', 'u s a': 'US', 'united states': 'US', 'united states of america': 'US',
    'korea': 'KR', 'south korea': 'KR', 'republic of korea': 'KR',
    'japan': 'JP', 'germany': 'DE', 'france': 'FR', 'switzerland': 'CH',
    'singapore': 'SG', 'canada': 'CA', 'india': 'IN', 'italy': 'IT', 'australia': 'AU',
    'netherlands': 'NL', 'the netherlands': 'NL', 'israel': 'IL', 'spain': 'ES',
    'sweden': 'SE', 'finland': 'FI', 'norway': 'NO', 'denmark': 'DK', 'belgium': 'BE',
    'austria': 'AT', 'poland': 'PL', 'brazil': 'BR', 'mexico': 'MX', 'ireland': 'IE',
    'portugal': 'PT', 'czech republic': 'CZ', 'czechia': 'CZ', 'saudi arabia': 'SA',
    'united arab emirates': 'AE', 'uae': 'AE', 'russia': 'RU', 'russian federation': 'RU',
    'turkey': 'TR', 'turkiye': 'TR', 'vietnam': 'VN', 'thailand': 'TH', 'pakistan': 'PK',
    'iran': 'IR', 'egypt': 'EG', 'south africa': 'ZA', 'new zealand': 'NZ',
    'greece': 'GR', 'hungary': 'HU', 'romania': 'RO', 'malaysia': 'MY', 'indonesia': 'ID',
    'philippines': 'PH', 'qatar': 'QA', 'jordan': 'JO', 'chile': 'CL', 'colombia': 'CO',
    'argentina': 'AR', 'ukraine': 'UA', 'luxembourg': 'LU', 'iceland': 'IS', 'estonia': 'EE',
    'uk': 'GB', 'u k': 'GB', 'united kingdom': 'GB', 'great britain': 'GB',
    'england': 'GB', 'scotland': 'GB', 'wales': 'GB', 'northern ireland': 'GB',
}

CURATED_ORGS = {
    'World Labs': 'US',
    'KlingAI Research': 'CN',
    'Google DeepMind': 'GB',
    'Meta (United States)': 'US',
    'ByteDance (China)': 'CN',
    'ByteDance Seed': 'CN',
    'NVIDIA': 'US',
    'KAIST': 'KR',
    'Korea Advanced Institute of Science and Technology': 'KR',
    'ETH Zurich': 'CH',
    'EPFL': 'CH',
    'Shanghai AI Laboratory': 'CN',
    'Max Planck Institute for Intelligent Systems': 'DE',
    'ELLIS Institute Tübingen': 'DE',
    'Hong Kong University of Science and Technology (Guangzhou)': 'CN',
    'Microsoft Research': 'US',
    'Amazon': 'US',
    'Apple': 'US',
    'Tencent': 'CN',
    'Alibaba Group': 'CN',
    'Baidu': 'CN',
    'Huawei': 'CN',
    'Woven by Toyota': 'JP',
    'Toyota Research Institute': 'US',
    'Xiaomi Corporation': 'CN',
    'Actibot Intelligence': 'CN',
    'LinkerBot Evolabs': 'CN',
    'Beijing Zhongguancun Academy': 'CN',
    'Tsinghua Shenzhen International Graduate School': 'CN',
    'Mitsubishi Electric Research Laboratories': 'US',
}

GENERIC_ORG_KEYS = {
    'national university', 'university of science and technology', 'institute of technology',
    'university of technology', 'university of science', 'research institute',
    'university of applied sciences', 'university', 'institute', 'laboratories', 'laboratory',
    'lab', 'labs', 'research', 'research center', 'research centre', 'center', 'centre',
    'independent researcher', 'independent', 'none', 'inc', 'ltd', 'corp', 'llc', 'company',
    'group', 'team', 'department', 'school', 'college', 'faculty', 'academy', 'foundation',
    'hospital', 'medical center', 'author', 'authors', 'equal contribution',
    'corresponding author', 'intern', 'student', 'phd', 'msc', 'ieee', 'acm',
    'computer science', 'electrical engineering', 'artificial intelligence', 'machine learning',
    'robotics', 'computer vision', 'engineering', 'science', 'technology', 'software',
    'hardware', 'ai', 'ml', 'cv', 'r d', 'r d center', 'r d centre', 'research development',
    'open research', 'research lab', 'ai lab', 'ai research',
}

ORG_SIGNAL_RE = re.compile(
    r'\b(?:univ|university|institute|inst|college|school|polytechnic|laboratory|laboratories|'
    r'labs?|research|academy|center|centre|hospital|clinic|foundation|corp|corporation|'
    r'inc|ltd|pvt|gmbh|ag|s\.r\.l|robotics|technologies|technology|ai|labs|google|meta|'
    r'nvidia|microsoft|amazon|apple|bytedance|tencent|alibaba|baidu|huawei|toyota|fujitsu|'
    r'hitachi|sony|bosch|siemens|samsung|lg|qualcomm|intel|amd|ibm|adobe|deepseek|kling|'
    r'xiaomi|zhipu|minimax|sensetime|megvii|dji|unitree|agibot|waymo|zoox|aurora|tesla)\b',
    re.I,
)

UNSAFE_TEXT_RE = re.compile(
    r'@|https?://|www\.|slack\.com|zapier\.com|xox[baprs]-|message ts:|github_pat_|gh[pours]_|[<>\n]',
    re.I,
)

def normalize(text):
    return ''.join(c for c in unicodedata.normalize('NFKD', text or '').casefold() if c.isalnum())

def norm_words(text):
    s = unicodedata.normalize('NFKC', text or '')
    s = re.sub(r'(?<=[a-z])-\s+(?=[a-z])', '', s)
    return re.sub(r'[^\w]+', ' ', s.casefold()).strip()

def infer_country(text):
    padded = ' ' + norm_words(text) + ' '
    # Check from right-most mention so "University of X, Beijing, China" picks China.
    best_pos, best_code = -1, ''
    for name, code in COUNTRY_ALIASES.items():
        if len(name) <= 2 and not re.search(r'\b' + re.escape(name.upper()) + r'\b', text or ''):
            continue
        needle = ' ' + name + ' '
        pos = padded.rfind(needle)
        if pos > best_pos:
            best_pos, best_code = pos, code
    return best_code

def build_raw_lookup(db):
    regions = defaultdict(set)
    for row in db.values():
        for (name, _), codes in zip(row.get('top', []), row.get('countries', [])):
            for c in codes.split():
                if re.fullmatch(r'[A-Z]{2}', c):
                    regions[name].add(c)
    for name, code in CURATED_ORGS.items():
        if code:
            regions[name].add(code)
    by_first = defaultdict(list)
    seen_keys = set()
    for name in sorted(regions):
        k = norm_words(name)
        if not k or k in GENERIC_ORG_KEYS or k in seen_keys:
            continue
        if len(k) < 6 and name not in ('NVIDIA', 'KAIST', 'MIT', 'EPFL', 'AGIBOT', 'INRIA', 'CNRS', 'META', 'CMU', 'NTU', 'NUS', 'SNU', 'HKU', 'UCL'):
            continue
        seen_keys.add(k)
        tokens = k.split()
        by_first[tokens[0]].append((tokens, name))
    for tok in by_first:
        by_first[tok].sort(key=lambda pair: -len(pair[0]))
    return by_first, regions

def match_known_orgs(text, lookup):
    by_first, regions = lookup
    tokens = norm_words(text).split()
    hits = []
    i = 0
    n = len(tokens)
    while i < n:
        matched = None
        for pat, name in by_first.get(tokens[i], ()):
            m = len(pat)
            if i + m <= n and tokens[i:i + m] == pat:
                matched = (name, m)
                break
        if matched:
            name, m = matched
            cc = next(iter(regions[name])) if len(regions[name]) == 1 else ''
            hits.append((name, cc))
            i += m
        else:
            i += 1
    return hits

def clean_raw_org(raw):
    s = unicodedata.normalize('NFKC', raw or '')
    s = re.sub(r'\S+@\S+', ' ', s)
    s = re.sub(r'https?://\S+', ' ', s)
    s = re.sub(r'[\[\]{}]', ' ', s)
    s = re.sub(r'\b(?:e-?mail|correspondence|corresponding author|equal contribution)\s*:?.*$', '', s, flags=re.I)
    s = re.sub(r'\b(?:supported|funded|grant|award)\s+by\b.*$', '', s, flags=re.I)
    s = ' '.join(s.split()).strip(' ,;:.()-–—*&†‡∗#0123456789')
    if not s or UNSAFE_TEXT_RE.search(s):
        return ''
    parts = [p.strip(' ,;:.()-–—*&†‡∗#') for p in re.split(r'[;|]|\s*,\s*', s)]
    parts = [p for p in parts if p]
    country = infer_country(s)
    # Remove trailing pure country / postcode / city-like tokens.
    kept = []
    for p in parts:
        pk = norm_words(p)
        if not pk or pk in COUNTRY_ALIASES or re.fullmatch(r'[\d\s-]+', p):
            continue
        if re.fullmatch(r'[A-Za-z]+\s+\d{4,6}', p) or re.fullmatch(r'\d{4,6}\s+[A-Za-z]+', p):
            continue
        if pk in GENERIC_ORG_KEYS:
            continue
        if re.match(r'^(?:department|dept|school|college|faculty|division|graduate school|key laboratory|state key laboratory)\s+of\b', p, re.I):
            continue
        if re.match(r'^(?:independent researcher|affiliation)\b', p, re.I):
            continue
        kept.append(p)
    if not kept:
        return ''
    # Prefer segments with clear institutional signal; reject truncated lowercase fragments.
    picked = ''
    for p in kept:
        if len(p) >= 4 and len(p) <= 90 and ORG_SIGNAL_RE.search(p) and not p[0].islower():
            picked = p
            break
    if not picked:
        return ''
    pk = norm_words(picked)
    if pk in GENERIC_ORG_KEYS or pk in COUNTRY_ALIASES:
        return ''
    if not re.search(r'[A-Z]', picked) or UNSAFE_TEXT_RE.search(picked):
        return ''
    # Avoid unbalanced parentheses from clipped OCR fragments.
    if picked.count('(') != picked.count(')'):
        picked = re.sub(r'[()]', '', picked).strip()
    if len(picked) < 4 or len(picked) > 90:
        return ''
    return picked, country

def raw_institutions(author, lookup):
    results = []
    seen = set()
    for raw in author.get('raw_affiliation_strings') or []:
        if not raw or len(raw) > 300:
            continue
        hits = match_known_orgs(raw, lookup)
        if hits:
            fallback_cc = infer_country(raw)
            for name, cc in hits:
                if name not in seen and not UNSAFE_TEXT_RE.search(name):
                    seen.add(name)
                    results.append((name, cc or fallback_cc))
        else:
            cleaned = clean_raw_org(raw)
            if cleaned:
                name, cc = cleaned
                if name not in seen:
                    seen.add(name)
                    results.append((name, cc))
    return results

def rank(authors, source):
    counts = Counter()
    covered = 0
    for names in authors:
        names = {name for name in names if name and len(name) < 180 and not UNSAFE_TEXT_RE.search(name)}
        covered += bool(names)
        counts.update(names)
    if not counts:
        return None
    top = sorted(counts.items(), key=lambda pair: (-pair[1], pair[0].casefold(), pair[0]))[:5]
    return dict(top=top, covered=covered, total=len(authors), source=source)

def attach_people(row, affiliations, people):
    # Keep only public byline names and optional OpenAlex author identifiers.
    linked = [[] for _ in row['top']]
    for orgs, (name, aid) in zip(affiliations, people, strict=True):
        name = ' '.join((name or '').split())
        if not name or len(name) > 110 or UNSAFE_TEXT_RE.search(name):
            continue
        aid = (aid or '').split('/')[-1]
        if not re.fullmatch(r'A[0-9]+', aid) or aid in ('A9999999999', 'A0000000000'):
            aid = ''
        for i, (org, _) in enumerate(row['top']):
            if org in orgs:
                linked[i].append([name, aid])
    if any(linked):
        row['people'] = linked

def openalex_people(row, work, resolved_orgs=None):
    authors = work['authorships']
    affs = resolved_orgs if resolved_orgs is not None else [[i['display_name'] for i in a['institutions']] for a in authors]
    attach_people(row, affs,
                  [(a['author'].get('display_name') or a.get('raw_author_name'), a['author'].get('id')) for a in authors])

def index_titles(papers):
    titles = defaultdict(set)
    for p in papers:
        titles[p['id']].add(normalize(p['t']))
    return titles

def matches(batch, works, titles, lookup=None):
    # OpenAlex can merge a preprint with a journal or conference version.
    by_title = defaultdict(set)
    for pid in batch:
        for t in titles[pid]:
            by_title[t].add(pid)
    for w in works:
        title = normalize(w.get('title'))
        ids = by_title.get(title, set())
        doi = (w.get('doi') or '').lower().split('10.48550/arxiv.')[-1]
        if doi in ids or (doi in batch and len(title) > 25 and any(
            SequenceMatcher(None, title, t).ratio() >= 0.94 for t in titles[doi])):
            pid = doi
        elif len(ids) == 1 and len(title) > 20 and '10.48550/arxiv.' not in (w.get('doi') or '').lower():
            pid = next(iter(ids))
        else:
            continue
        source = w['id'].split('/')[-1]
        if not re.fullmatch('W[0-9]+', source):
            continue
        authors = []
        locations = defaultdict(set)
        for a in w['authorships']:
            if a.get('institutions'):
                names = [i['display_name'] for i in a['institutions']]
                for inst in a['institutions']:
                    code = inst.get('country_code') or ''
                    if re.fullmatch('[A-Z]{2}', code):
                        locations[inst['display_name']].add(code)
            elif lookup and a.get('raw_affiliation_strings'):
                pairs = raw_institutions(a, lookup)
                names = [name for name, _ in pairs]
                for name, code in pairs:
                    if re.fullmatch('[A-Z]{2}', code):
                        locations[name].add(code)
            else:
                names = []
            authors.append(names)
        result = rank(authors, source)
        if result:
            result['countries'] = [' '.join(sorted(locations[name])) for name, _ in result['top']]
            openalex_people(result, w, resolved_orgs=authors)
            yield pid, result

def save(db):
    text = '{\n' + ',\n'.join(json.dumps(k) + ':' + json.dumps(db[k], ensure_ascii=False, separators=(',', ':')) for k in sorted(db)) + '\n}\n'
    tmp = path.with_suffix('.tmp')
    tmp.write_text(text, encoding='utf8', newline='\n')
    tmp.replace(path)

def fetch_works(batch):
    q = urlencode(dict(filter='doi:' + '|'.join('10.48550/arxiv.' + k for k in batch),
                       per_page=100, select='id,doi,title,authorships'))
    url = 'https://api.openalex.org/works?' + q
    req = Request(url, headers={'User-Agent': 'arxiv-ro-radar/1.0 (https://github.com/gisbi-kim/arxiv-ro-radar)'})
    for attempt in range(2):
        try:
            with urlopen(req, timeout=25) as r:
                return json.load(r)['results']
        except HTTPError as err:
            if err.code in (429, 500, 502, 503, 504) and attempt == 0:
                time.sleep(2.0)
                continue
            raise

def update(scan_all=False):
    db = json.loads(path.read_text(encoding='utf8'))
    lookup = build_raw_lookup(db)
    titles = index_titles(json.loads(Path('docs/papers.json').read_text(encoding='utf8'))['papers'])
    pending = [pid for pid in titles if pid not in db or db[pid]['covered'] < db[pid]['total']]
    if scan_all:
        # Check completely missing papers first, then partial ones.
        missing = [pid for pid in pending if pid not in db]
        partial = [pid for pid in pending if pid in db]
        targets = missing + partial
        delay = 0.2
    else:
        # Check recent papers first and cycle through older gaps.
        recent, older = pending[:800], pending[800:]
        if older:
            start = (date.today().toordinal() * 1200) % len(older)
            recent += (older[start:] + older[:start])[:1200]
        targets = recent
        delay = 0.25
    before = len(db)
    upgraded = 0
    for idx, start in enumerate(range(0, len(targets), 100)):
        batch = targets[start:start + 100]
        try:
            works = fetch_works(batch)
            for pid, result in matches(batch, works, titles, lookup=lookup):
                prev = db.get(pid)
                if not prev or result['covered'] / result['total'] > prev['covered'] / prev['total']:
                    if prev:
                        upgraded += 1
                    db[pid] = result
        except (URLError, TimeoutError, ValueError, KeyError) as err:
            print('::warning::Affiliation refresh incomplete', type(err).__name__, 'at batch', idx)
            break
        if scan_all and idx > 0 and idx % 15 == 0:
            save(db)
            print(f'  progress {start + len(batch)}/{len(targets)} (new +{len(db) - before}, upgraded {upgraded})')
        time.sleep(delay)
    save(db)
    print(f'Papers with institution data: {len(db)} (new +{len(db) - before}, upgraded {upgraded})')

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--all', action='store_true', help='Scan all missing and partial papers')
    args = parser.parse_args()
    update(scan_all=args.all)
