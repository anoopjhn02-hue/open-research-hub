import { doi } from "./clients.js";
import { arxivId, inspectRepository } from "./evidence.js";
import { json } from "./http.js";
import { researchAssets, mentions } from "./library.js";
export async function checkDataRecord(candidate, paperDOI, arxiv) {
    const key = doi(candidate);
    if (!/^10\.\d{4,9}\/[^\s?#]+$/.test(key))
        throw Error("Invalid dataset DOI");
    const record = (await json("https://api.datacite.org/dois/" +
        key.split("/").map(encodeURIComponent).join("/"))).data;
    if (record?.id?.toLowerCase() !== key)
        throw Error("Unexpected DataCite record");
    const a = record.attributes, type = a.types?.resourceTypeGeneral;
    const matches = (a.relatedIdentifiers ?? [])
        .filter((r) => {
        const ref = r?.relatedIdentifier;
        if (typeof ref !== "string" || !r.relationType)
            return false;
        if (r.relatedIdentifierType === "DOI" &&
            paperDOI &&
            doi(ref) === paperDOI)
            return true;
        return (!!arxiv &&
            ["arXiv", "URL", "DOI"].includes(r.relatedIdentifierType) &&
            arxivId(ref) === arxiv);
    })
        .map((r) => ({
        from: key,
        relation: r.relationType,
        to: r.relatedIdentifier,
    }));
    const status = !["Dataset", "Software"].includes(type)
        ? "unexpected_resource_type"
        : matches.length
            ? "registered_relation"
            : !paperDOI && !arxiv
                ? "missing_paper_identifier"
                : "no_matching_relation";
    return {
        status,
        doi: key,
        type,
        source: "https://doi.org/" + key,
        title: a.titles?.[0]?.title ?? null,
        rights: a.rightsList?.[0]?.rightsIdentifier ??
            a.rightsList?.[0]?.rightsUri ??
            null,
        matches,
    };
}
export async function verify({ identifier, repository, dataset_doi, }) {
    const result = await researchAssets(identifier, 5, true);
    const p = result.paper;
    const ids = [
        identifier,
        p?.id,
        p?.arxiv_url,
        p?.landing_url,
        p?.open_access_url,
        p?.doi,
    ].filter((s) => Boolean(s));
    const paperDOI = ids.map(doi).find((v) => /^10\.\d{4,9}\/\S+$/.test(v)) ?? "";
    const arxiv = ids.map(arxivId).find(Boolean);
    const repo = repository ?? result.assets.find((a) => a.repository)?.repository;
    const data = dataset_doi ??
        result.assets.find((a) => a.kind === "dataset" && a.url.startsWith("https://doi.org/"))?.url;
    const keys = [paperDOI, arxiv].filter((v) => Boolean(v));
    async function checkRepo() {
        if (!repo)
            return { status: "no_candidate" };
        if (!keys.length)
            return { status: "missing_paper_identifier", repository: repo };
        const mentioned = !!p &&
            mentions(p).some((a) => a.repository?.toLowerCase() === repo.toLowerCase());
        try {
            const first = await inspectRepository(repo, keys[0]);
            const checks = first.checks;
            if (keys.length > 1 && !checks.some((c) => c.match))
                checks.push(...(await inspectRepository(repo, keys[1])).checks);
            const cited = checks.some((c) => c.match);
            return {
                ...first,
                paper_mentions_repository: mentioned,
                status: cited
                    ? mentioned
                        ? "reciprocal_reference"
                        : "repository_cites_paper"
                    : checks.some((c) => c.status === "unavailable")
                        ? "incomplete"
                        : mentioned
                            ? "paper_mentions_repository"
                            : "no_matching_reference",
            };
        }
        catch {
            return {
                status: "unavailable",
                repository: repo,
                paper_mentions_repository: mentioned,
            };
        }
    }
    const [code, dataset] = await Promise.all([
        checkRepo(),
        data
            ? checkDataRecord(data, paperDOI, arxiv).catch(() => ({
                status: "unavailable",
                doi: data,
            }))
            : { status: "no_candidate" },
    ]);
    return {
        paper: {
            identifier,
            title: p?.title ?? null,
            doi: paperDOI || null,
            arxiv: arxiv ?? null,
            source: p?.landing_url ?? null,
        },
        code,
        dataset,
        candidates: result.assets,
        warnings: result.warnings,
        scope: "Checks one candidate per kind. A reference or registered relation does not demonstrate author endorsement, data use, executable code, or permission to reuse.",
    };
}
