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
