# arXiv Robotics Radar

[Open the radar](https://gisbi-kim.github.io/arxiv-ro-radar/?lang=ko) to search robotics paper announcements, filter by field or topic, read abstracts, and explore counts. Copy the address bar to share a search, filters, ranking, chart or specific paper version. Browser Back and Forward restore these views and their scroll positions during navigation. Closing a paper returns to the list even after viewing several versions. Help panels also support Back and Forward. Search terms are visible in the URL. Saved paper IDs stay in browser storage, so a Saved link uses the recipient’s own collection. The bilingual interface adapts the stylesheet and interaction patterns of [Robotics-Worldwide Radar](https://github.com/gisbi-kim/robotics-worldwide-radar).

## Loading the map

[Open the map](https://gisbi-kim.github.io/arxiv-ro-radar/?lang=ko&view=map&size=1000). The page size applies to the feed. The unfiltered map shows every paper with coordinates, including papers outside the first page.

[The map build](map-index.cjs) preserves the point order and coordinates in [map.json](map.json). The [early request](docs/preload.js) loads positions, IDs, areas and dates alongside the HTML. A hover loads one block of up to 128 cards. Selecting a paper loads any missing blocks for its neighbors. Filters, full abstracts and other tabs load the archive on demand. If the small files fail, the site can use the full archive and graph. The original graph download is unchanged.

To check a cold load, disable the browser cache and open the link above. The initial network requests should contain the HTML and a single `points-*` file. Check zoom, hover, the six neighbors and the abstract. [The map check](check-map.cjs) compares every generated point and card with the graph and archive, including the gzip copies.

## Data and scope

The [December 26, 2026 snapshot](snapshot.json) supersedes the [partial one-month seed](https://github.com/gisbi-kim/arxiv-ro-radar/tree/ea6af95). It covers all 39,147 paper notices found from channel creation through December 25, including 54 from the original integration. The first papers arrived December 30, 2024. There are 27,581 IDs and 38,806 distinct ID/version pairs. The archive excludes channel administration, chat and test posts. Public titles, abstracts, IDs, versions, announcement types and KST calendar dates are retained. Contact details are redacted.

Use **All notices** for every occurrence, including repeated announcements. **Latest per ID** selects the highest observed version before filtering. Select **How counts work** beside these controls for an example and the current selection. Saved papers are keyed by ID. Select **Announcement ?** for definitions of the four arXiv notice types. Use the menu next to sorting to choose 10, 25, 50, 100, 200, 500 or 1,000 rows per page (default 1,000). This browser remembers the choice. Larger pages start with 50 rows while the archive loads. Choose a month or open a paper to navigate its history. The snapshot digest covers the ordered paper objects, each compact UTF-8 JSON with a single LF, excluding refresh metadata. Restore the snapshot from the commit introducing snapshot.json.

[Daily workflow](.github/workflows/daily.yml) runs once daily at 15:17 KST, on push to main or manual dispatch. Python reads the [official feed](https://rss.arxiv.org/rss/cs.RO) and appends previously unseen ID/version/type combinations to docs/papers.json before building the Pages site in dist/. This does not mirror subsequent chat activity. Empty feeds preserve the archive. The rolling list recovers missed first versions. Older replacements can disappear from the daily listing. Dates are initial receipt dates or feed publication dates in KST. [Trends](https://gisbi-kim.github.io/arxiv-ro-radar/?lang=ko&view=stats) starts with all notices. Choose Latest per ID to count only the highest version per paper using its receipt date. Each share divides the primary-area count by the filtered total in that period. Annual comparisons exclude the two-day 2024 sample. Its notices remain available in the feed and monthly view. Annual bars show the first and last matching dates. Choose a year in the period menu for monthly detail, or click a segment or table value to see the corresponding feed. Keyword rules in docs/topics.js assign one area and multiple topics using the title and full abstract. Additional topic rules cover world models, state estimation, marine vehicles, robot design, simulation and evaluation. They add tags across the archive and fill gaps in primary areas. Explicit radar, sonar and ego-motion terms in titles take priority over a learning method when assigning Perception · SLAM. Learning remains searchable as a topic. Papers without a matching topic remain in Other. Keyword matches can misclassify papers.

## Abstracts, summaries and search

Historical abstracts come from the [arXiv Atom API](https://export.arxiv.org/api/query) using exact versioned IDs, with the versioned abstract page as fallback. Contact details are redacted. An ellipsis in the arXiv source is retained. The daily feed now retains the entire abstract. The original snapshot digest still refers to the archived excerpts before this backfill.

The [TL;DR selector](summary.cjs) ranks sentences by overlap with the paper title, contribution and result phrases, and length. It displays one original sentence per version, which can miss nuance. Open a paper to see the complete abstract. Search checks every space-separated term as a case-insensitive substring across the title, abstract, arXiv ID, subfield labels, tags and up to five institutions. PDF body text is excluded. The initial page includes recent results while quarterly gzip files load, with plain JSON as a fallback.

## Authors within an institution

Select an institution in the feed, paper details or statistics to see its authors. Select a name to see the matching papers or Trend for yearly totals. Rankings cover authors linked to that institution in the displayed top five affiliations. An author contributes at most once per arXiv ID in Latest or once per notice in All notices. The same affiliation evidence applies across versions. Data comes from public OpenAlex bylines, COMET predictions and selected arXiv originals. The build groups by OpenAlex author ID where available. A normalized name at the same institution joins a unique matching ID or forms a name-only entry. Group by name combines matching names at one institution even across distinct IDs, ignoring case, spaces, periods and hyphens. Namesakes, varying spellings, incomplete affiliation data and OpenAlex identity errors can affect ranks.

## Two-level research areas

Use Expand all or Collapse all beside Research areas without changing the current filters. Choose a parent area in the left filter to expand its subfields. Each announcement gets one of eight primary areas and one of 54 child labels, including an unclassified option under Other. The existing parent assignment is preserved. [Subfield rules](subfields.cjs) test the title first, then the abstract, using the last label as a fallback within the parent. Topic tags can overlap. These automated labels are approximate.

Select a parent in Trends to see its subfield breakdown, including yearly shares, country and institution rankings, and field leaders. Select a child to narrow the results. The daily build classifies new records before deployment.

## Research statistics

The [institution](https://gisbi-kim.github.io/arxiv-ro-radar/?lang=ko&view=stats&report=institutions), [country](https://gisbi-kim.github.io/arxiv-ro-radar/?lang=ko&view=stats&report=countries) and [field](https://gisbi-kim.github.io/arxiv-ro-radar/?lang=ko&view=stats&report=fields) views default to Latest per ID. Institution rankings start with 1,000 rows per page. Use the selector beside the institution search to change the page size. All notices includes repeat announcements. Select a year, area or topic for a narrower comparison. Select a country name or flag to rank institutions located in that country. Field leaders open the corresponding field within the country. Select Papers for the country feed, Trend for annual history, or a colored segment for matching papers. Select an institution to rank its authors.

Each displayed institution and region is counted once per matching record. The radar groups Hong Kong and Macao with China for flags, filters, participation counts and international collaboration. Source codes remain unchanged in affiliations.json. Earlier HK and MO links resolve to China. Participation shares use records with at least one affiliation as the denominator and may overlap. International collaboration measures records with distinct institutions across at least two reported regions. The field bars show proportions within each row. Coverage is restricted to the displayed top five and can undercount collaborations. A few common aliases are merged by name and region in docs/rankings.js. Counts reflect this archive and its metadata coverage.

## Institutional affiliations

Each paper shows up to five institutions by the number of listed authors. One author contributes once per distinct affiliated institution. Ties use case-insensitive name order. The detail panel reports coverage before the five-item cutoff. Search includes displayed institution names. All versions of one arXiv ID share a ranking. Publication versions may differ.

The initial backfill uses [OpenAlex](https://openalex.org) work authorships matched by DOI and title, supplemented by [COMET's arXiv extraction](https://huggingface.co/datasets/cometadata/arxiv-author-affiliations-matched-ror-ids) with ROR identifiers or explicit institution names and selected arXiv originals. These are metadata estimates and may contain extraction or entity matching errors. No current author profiles are substituted. Missing or partial metadata is labeled. The flags show institutional countries or regions, not author nationality. OpenAlex institution country codes are supplemented by institution matches and curated exceptions, including headquarters for organizations without a specified branch. Multiple recorded locations may show multiple flags. The [flag-icons](https://github.com/lipis/flag-icons) SVGs are served locally with their [MIT license](https://gisbi-kim.github.io/arxiv-ro-radar/flags/LICENSE.txt).

The scheduled [PDF fallback](pdf_affiliations.py) checks up to 60 missing papers per day, splitting the queue between new papers and older gaps. It reads page one of the exact arXiv version, including the bottom-left footnotes. It matches bylines, numbered markers and explicit affiliation statements against arXiv author metadata and known institution names. These matches are heuristic. Scans, unfamiliar names, ambiguous markers or files over 32 MiB can remain unresolved. The detail panel links to the PDF for these records. The site retains version IDs, public author names, affiliation links and aggregate counts. To run this step, install PyMuPDF 1.27.2 and run python pdf_affiliations.py.

During daily sync, affiliations.py checks up to 400 recent gaps and rotates through 600 older ones via OpenAlex, keeping existing counts if coverage does not improve. The workflow can publish papers even when the API is unavailable. To run locally, use python affiliations.py after syncing and before building.

## Local checks

The build converts inline TeX in titles and abstracts to Unicode, simple scripts or native MathML using KaTeX with trusted commands disabled. Original source strings stay available for search. Unsupported or incomplete formulas may remain as source text.

Run Node 20+ and Python 3.11+. The build embeds the latest 50 papers, their history, counts, styles and scripts into one HTML response. Full-text search and filters use preclassified quarterly JSON files loaded in the background. Their content-based filenames let browsers reuse unchanged quarters. The original papers.json remains available for direct downloads. A failed background request leaves the first page readable with a retry button.

Run from the repository root.

```sh
python sync.py
npm ci --ignore-scripts
node --check docs/app.js
node build.cjs
node check-map.cjs
python -m http.server 8873 --directory dist
```

Open http://localhost:8873/ and test search, filters, detail, stars, charts and language switching. Restore a prior docs/papers.json from Git history if needed.

Thank you to arXiv for use of its open access interoperability. This independent project has no affiliation with arXiv.

## Automatic recovery

Each refresh compares RSS and the official five recent announcement days with archived versions. Missing first versions and the latest day's replacements use the arXiv Atom API. Recovered rows use the date on the arXiv listing. Existing Slack receipt dates and RSS publication dates are preserved. These dates can differ. The PDF affiliation scan runs once daily. Scheduled starts can be delayed by GitHub.
