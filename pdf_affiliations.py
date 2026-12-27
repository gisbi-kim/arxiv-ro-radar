"""arXiv HTML & first-page PDF affiliation fallback for missing records."""
from collections import defaultdict
from html import unescape
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import argparse, json, re, time, unicodedata
import xml.etree.ElementTree as ET
from affiliations import rank, save, attach_people, UNSAFE_TEXT_RE

EMAIL_DOMAINS = {
    'stanford.edu': ('Stanford University', 'US'),
    'mit.edu': ('Massachusetts Institute of Technology', 'US'),
    'berkeley.edu': ('University of California, Berkeley', 'US'),
    'cmu.edu': ('Carnegie Mellon University', 'US'),
    'cs.cmu.edu': ('Carnegie Mellon University', 'US'),
    'ri.cmu.edu': ('Carnegie Mellon University', 'US'),
    'gatech.edu': ('Georgia Institute of Technology', 'US'),
    'ucla.edu': ('University of California, Los Angeles', 'US'),
    'ucsd.edu': ('University of California, San Diego', 'US'),
    'illinois.edu': ('University of Illinois Urbana-Champaign', 'US'),
    'utexas.edu': ('The University of Texas at Austin', 'US'),
    'washington.edu': ('University of Washington', 'US'),
    'umich.edu': ('University of Michigan', 'US'),
    'cornell.edu': ('Cornell University', 'US'),
    'princeton.edu': ('Princeton University', 'US'),
    'harvard.edu': ('Harvard University', 'US'),
    'columbia.edu': ('Columbia University', 'US'),
    'caltech.edu': ('California Institute of Technology', 'US'),
    'upenn.edu': ('University of Pennsylvania', 'US'),
    'nyu.edu': ('New York University', 'US'),
    'jhu.edu': ('Johns Hopkins University', 'US'),
    'ethz.ch': ('ETH Zurich', 'CH'),
    'epfl.ch': ('EPFL', 'CH'),
    'tsinghua.edu.cn': ('Tsinghua University', 'CN'),
    'mails.tsinghua.edu.cn': ('Tsinghua University', 'CN'),
    'sz.tsinghua.edu.cn': ('Tsinghua Shenzhen International Graduate School', 'CN'),
    'pku.edu.cn': ('Peking University', 'CN'),
    'stu.pku.edu.cn': ('Peking University', 'CN'),
    'sjtu.edu.cn': ('Shanghai Jiao Tong University', 'CN'),
    'zju.edu.cn': ('Zhejiang University', 'CN'),
    'ustc.edu.cn': ('University of Science and Technology of China', 'CN'),
    'mail.ustc.edu.cn': ('University of Science and Technology of China', 'CN'),
    'fudan.edu.cn': ('Fudan University', 'CN'),
    'nju.edu.cn': ('Nanjing University', 'CN'),
    'smail.nju.edu.cn': ('Nanjing University', 'CN'),
    'hust.edu.cn': ('Huazhong University of Science and Technology', 'CN'),
    'whu.edu.cn': ('Wuhan University', 'CN'),
    'scut.edu.cn': ('South China University of Technology', 'CN'),
    'buaa.edu.cn': ('Beihang University', 'CN'),
    'bit.edu.cn': ('Beijing Institute of Technology', 'CN'),
    'hit.edu.cn': ('Harbin Institute of Technology', 'CN'),
    'tongji.edu.cn': ('Tongji University', 'CN'),
    'seu.edu.cn': ('Southeast University', 'CN'),
    'sysu.edu.cn': ('Sun Yat-sen University', 'CN'),
    'cuhk.edu.hk': ('Chinese University of Hong Kong', 'HK'),
    'hku.hk': ('University of Hong Kong', 'HK'),
    'connect.hku.hk': ('University of Hong Kong', 'HK'),
    'hkust.edu.hk': ('Hong Kong University of Science and Technology', 'HK'),
    'connect.ust.hk': ('Hong Kong University of Science and Technology', 'HK'),
    'hkust-gz.edu.cn': ('Hong Kong University of Science and Technology (Guangzhou)', 'CN'),
    'polyu.edu.hk': ('Hong Kong Polytechnic University', 'HK'),
    'cityu.edu.hk': ('City University of Hong Kong', 'HK'),
    'kaist.ac.kr': ('Korea Advanced Institute of Science and Technology', 'KR'),
    'snu.ac.kr': ('Seoul National University', 'KR'),
    'postech.ac.kr': ('Pohang University of Science and Technology', 'KR'),
    'yonsei.ac.kr': ('Yonsei University', 'KR'),
    'korea.ac.kr': ('Korea University', 'KR'),
    'unist.ac.kr': ('Ulsan National Institute of Science and Technology', 'KR'),
    'dgist.ac.kr': ('Daegu Gyeongbuk Institute of Science and Technology', 'KR'),
    'gist.ac.kr': ('Gwangju Institute of Science and Technology', 'KR'),
    'skku.edu': ('Sungkyunkwan University', 'KR'),
    'ox.ac.uk': ('University of Oxford', 'GB'),
    'cam.ac.uk': ('University of Cambridge', 'GB'),
    'imperial.ac.uk': ('Imperial College London', 'GB'),
    'ucl.ac.uk': ('University College London', 'GB'),
    'ed.ac.uk': ('University of Edinburgh', 'GB'),
    'tum.de': ('Technical University of Munich', 'DE'),
    'tuebingen.mpg.de': ('Max Planck Institute for Intelligent Systems', 'DE'),
    'mpg.de': ('Max Planck Society', 'DE'),
    'uni-tuebingen.de': ('University of Tübingen', 'DE'),
    'rwth-aachen.de': ('RWTH Aachen University', 'DE'),
    'kit.edu': ('Karlsruhe Institute of Technology', 'DE'),
    'inria.fr': ('French Institute for Research in Computer Science and Automation', 'FR'),
    'u-tokyo.ac.jp': ('The University of Tokyo', 'JP'),
    'kyoto-u.ac.jp': ('Kyoto University', 'JP'),
    'titech.ac.jp': ('Tokyo Institute of Technology', 'JP'),
    'nus.edu.sg': ('National University of Singapore', 'SG'),
    'u.nus.edu': ('National University of Singapore', 'SG'),
    'ntu.edu.sg': ('Nanyang Technological University', 'SG'),
    'e.ntu.edu.sg': ('Nanyang Technological University', 'SG'),
    'utoronto.ca': ('University of Toronto', 'CA'),
    'uwaterloo.ca': ('University of Waterloo', 'CA'),
    'ubc.ca': ('University of British Columbia', 'CA'),
    'mcgill.ca': ('McGill University', 'CA'),
    'ntu.edu.tw': ('National Taiwan University', 'TW'),
    'iitb.ac.in': ('Indian Institute of Technology Bombay', 'IN'),
    'iitd.ac.in': ('Indian Institute of Technology Delhi', 'IN'),
    'iisc.ac.in': ('Indian Institute of Science', 'IN'),
    'tudelft.nl': ('Delft University of Technology', 'NL'),
    'nvidia.com': ('NVIDIA', 'US'),
    'google.com': ('Google (United States)', 'US'),
    'deepmind.com': ('Google DeepMind', 'GB'),
    'meta.com': ('Meta (United States)', 'US'),
    'microsoft.com': ('Microsoft (United States)', 'US'),
    'amazon.com': ('Amazon (United States)', 'US'),
    'apple.com': ('Apple (United States)', 'US'),
    'bytedance.com': ('ByteDance (China)', 'CN'),
    'alibaba-inc.com': ('Alibaba Group (China)', 'CN'),
    'tencent.com': ('Tencent (China)', 'CN'),
    'huawei.com': ('Huawei Technologies (China)', 'CN'),
    'xiaomi.com': ('Xiaomi Corporation', 'CN'),
    'baidu.com': ('Baidu (China)', 'CN'),
    'toyota.com': ('Toyota Motor Corporation (Japan)', 'JP'),
    'tri.global': ('Toyota Research Institute', 'US'),
    'woven-planet.global': ('Woven by Toyota', 'JP'),
    'woven.toyota': ('Woven by Toyota', 'JP'),
    'bosch.com': ('Robert Bosch GmbH', 'DE'),
    'samsung.com': ('Samsung (South Korea)', 'KR'),
    'adobe.com': ('Adobe Systems (United States)', 'US'),
    'qualcomm.com': ('Qualcomm (United States)', 'US'),
    'ibm.com': ('IBM (United States)', 'US'),
}

ALIAS_ORGS = [
    ('mit lids', 'Massachusetts Institute of Technology', 'US'),
    ('mit csail', 'Massachusetts Institute of Technology', 'US'),
    ('uc berkeley', 'University of California, Berkeley', 'US'),
    ('ucla', 'University of California, Los Angeles', 'US'),
    ('ucsd', 'University of California, San Diego', 'US'),
    ('uc san diego', 'University of California, San Diego', 'US'),
    ('uiuc', 'University of Illinois Urbana-Champaign', 'US'),
    ('ut austin', 'The University of Texas at Austin', 'US'),
    ('cmu', 'Carnegie Mellon University', 'US'),
    ('georgia tech', 'Georgia Institute of Technology', 'US'),
    ('hkust gz', 'Hong Kong University of Science and Technology (Guangzhou)', 'CN'),
    ('hong kong university of science and technology guangzhou', 'Hong Kong University of Science and Technology (Guangzhou)', 'CN'),
    ('the hong kong university of science and technology guangzhou', 'Hong Kong University of Science and Technology (Guangzhou)', 'CN'),
    ('hkust', 'Hong Kong University of Science and Technology', 'HK'),
    ('the hong kong university of science and technology', 'Hong Kong University of Science and Technology', 'HK'),
    ('sjtu', 'Shanghai Jiao Tong University', 'CN'),
    ('ntu', 'Nanyang Technological University', 'SG'),
    ('nus', 'National University of Singapore', 'SG'),
    ('snu', 'Seoul National University', 'KR'),
    ('postech', 'Pohang University of Science and Technology', 'KR'),
    ('kaist', 'Korea Advanced Institute of Science and Technology', 'KR'),
    ('eth', 'ETH Zurich', 'CH'),
    ('eth zurich', 'ETH Zurich', 'CH'),
    ('eth zürich', 'ETH Zurich', 'CH'),
    ('epfl', 'EPFL', 'CH'),
    ('tu munich', 'Technical University of Munich', 'DE'),
    ('tum', 'Technical University of Munich', 'DE'),
    ('shanghai ai lab', 'Shanghai AI Laboratory', 'CN'),
    ('shanghai ai laboratory', 'Shanghai AI Laboratory', 'CN'),
    ('google deepmind', 'Google DeepMind', 'GB'),
    ('meta fair', 'Meta (United States)', 'US'),
    ('bytedance seed', 'ByteDance (China)', 'CN'),
    ('bytedance', 'ByteDance (China)', 'CN'),
    ('world labs', 'World Labs', 'US'),
    ('klingai research', 'KlingAI Research', 'CN'),
    ('max planck institute for intelligent systems', 'Max Planck Institute for Intelligent Systems', 'DE'),
    ('ellis institute tubingen', 'ELLIS Institute Tübingen', 'DE'),
    ('ellis institute tübingen', 'ELLIS Institute Tübingen', 'DE'),
    ('tubingen ai center', 'Tübingen AI Center', 'DE'),
    ('tübingen ai center', 'Tübingen AI Center', 'DE'),
    ('safe ai', 'Safe AI', ''),
    ('focus ai', 'Focus AI', ''),
    ('synapx', 'SynapX', ''),
    ('baidu', 'Baidu (China)', 'CN'),
    ('nvidia', 'NVIDIA', 'US'),
    ('nvidia research', 'NVIDIA', 'US'),
    ('toyota research institute', 'Toyota Research Institute', 'US'),
    ('woven by toyota', 'Woven by Toyota', 'JP'),
    ('tsinghua shenzhen international graduate school', 'Tsinghua Shenzhen International Graduate School', 'CN'),
]

GENERIC_KEYS = {
    'national university', 'university of science and technology', 'institute of technology',
    'university of technology', 'university of science', 'research institute',
    'university of applied sciences', 'university', 'institute', 'laboratories', 'laboratory',
    'lab', 'labs', 'research', 'research center', 'research centre', 'center', 'centre',
    'department', 'school', 'college', 'faculty', 'academy', 'foundation', 'hospital',
    'independent researcher', 'affiliation', 'ai lab', 'ai research',
}

def clean(s):
    s = unicodedata.normalize('NFKC', unescape(s or ''))
    return ' '.join(re.sub(r'(?<=[a-z])-\s+(?=[a-z])', '', s).split())

def key(s):
    return re.sub(r'[^\w]+', ' ', clean(s).casefold()).strip()

def catalog(db):
    regions = defaultdict(set)
    for row in db.values():
        for (name, _), codes in zip(row['top'], row.get('countries', [])):
            for c in codes.split():
                if re.fullmatch(r'[A-Z]{2}', c):
                    regions[name].add(c)
    extra_regions = {
        'Actibot Intelligence': 'CN', 'LinkerBot Evolabs': 'CN', 'Xiaomi Corporation': 'CN',
        'Woven by Toyota': 'JP', 'Massachusetts Institute of Technology': 'US',
        'Beijing Zhongguancun Academy': 'CN', 'Mitsubishi Electric Research Laboratories': 'US',
        'Sardar Vallabhbhai National Institute of Technology': 'IN',
        'Indian Institute of Science': 'IN', 'Sanda University': 'CN',
        'Guangzhou Institutes of Biomedicine and Health': 'CN',
        'Taobao & Tmall Group of Alibaba': 'CN', 'Technical University of Munich': 'DE',
        'Technological University Dublin': 'IE', 'EPFL': 'CH',
        'Tsinghua Shenzhen International Graduate School': 'CN',
    }
    for name, code in extra_regions.items():
        regions[name].add(code)
    for name in ('Safe AI', 'Focus AI', 'DeepCybo', 'SynapX', 'Light Origins'):
        regions.setdefault(name, set())

    names = {}
    for name in sorted(regions):
        label = key(name)
        if not label or label in GENERIC_KEYS:
            continue
        if len(label) >= 8 or name in ('NVIDIA', 'KAIST', 'MIT', 'ETH Zurich', 'EPFL', 'AGIBOT'):
            names.setdefault(label, name)

    # Prefer canonical names already present in db for aliases when possible.
    lower_existing = {key(n): n for n in regions}
    for alias_k, canonical_name, code in ALIAS_ORGS:
        target = lower_existing.get(key(canonical_name), canonical_name)
        names[key(alias_k)] = target
        names.setdefault(key(target), target)
        if code:
            regions[target].add(code)
        else:
            regions.setdefault(target, set())

    email_map = {}
    for domain, (canonical_name, code) in EMAIL_DOMAINS.items():
        target = lower_existing.get(key(canonical_name), canonical_name)
        email_map[domain] = target
        if code:
            regions[target].add(code)

    by_first = defaultdict(list)
    for k, name in names.items():
        tokens = k.split()
        if tokens:
            by_first[tokens[0]].append((tokens, name))
    for tok in by_first:
        by_first[tok].sort(key=lambda pair: -len(pair[0]))

    def identify_all(text):
        tokens = key(text).split()
        found = []
        seen = set()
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
                if name not in seen and not UNSAFE_TEXT_RE.search(name):
                    seen.add(name)
                    found.append(name)
                i += m
            else:
                i += 1
        return found

    def identify(text):
        hits = identify_all(text)
        if len(hits) == 1:
            return hits[0]
        return None

    identify.all = identify_all
    identify.emails = email_map
    return identify, regions

def email_orgs(text, email_map):
    orgs = []
    seen = set()
    for match in re.finditer(r'([A-Za-z0-9._%+\-{} ,]{1,120})@([A-Za-z0-9.-]+\.[A-Za-z]{2,})', unescape(text or '')):
        local = match.group(1)
        dom = match.group(2).lower().strip('.')
        org = email_map.get(dom)
        if not org:
            # Try parent domain (e.g. cs.stanford.edu -> stanford.edu)
            parts = dom.split('.')
            for j in range(1, len(parts) - 1):
                org = email_map.get('.'.join(parts[j:]))
                if org:
                    break
        if org and org not in seen:
            seen.add(org)
            count_hint = local.count(',') + 1 if '{' in local else 1
            orgs.append((org, count_hint))
    return orgs

def _strip_tags(fragment):
    fragment = re.sub(r'<br\s*/?>', '\n', fragment, flags=re.I)
    fragment = re.sub(r'<(?:script|style)\b[\s\S]*?</(?:script|style)>', ' ', fragment, flags=re.I)
    fragment = re.sub(r'<[^>]+>', ' ', fragment)
    return clean(fragment)

def _build_result(linked, authors, version, regions, is_pdf=False):
    result = rank(linked, 'v' + str(version))
    if result:
        result['countries'] = [next(iter(regions[o])) if len(regions[o]) == 1 else '' for o, _ in result['top']]
        attach_people(result, linked, [(name, '') for name in authors])
        if is_pdf:
            result['pdf'] = True
        return result
    return None

def parse_html(html, authors, version, lookup):
    identify, regions = lookup
    identify_all = getattr(identify, 'all', lambda t: [x] if (x := identify(t)) else [])
    email_map = getattr(identify, 'emails', {})
    names = [key(a) for a in authors]
    if not names or '' in names or len(names) != len(set(names)):
        return None
    name_to_idx = {n: i for i, n in enumerate(names)}
    head_slice = html[:100000]
    cut = re.search(r'<div class="ltx_abstract">|<section\b', head_slice)
    opening = head_slice[:cut.start()] if cut else head_slice[:40000]

    linked = [set() for _ in names]

    # Strategy A: structured <span class="ltx_creator ltx_role_author"> blocks
    auth_start = opening.find('class="ltx_authors"')
    auth_html = opening[auth_start:] if auth_start >= 0 else opening
    creator_chunks = re.split(r'<span\s+class="ltx_creator\s+ltx_role_author">', auth_html)[1:]
    for chunk in creator_chunks:
        # Stop at next major role or end of authors block (bounded slice)
        chunk = chunk[:6000]
        pm = re.search(r'<span\s+class="ltx_personname">([\s\S]*?)</span>', chunk)
        if not pm:
            continue
        pname_txt = _strip_tags(pm.group(1))
        # Match one or more author names inside this personname block
        matched_indices = []
        pn_key = ' ' + key(pname_txt) + ' '
        for i, n in enumerate(names):
            if (' ' + n + ' ') in pn_key:
                matched_indices.append(i)
        if not matched_indices:
            continue
        aff_texts = [_strip_tags(m.group(1)) for m in re.finditer(r'class="ltx_contact\s+ltx_role_affiliation"[^>]*>([\s\S]*?)</span>', chunk)]
        # Some LaTeXML outputs put nested tags inside affiliation; also check up to next contact/div
        if not aff_texts and 'Affiliation:' in _strip_tags(chunk):
            raw_c = _strip_tags(chunk)
            for am in re.finditer(r'Affiliation:\s*([^;\n]{3,240})', raw_c):
                aff_texts.append(am.group(1))
        found_orgs = set()
        for at in aff_texts:
            if re.search(r'\b(?:grant|funded|supported|award|internship|previously)\b', at, re.I):
                continue
            for org in identify_all(at):
                found_orgs.add(org)
        if not found_orgs:
            for em in re.finditer(r'class="ltx_contact\s+ltx_role_email"[^>]*>([\s\S]*?)</span>', chunk):
                for org, _ in email_orgs(_strip_tags(em.group(1)), email_map):
                    found_orgs.add(org)
        if found_orgs:
            for i in matched_indices:
                linked[i].update(found_orgs)

    # Strategy B: footnotes (\thanks) and header sentences/superscripts
    notes = []
    for nm in re.finditer(r'class="ltx_note_content"[^>]*>([\s\S]{0,1800}?)</span>', opening):
        ntxt = _strip_tags(nm.group(1))
        ntxt = re.sub(r'^[†‡∗*\d\s]*thanks:\s*', '', ntxt, flags=re.I)
        if ntxt:
            notes.append(ntxt)
    header_text = _strip_tags(auth_html)
    header_text = re.sub(r'\bthanks:\s*', ' ', header_text, flags=re.I)

    # Only run Strategy B on authors not already matched (or fill all if empty)
    if sum(bool(s) for s in linked) < len(names):
        initials = [n[0] + ' ' + n.split()[-1] for n in names]
        for block in notes + [header_text]:
            for sentence in re.split(r'(?<!\b[A-Z]\.)(?<=[.;])\s+', block):
                match = re.search(r'\b(?:is|are)\s+(?:affiliated\s+)?(?:with|at|from)\s+', sentence, re.I)
                if not match:
                    continue
                subject = re.sub(r'^\d+\s*', '', key(sentence[:match.start()]))
                if re.search(r'\b(?:funded|supported|grant|except|internship|previously)\b', subject):
                    continue
                orgs = identify_all(sentence[match.end():])
                if not orgs:
                    continue
                everyone = subject in ('the authors', 'all authors', 'all the authors', 'authors')
                for i, name in enumerate(names):
                    short = initials[i]
                    unique_short = initials.count(short) == 1 and (' ' + short + ' ') in (' ' + subject + ' ')
                    if everyone or unique_short or (' ' + name + ' ') in (' ' + subject + ' '):
                        if not linked[i]:
                            linked[i].update(orgs)

    # Strategy C: email domain fallback inside authors section (if still empty)
    if not any(linked):
        e_hits = email_orgs(header_text + ' ' + ' '.join(notes), email_map)
        if len(e_hits) == 1:
            org, hint = e_hits[0]
            if len(names) == 1 or hint >= max(2, len(names) - 1):
                for row in linked:
                    row.add(org)

    return _build_result(linked, authors, version, regions, is_pdf=False)

def parse(blocks, authors, version, lookup):
    identify, regions = lookup
    identify_all = getattr(identify, 'all', lambda t: [x] if (x := identify(t)) else [])
    email_map = getattr(identify, 'emails', {})
    names = [key(a) for a in authors]
    if not names or '' in names or len(names) != len(set(names)):
        return None
    initials = [n[0] + ' ' + n.split()[-1] for n in names]
    linked = [set() for _ in names]
    # Read the lower corners independently of column reading order.
    head = []
    lines = []
    foot = []
    for x, y, r, b, text in blocks:
        s = clean(text)
        if not s or s.startswith('arXiv:'):
            continue
        if y < 360 and not re.match(r'Abstract\b|Introduction\b', s, re.I):
            head.append(s)
            lines.extend(clean(line) for line in text.splitlines())
        if b > 465 and len(s) < 1800:
            foot.append(s)
    header = ' '.join(head)
    for block in foot:
        for sentence in re.split(r'(?<!\b[A-Z]\.)(?<=[.;])\s+', block):
            match = re.search(r'\b(?:is|are)\s+(?:affiliated\s+)?(?:with|at|from)\s+', sentence, re.I)
            if not match:
                continue
            subject = re.sub(r'^\d+\s*', '', key(sentence[:match.start()]))
            if re.search(r'\b(?:funded|supported|grant|except|internship|previously)\b', subject):
                continue
            org = identify(sentence[match.end():])
            if not org:
                continue
            everyone = subject in ('the authors', 'all authors', 'all the authors', 'authors')
            for i, name in enumerate(names):
                short = initials[i]
                unique_short = initials.count(short) == 1 and (' ' + short + ' ') in (' ' + subject + ' ')
                if everyone or unique_short or (' ' + name + ' ') in (' ' + subject + ' '):
                    linked[i].add(org)
    # Map superscript markers only when the author's full name precedes them.
    marks = defaultdict(set)
    for i, name in enumerate(names):
        pattern = r'(?<!\w)' + r'[\W_]*'.join(map(re.escape, name.split())) + r'[\s*†‡∗,]*([1-9]\d?(?:\s*,\s*[1-9]\d?)*)(?!\d)'
        m = re.search(pattern, header, re.I)
        if m:
            for n in re.findall(r'\d+', m[1]):
                marks[n].add(i)
    if marks:
        numbered = defaultdict(set)
        for block in head + foot:
            parts = re.split(r'(?<!\w)([1-9]\d?)\s*(?=[A-Z])', block)
            for n, desc in zip(parts[1::2], parts[2::2]):
                if n not in marks or len(desc) > 400 or re.search(r'\b(grant|funded|support|internship|award)\b', desc, re.I):
                    continue
                for org in identify_all(desc):
                    numbered[n].add(org)
        for n, indices in marks.items():
            if numbered[n] and len(numbered[n]) <= 3:
                for i in indices:
                    linked[i].update(numbered[n])
    # A standalone institution directly below an unnumbered byline.
    if not marks and not any(linked) and all((' ' + n + ' ') in (' ' + key(header) + ' ') for n in names):
        orgs = set()
        for line in lines:
            if not line or len(line) > 150:
                continue
            label = re.split(r'[*∗†@]|https?://', line)[0].strip()
            org = identify(label)
            if org and key(org) == key(label):
                orgs.add(org)
        if len(orgs) == 1 and not any(re.search(r'\b(?:are|is) with\b', line, re.I) for line in foot):
            for row in linked:
                row.update(orgs)
    # Conservative email-domain fallback for unnumbered PDF headers with no funding ambiguity.
    if not any(linked) and not any(re.search(r'\b(?:funded|supported|grant|award)\b', line, re.I) for line in head):
        e_hits = email_orgs(header, email_map)
        if len(e_hits) == 1:
            org, hint = e_hits[0]
            if len(names) == 1 or hint >= max(2, len(names) - 1):
                for row in linked:
                    row.add(org)
    return _build_result(linked, authors, version, regions, is_pdf=True)

def fetch_html(pid):
    url = 'https://arxiv.org/html/' + pid
    req = Request(url, headers={'User-Agent': 'arxiv-ro-radar/1.0 (https://github.com/gisbi-kim/arxiv-ro-radar)'})
    try:
        with urlopen(req, timeout=18) as response:
            return response.read(120000).decode('utf8', 'ignore')
    except HTTPError as err:
        if err.code == 404:
            return ''
        raise

def page_blocks(pid):
    import pymupdf
    req = Request('https://arxiv.org/pdf/' + pid, headers={'User-Agent': 'arxiv-ro-radar/1.0'})
    with urlopen(req, timeout=35) as response:
        raw = response.read(32 * 1024 * 1024 + 1)
    if len(raw) > 32 * 1024 * 1024 or not raw.startswith(b'%PDF'):
        return []
    with pymupdf.open(stream=raw, filetype='pdf') as pdf:
        return [block[:5] for block in pdf[0].get_text('blocks')]

def update(limit=120, html_only=False, retry_seen=False):
    db = json.loads(Path('affiliations.json').read_bytes())
    papers = json.loads(Path('docs/papers.json').read_bytes())['papers']
    seen_file = Path('pdf-checked.json')
    seen = set(json.loads(seen_file.read_bytes())) if seen_file.exists() else set()
    latest = {}
    for p in papers:
        if p['id'] not in db:
            latest[p['id']] = max(p['v'], latest.get(p['id'], 0))
    todo = {k + 'v' + str(v): (k, v) for k, v in latest.items() if retry_seen or (k + 'v' + str(v)) not in seen}
    keys = sorted(todo, reverse=True)
    if not keys:
        return
    if html_only:
        batch = keys[:limit]
    else:
        head_n = int(limit * 0.75)
        extra = keys[head_n:]
        start = (int(time.time() // 86400) * max(1, limit - head_n)) % max(1, len(extra))
        batch = keys[:head_n] + (extra[start:] + extra[:start])[:limit - head_n]
    lookup = catalog(db)
    before = len(db)
    html_hits = 0
    pdf_hits = 0
    for chunk_start in range(0, len(batch), 40):
        chunk = batch[chunk_start:chunk_start + 40]
        query = 'https://export.arxiv.org/api/query?id_list=' + ','.join(chunk) + '&max_results=' + str(len(chunk))
        try:
            req = Request(query, headers={'User-Agent': 'arxiv-ro-radar/1.0'})
            with urlopen(req, timeout=40) as response:
                feed = ET.fromstring(response.read())
        except Exception as exc:
            print('arXiv API unavailable', type(exc).__name__)
            break
        for entry in feed.findall('{*}entry'):
            pid = entry.findtext('{*}id').split('/')[-1]
            if pid not in todo:
                continue
            authors = [a.findtext('{*}name') for a in entry.findall('{*}author')]
            k, v = todo[pid]
            result = None
            try:
                html = fetch_html(pid)
                if html:
                    result = parse_html(html, authors, v, lookup)
                    if result:
                        db[k] = result
                        html_hits += 1
                    seen.add(pid)
                time.sleep(0.45)
            except HTTPError as exc:
                print('HTML status', pid, exc.code)
                if exc.code in (403, 429):
                    save(db)
                    seen_file.write_text(json.dumps(sorted(seen)) + '\n', encoding='utf8')
                    print(f'Stopped early on HTTP {exc.code}. HTML +{html_hits}, PDF +{pdf_hits}, total {len(db)}')
                    return
            except Exception as exc:
                print('HTML unavailable', pid, type(exc).__name__)

            if not result and not html_only:
                time.sleep(2.8)
                try:
                    blocks = page_blocks(pid)
                    result = parse(blocks, authors, v, lookup)
                    if result:
                        db[k] = result
                        pdf_hits += 1
                    if blocks:
                        seen.add(pid)
                except Exception as exc:
                    print('PDF unavailable', pid, type(exc).__name__)
        save(db)
        seen_file.write_text(json.dumps(sorted(seen)) + '\n', encoding='utf8')
        print(f'  progress {chunk_start + len(chunk)}/{len(batch)} (HTML +{html_hits}, PDF +{pdf_hits}, total {len(db)})')
    print(f'Checked: {len(seen)}, papers with affiliations: {len(db)} (new +{len(db) - before}: HTML +{html_hits}, PDF +{pdf_hits})')

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--limit', type=int, default=120)
    parser.add_argument('--html-only', action='store_true')
    parser.add_argument('--retry-seen', action='store_true')
    args = parser.parse_args()
    update(limit=args.limit, html_only=args.html_only, retry_seen=args.retry_seen)
