# Can an AI assistant trace a paper to usable research materials?

## Recommendation

Prioritize the path from a paper identifier to evidence a reader can check. A six-topic snapshot is useful for exploration and offline teaching. It is too small and too selective to support claims about everything published on a topic. An assistant should search live when necessary and report missing evidence. Let the user's model explain results in the language of the conversation.

The strongest use case is a student asking “What can I actually study or run from this paper?” A useful answer separates the paper, an implementation, a dataset, a survey list and a third-party reproduction. A model can help explain these distinctions when the tools preserve where each claim came from.

## What the sources establish

| Source | How the hub uses it | What remains unknown |
| --- | --- | --- |
| [OpenAlex work identifiers](https://help.openalex.org/data/works/attributes/) | Preserve an available arXiv identifier alongside the publication DOI. | Version equivalence and availability of supporting materials. |
| [DataCite search](https://support.datacite.org/docs/api-queries) and [relation direction](https://datacite-metadata-schema.readthedocs.io/en/4.6/properties/relatedidentifier/) | Query by the article DOI, then require an exact related DOI in a Dataset or Software record. Return the relation from that record toward the paper, title, source and reported rights identifier. | A citation alone cannot establish use, access or permission to redistribute. A single page of results can miss matches. |
| [Hugging Face Paper Pages](https://huggingface.co/docs/hub/en/paper-pages) | Discover model and dataset cards with matching arXiv tags. | A later card can cite a paper without supplying its original training data. |
| [GitHub contents](https://docs.github.com/en/rest/repos/contents) and [citation metadata](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-citation-files) | Compare the supplied identifier with references in the default branch README and root CITATION.cff. Return first matching line, blob SHA, repository flags and GitHub license metadata. | A reference might be in a bibliography. A missing match can reflect a different identifier or a file outside the two checked paths. Authorship, licensing scope and runnable code require further review. |
| [MCP tool results](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) | Return structured objects alongside text for clients that parse JSON. For older tools returning arrays, structuredContent wraps the array in results. | Prompt, resource and tool support depend on the client. A local stdio registration applies to that client. |

## Observed results

The initial 600 entries included 569 with DOI metadata, 532 with a license field and 420 abstracts ending in an ellipsis. Five entries linked to four distinct GitHub repositories. The previous archive filter matched 224 entries by including publication locations. Excluding those locations left zero independent archive references in the stored excerpts. These counts describe this snapshot only.

The ingestion pipeline now saves selected public reference URLs before shortening abstracts. The comparison in `node mcp-server/tests/coverage.mjs` runs the same parser on the same records with and without these fields. Counts represent the presence of links, not validated code or datasets.

On the refreshed 600 records, keeping references before truncation raised the number of papers with explicit resource links from five to eight. Seven linked GitHub repositories (six distinct repositories), and two linked archives. One paper linked both. OpenAlex supplied 49 arXiv links. No direct Hugging Face dataset or model links appeared in these abstracts. Live registry results are measured separately.

### Three live checks

1. [The Role of Small Models README](https://github.com/tigerchen52/awesome_role_of_small_models/blob/master/README.md) contained the [arXiv identifier](https://arxiv.org/abs/2409.06857) at line 3. Root CITATION.cff was missing. Treat this as a reading list until implementation evidence is found.
2. The [Dryad dataset](https://doi.org/10.5061/dryad.d0gm2) reported IsCitedBy for [the publication](https://doi.org/10.1111/2041-210x.12674). This direction means the publication cites the dataset. Consult the methods before claiming how it was used.
3. The [XLSum Japanese dataset card](https://huggingface.co/datasets/mkshing/xlsum_ja) referenced [PaLM 2](https://arxiv.org/abs/2305.10403). That tag is insufficient evidence of inclusion in the training corpus.

These selected cases demonstrate connectivity and relationship handling. They are not a representative accuracy or user study.

## Operating boundaries

- The public GitHub tool uses up to three ordinary API calls per uncached check. [GitHub documents a shared limit](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) of 60 unauthenticated requests per IP per hour. Avoid broad automatic scans. The hub reads no private credentials, runs no repository code and downloads no dataset through this tool.
- Local search works directly from the checkout. With BASE_PAGES_URL configured it reads hosted JSON instead. Live DOI and repository checks send identifiers to the respective services. A lookup failure and a confirmed absence of a reference are different outcomes.
- Evidence extraction uses metadata, not unrestricted full texts. Some records lack licenses. Before public distribution, check abstract reuse terms and prefer metadata and source links where rights are unclear. The MIT code license does not cover third-party materials.

## Proposed student pilot

Choose 24 papers across the six topics, including papers with no published artifacts, surveys and papers with separate data releases. Have two reviewers independently label links as original code, independent reproduction, dataset used, citation only or unknown. Compare ordinary search with the hub on the same questions in alternating order. Record time to a correct source, false claims of official status, missed known resources and the proportion of links a student can open. Include at least one non-English conversation. Expand the index only if users reach correct sources faster without an increase in unsupported claims.


## Graphs and reproducibility

### Research knowledge graph

`get_research_graph` accepts one to four identifiers. It reads the snapshot by default. With BASE_PAGES_URL configured, that snapshot is fetched remotely. Set online to true to enable live paper and artifact lookups. The limit of 1–15 (default 8) applies separately to author names and assets per root. A missing paper remains an unresolved node with a warning. A shared name is a shared text label, not proof of a shared author.

The response includes roots, nodes, directed edges, source fields and warnings. The design follows the provenance principle of recording where a claim came from, as described in [W3C PROV-O](https://www.w3.org/TR/prov-o/). It uses simple JSON, without requiring an RDF store. Paper mentions and hosting links point toward resources. A Hugging Face card citing a paper points toward the paper. DataCite relations preserve the [registrant's direction and term](https://datacite-metadata-schema.readthedocs.io/en/4.6/properties/relatedidentifier/). The same GitHub repository across different file paths maps to one repository node. An edge retains the referenced file URL in detail.

### Citation network

`get_citation_network` accepts a DOI, OpenAlex work ID or arXiv ID. The default is both directions, with five neighbors per direction and a maximum of 15. Incoming works cite the seed. Outgoing works appear in its references. The network also includes citations among returned neighbors, without recursively expanding them. The result is a ranked sample, not a complete bibliometric study. Citation counts are not measures of study quality.

The tool queries [OpenAlex citations](https://help.openalex.org/data/works/citations/) and checks each directed link against the citing work's [referenced_works](https://help.openalex.org/data/works/attributes/). It filters out non-OA and flagged retracted works. A failed direction is marked unavailable, distinct from a successful empty query. Snapshot figures can differ as indexes change. One test with DOI 10.1371/journal.pone.0000308 and limit 3 returned seven nodes and seven edges, including one connection between neighbors.

### Reproducibility evidence

`check_reproducibility` takes a public GitHub owner/repo, an optional full 40-character commit SHA and an optional DOI or arXiv identifier. It resolves one revision and queries its [Git tree](https://docs.github.com/en/rest/git/trees) and README. The report includes commit and tree SHA, documentation, citation metadata, license paths, environment, lockfiles, containers, workflow entry points, tests, CI and data instructions. Only regular files are considered. Common vendor and build directories are skipped. A truncated listing makes unmatched checks unknown. Otherwise unmatched checks are not_detected. Up to three matching paths per check are shown. Repository license metadata reflects the current repository, while file paths and README signals refer to the pinned revision.

The [NeurIPS checklist](https://neurips.cc/public/guides/PaperChecklist) asks for commands, environment details, access to data and compute requirements. Filename patterns and README line numbers are starting points for those questions. A README may include unrelated commands. The tool does not inspect test outcomes, download datasets, run code or reproduce measurements. It returns execution = not_run and no numeric score. Check actual rights, data versions, preprocessing, hardware, seeds, evaluation metrics and expected tolerances separately.

A check uses up to four ordinary GitHub API requests before retries, subject to [public limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). For a repeatable example use repository anoopjhn02-hue/open-research-hub at [9528330](https://github.com/anoopjhn02-hue/open-research-hub/tree/9528330cfa42f3797fb60b7cb6cd32981997b020). The live test found a lockfile, CI and tests, without inferring experimental reproducibility.

## Offline search and open datasets

[Latent semantic analysis](https://scikit-learn.org/stable/modules/generated/sklearn.decomposition.TruncatedSVD.html) projects sparse term vectors into a smaller space. Our TypeScript implementation uses deterministic subspace iteration on title-weighted TF-IDF vectors from bundled snapshots. It combines latent similarity with direct term and phrase evidence. The index builds once per process without model downloads or API keys.

Topic-only hits are suggestions. Missing abstracts, ambiguous terms and queries in other languages reduce recall. Unseen vocabulary alone yields no hits. Tests include a synthetic topic with no shared query term and block network calls. Retrieval quality across disciplines still needs benchmarking.

### Dataset evidence

- [Zenodo records](https://developers.zenodo.org/) must identify an open dataset and supply a recognized license.
- Hugging Face distinguishes [gating](https://huggingface.co/docs/hub/en/datasets-gated) from [license metadata](https://huggingface.co/docs/hub/en/repositories-licenses). Require public, ungated status and a single supported license tag.
- [DataCite queries](https://support.datacite.org/docs/api-queries) restrict results to dataset DOIs. Even a recognized rights statement cannot confirm unrestricted file access. These candidates require explicit opt-in.

Online discovery samples one page per provider and reports failures separately. Restrictive filters will omit some open datasets. Check file-level terms at the source.

[GitHub issue forms](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms) collect evidence for manual review. The [contribution guide](CONTRIBUTING.md) describes duplicate checks, licensing and privacy review. Only the versioned catalog ships with the package. Issues are never ingested automatically.

## Personal library and Zotero

[Node SQLite](https://nodejs.org/docs/latest-v22.x/api/sqlite.html) allows a persistent per-user database outside the installed package with no separate database service. Each write uses an immediate transaction. Updates and deletion check a revision to prevent stale edits across clients. Search scans saved records locally and omits note content by default. This design targets personal collections. Large-library latency has not been benchmarked.

The [Zotero Local API](https://www.zotero.org/support/dev/web_api/v3/local_api) supports offline reads from a running desktop client. The connector uses the [v3 collections and top-level items endpoints](https://www.zotero.org/support/dev/web_api/v3/basics) for user 0 on loopback only, with redirects disabled. It never opens Zotero's database. Searches return selected citation fields, and imports request only selected item keys. Year extraction is best effort. Verify unusual dates and individual author credits against the original record.

Automated tests use temporary SQLite databases and simulated Zotero responses. To check a real installation, follow the [setup guide](README.md#connect-zotero-desktop-optional), import one test citation twice and confirm the second result says skipped. Compare the title and DOI with Zotero, restart the MCP client and search for the citation again.

## Persistent research memory

The [MCP tools specification](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) recommends human oversight of tool use. Memory is explicit and project-scoped. Each entry represents one assertion, question, decision or action. The server neither records conversations nor sends memory to external retrieval services. The client controls approvals and may transmit results to a model.

SQLite transactions check revisions and validate personal paper IDs on write. Reference IDs remain visible after source deletion so a missing citation can be reviewed. The design deliberately avoids [cascading deletes](https://www.sqlite.org/foreignkeys.html#fk_actions) from papers to research notes. A revision is a concurrency check, not a stored copy. Resolved and superseded entries stay out of default retrieval. Forgetting removes the live row and cannot remove copies in backups or client transcripts.

The MCP smoke test opens two independent server processes against a temporary database and checks retrieval of the linked DOI without personal notes. Optional Zotero checks use temporary databases as well.

- Run `node mcp-server/tests/zotero-live.mjs --public` to test the v3 adapter against the [public collaborative scholarship library](https://www.zotero.org/groups/691/collaborative_scholarship_in_the_digital_humanities). Only the test redirects its requests to the public Web API. It sends no personal library data.
- Run `node mcp-server/tests/zotero-live.mjs --local` with Zotero Desktop open and the local API enabled to exercise the loopback endpoint. It reads up to 25 items and imports one into a disposable database. It prints no titles or identifiers.

## Review and gap discovery

The [PRISMA 2020 checklist](https://www.prisma-statement.org/prisma-2020-checklist) informed the reporting of sources, filters and screening counts. [Cochrane Handbook chapter 12](https://training.cochrane.org/handbook/current/chapter-12) informed the use of structured evidence tables and explicit synthesis limits. [Campbell guidance on evidence and gap maps](https://pmc.ncbi.nlm.nih.gov/articles/PMC8356343/) inspired the two-axis coverage view. This exploratory implementation does not perform a systematic review or apply formal quality appraisal.

**Selection.** Record the installed commit and returned protocol for reproducibility. For personal collections also record the collection contents, which can change. Domain screening precedes duplicate removal by normalized DOI or record ID. A date bound excludes unknown years. After removing common words the query requires every retained token. Exclusion phrases use normalized word boundaries. Each excluded record counts under its first failing check. The unit is a record. Multiple publications may describe one study.

**Synthesis.** Rank by title overlap, abstract availability, recency and ID. Count each theme once per record. Automatic themes are recurring title words and adjacent pairs. Supply a review framework explicitly for more meaningful comparisons. The overview extracts short passages and links them by ID. English sentence cues can misclassify background text, miss negation or be truncated. Source abstracts in the snapshot may themselves be shortened. Check the original before citing. Record frequency cannot determine effect direction or strength.

**Gap map.** A cell counts records that mention both phrases anywhere in the title and available abstract fragment. Theme and context totals use the subset with abstracts. Title-only hits are shown separately. An empty intersection may reflect a missing topic, terminology or inadequate coverage. Fewer than three records with abstracts suppresses candidate generation. Otherwise zero or one match prompts follow-up, except that a zero with title-only hits is flagged for inspection. These thresholds are heuristics without statistical significance. Author limitation cues are extracted independently. Check full texts, controlled vocabulary, other databases and forward and backward citations before proposing novel work.

## Full text and citation checks

**Body retrieval.** A DOI must resolve to one exact open PMCID via [Europe PMC](https://europepmc.org/RestfulWebService). A direct PMCID skips that lookup. The tool first tries [PMC Open Access BioC](https://www.ncbi.nlm.nih.gov/research/bionlp/APIs/BioC-PMC/) and falls back to Europe PMC JATS XML. Returned identifiers must match the request. The extraction excludes abstracts, bibliographies and common figure and table blocks. Provider section names and paragraph boundaries can differ. Follow the source link for complete context, formatting and reuse terms.

The outline lists at most 100 section names. The tool samples one passage per section first when no query is provided. A keyword search orders paragraphs by distinct query-token overlap with source order breaking ties. A displayed excerpt may omit later matches. Limitation cues are English keyword hits. They can include other authors' work. Quotes search the entire selected section independently of passage ranking. Paragraphs count from one in the extracted text. Offsets count from zero in UTF-16 units after whitespace normalization. A quote can be missed when split across paragraphs, encoded differently or outside the extracted body.

**Bibliographic checks.** [Crossref REST](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) is queried by exact DOI, with [DataCite](https://support.datacite.org/docs/api-get-doi) as fallback. The tool checks returned identifiers before using metadata. No title-based substitution occurs. A DOI-only lookup returns doi_found when successful. Supplied fields are compared after Unicode, case, whitespace and basic punctuation normalization. The first author's surname and complete venue are compared literally after normalization. Crossref print, online, published and issued years are accepted.

- supplied_fields_match covers only the fields provided. metadata_mismatch flags a difference. incomplete means a requested field is unavailable without a known mismatch.
- not_found requires both providers to return HTTP 404. unavailable covers unresolved errors. Neither proves fabrication.
- The optional citing DOI is checked against Crossref's deposited reference DOIs. listed means an exact match. not_observed means other DOI references were available. unknown indicates no usable DOI list. The list may be incomplete.
- located and not_located refer only to text presence. unavailable means the body could not be confirmed. No status certifies claim support, retraction status or peer review.

For a live smoke test run `node mcp-server/tests/connect.mjs --p4` after building. It checks [Piwowar et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC1817752/), a quotation from Results, a cited DOI, a deliberately incorrect year and a DataCite record. The default tests use simulated responses.

## Multi-source index

Each named index is an on-demand sample. Four parallel requests use the existing open-access clients. The name stays local. The query goes to the chosen providers. Search semantics, coverage, licensing and ranking differ across services.

- [OpenAlex](https://help.openalex.org/api/) uses keyword search with open-access and retraction filters.
- [arXiv](https://info.arxiv.org/help/api/user-manual.html) uses a quoted all-fields query ordered by relevance. Preprints may change or later appear in journals.
- [Europe PMC](https://europepmc.org/RestfulWebService) uses a phrase search with an open-access filter and excludes retracted publication types.
- [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/rest-api-filters/) uses a CC BY 4.0 license filter. The client also checks for an active Creative Commons version-of-record license. License coverage and access can change.

**Identity and ranking.** Use normalized DOI first. Collapse arXiv identifiers and corresponding 10.48550/arXiv DOIs across version suffixes when a different publication DOI is absent. Otherwise retain source IDs. Titles alone never merge records. Preprints and publications may remain separate. Identical DOIs, including potentially incorrect provider assignments, are grouped. Each provider contributes once per ID to [reciprocal rank fusion](https://www.elastic.co/guide/en/elasticsearch/reference/current/rrf.html), using 1 / (60 + rank) with ranks starting at one among eligible provider results. Ties use the record ID. A higher score measures retrieval agreement, not research quality. The first fresh result by provider rank supplies the displayed title. Inspect alternate titles, dates, links and retained evidence in sources.

**Storage and reproduction.** The server stores bounded batches in SQLite, scans one named index at a time and keeps up to 20 author names per record. Abstract excerpts are limited to 1,200 characters with a conservative CC BY or CC0 license check. There are no PDF downloads. Offline search applies all normalized query tokens across titles, retained author names, IDs and available excerpts. An exact DOI query bypasses token matching. The review tools use their own screening rules. Record index name, revision, query, source counts and dates. Refresh bypasses the server's HTTP cache, checks the revision again at commit and preserves failed batches with an explicit status. Old revisions cannot be retrieved after replacement.

Run `node mcp-server/tests/connect.mjs --index` after building to exercise live providers, re-open a temporary index from a second MCP process, review the same revision and remove it. Offline tests simulate outages, duplicate IDs, failed refreshes and stale edits.

## Living review methods

[Cochrane Handbook chapter 21](https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-21) informed our choice of a repeated search protocol and explicit update interval. [PRISMA-LSR](https://www.bmj.com/content/387/bmj-2024-079183) informed the version history, timing and change report. The tools support exploratory surveillance. A systematic review also needs comprehensive searches, human eligibility decisions, appraisal and documented synthesis.

**Protocol.** Copy the named index, its provider settings and optional local screening filters. The baseline timestamp for calculating the next due date is the index retrieval time. Refresh uses the same query and provider settings without modifying the named index. The due date advances on a saved refresh, including partial refreshes. Inspect source timestamps and retry incomplete coverage. Total failure leaves the last version intact. The 30-day default is a design choice. Adjust the interval to the pace of the field.

**Interpretation.** Version 1 counts all included IDs as added. Subsequent versions compare the entire included set to the preceding version before paging. A change includes provider metadata differences or a different set of contributing sources. Provider order, rank and timestamps alone are ignored. A newly observed record may be old. Missing IDs may reflect ranking, altered eligibility or coverage. Automatically derived themes can vary across versions. Supply fixed themes to compare a consistent vocabulary. Check methods, limitations and full text before changing conclusions.

**Reproducibility.** Reads return the stored evidence and report. The history includes creation time, revision, coverage and counts. Keep the code commit alongside exported results since screening implementations can change. Network calls happen outside SQLite write transactions. A second revision check prevents stale results from overwriting a concurrent refresh. Refresh remains a deliberate user operation. No unattended monitoring is installed.

The live check `node mcp-server/tests/connect.mjs --index` creates and refreshes a temporary review, checks its baseline in a second process and deletes the temporary data. Tests in `mcp-server/tests/living.test.ts` simulate changes, outages and overlapping edits.
