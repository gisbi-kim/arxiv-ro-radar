# arXiv Robotics Radar

[Open the radar](https://gisbi-kim.github.io/arxiv-ro-radar/?lang=ko) to search robotics paper announcements, filter by field or topic, inspect excerpts, and explore counts. Stars live in browser storage. The bilingual interface adapts the stylesheet and interaction patterns of [Robotics-Worldwide Radar](https://github.com/gisbi-kim/robotics-worldwide-radar).

## Data and scope

The [December 26, 2026 snapshot](snapshot.json) supersedes the [partial one-month seed](https://github.com/gisbi-kim/arxiv-ro-radar/tree/ea6af95). It covers all 39,147 paper notices found from channel creation through December 25, including 54 from the original integration. The first papers arrived December 30, 2024. There are 27,581 IDs and 38,806 distinct ID/version pairs. The archive excludes channel administration, chat and test posts. Public titles, excerpts, IDs, versions, announcement types and KST calendar dates are retained. Contact details are redacted.

Use **All notices** for every occurrence, including repeated announcements. **Latest per ID** selects the highest observed version before filtering. Saved papers are keyed by ID. Select **Announcement ?** for definitions of the four arXiv notice types. Choose a month or open a paper to navigate its history. The snapshot digest covers the ordered paper objects, each compact UTF-8 JSON with a single LF, excluding refresh metadata. Restore the snapshot from the commit introducing snapshot.json.

[Daily workflow](.github/workflows/daily.yml) runs at 06:17 UTC (15:17 KST), on push to main or manual dispatch. Python reads the [official feed](https://rss.arxiv.org/rss/cs.RO) and appends previously unseen ID/version/type combinations to docs/papers.json before publishing docs via Pages. This does not mirror subsequent chat activity. Empty feeds preserve the archive. Failed runs may miss announcements if the feed rolls over before retry. Dates are initial receipt dates or feed publication dates in KST. Charts count the selected view. Keyword rules in docs/app.js assign one area and multiple topics using the title and partial abstract. They can misclassify papers.

## Local checks

Use Python 3.11+ and Node for the syntax check. Run from the repository root.

```sh
python sync.py
node --check docs/app.js
python -m http.server 8873 --directory docs
```

Open http://localhost:8873/ and test search, filters, detail, stars, charts and language switching. Restore a prior docs/papers.json from Git history if needed. No build dependencies.

Thank you to arXiv for use of its open access interoperability. This independent project has no affiliation with arXiv.
