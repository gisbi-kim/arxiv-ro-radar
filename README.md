# arXiv Robotics Radar

[Open the radar](https://gisbi-kim.github.io/arxiv-ro-radar/?lang=ko) to search robotics paper announcements, filter by field or topic, inspect excerpts, and explore counts. Stars live in browser storage. The bilingual interface adapts the stylesheet and interaction patterns of [Robotics-Worldwide Radar](https://github.com/gisbi-kim/robotics-worldwide-radar).

## Data and scope

The initial snapshot covers 1,795 public cs.RO RSS notices observed from Nov 26 through Dec 25, 2026, yielding 1,712 distinct arXiv IDs. It is a partial sample. Only public bibliographic fields, excerpts and calendar dates are retained. No chat credentials, conversations or user identifiers are needed.

[Daily workflow](.github/workflows/daily.yml) runs at 06:17 UTC (15:17 KST), on push to main or manual dispatch. Python reads the [official feed](https://rss.arxiv.org/rss/cs.RO), keeps the highest observed version per ID and commits docs/papers.json before publishing docs via Pages. Empty feeds preserve the archive. Failed runs may miss announcements if the feed rolls over before retry. Dates are initial receipt dates or feed publication dates in KST. The headline counts and charts reflect retained records, not submission totals. Keyword rules in docs/app.js assign one area and multiple topics using the title and partial abstract. They can misclassify papers.

## Local checks

Use Python 3.11+ and Node for the syntax check. Run from the repository root.

```sh
python sync.py
node --check docs/app.js
python -m http.server 8873 --directory docs
```

Open http://localhost:8873/ and test search, filters, detail, stars, charts and language switching. Restore a prior docs/papers.json from Git history if needed. No build dependencies.

Thank you to arXiv for use of its open access interoperability. This independent project has no affiliation with arXiv.
