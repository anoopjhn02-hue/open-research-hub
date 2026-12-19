import { json } from "./http.js";
import { doi } from "./clients.js";
export function arxivId(input) {
    const value = input
        .trim()
        .replace(/^(?:https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf)\/|arxiv:\s*|(?:doi:|https?:\/\/doi\.org\/)?10\.48550\/arxiv\.)/i, "");
    return /^(\d{4}\.\d{4,5}|[a-z.-]+\/\d{7})(?:v\d+)?(?:\.pdf)?$/i
        .exec(value)?.[1]
        .toLowerCase();
}
export async function dataCite(input, limit) {
    const key = doi(input);
    if (!/^10\.\d{4,9}\/[^\s"\\]+$/.test(key))
        throw Error("Invalid DOI");
    const result = await json("https://api.datacite.org/dois", {
        query: 'relatedIdentifiers.relatedIdentifier:"' + key + '"',
        "page[size]": String(Math.min(100, Math.max(20, limit * 2))),
    });
    if (!Array.isArray(result?.data))
        throw Error("Missing DataCite results");
    const hits = [];
    for (const record of result.data) {
        const a = record.attributes;
        const kind = a?.types?.resourceTypeGeneral;
        if (!["Dataset", "Software"].includes(kind) ||
            !/^10\.\d{4,9}\/\S+$/.test(record.id))
            continue;
        const relations = (a.relatedIdentifiers ?? [])
            .filter((r) => r.relatedIdentifierType === "DOI" &&
            typeof r.relatedIdentifier === "string" &&
            doi(r.relatedIdentifier) === key &&
            typeof r.relationType === "string")
            .map((r) => r.relationType);
        if (!relations.length)
            continue;
        hits.push({
            kind: kind === "Dataset" ? "dataset" : "software",
            url: "https://doi.org/" + record.id,
            source: "DataCite",
            title: a.titles?.[0]?.title ?? null,
            license: a.rightsList?.[0]?.rightsIdentifier ??
                a.rightsList?.[0]?.rightsUri ??
                null,
            evidence: "DataCite record → " + relations.join(", ") + " → " + key,
            relations,
            paper_doi: key,
            metadata_url: "https://api.datacite.org/dois/" + record.id,
        });
    }
    return {
        matches: hits.slice(0, limit),
        partial: hits.length > limit || result.meta?.total > result.data.length,
    };
}
export function citationMatch(text, identifier) {
    const aid = arxivId(identifier);
    const key = aid ?? doi(identifier);
    if (!aid && !/^10\.\d{4,9}\/\S+$/.test(key))
        throw Error("Expected DOI or arXiv ID");
    const escaped = key.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
    const prefix = aid
        ? '(?:arxiv\\s*:\\s*|arxiv\\.org/(?:abs|pdf)/|10\\.48550/arxiv\\.|eprint\\s*=\\s*[{"])'
        : "(?:^|[^\\w./]|doi\\.org/)";
    const suffix = aid ? "(?:v\\d+)?(?:\\.pdf)?" : "";
    const re = new RegExp(prefix + escaped + suffix + "(?=$|[\\s,;)\\]}\"'<>?#]|\\.(?:\\s|$))", "i");
    const match = re.exec(text);
    return match
        ? {
            identifier: key,
            line: text
                .slice(0, match.index + match[0].toLowerCase().lastIndexOf(key))
                .split("\n").length,
        }
        : null;
}
export async function inspectRepository(repo, identifier) {
    if (!/^[a-z\d][a-z\d-]{0,38}\/[\w.-]{1,100}$/i.test(repo) ||
        /\/\.{1,2}$/.test(repo))
        throw Error("Invalid repository");
    citationMatch("", identifier);
    const base = "https://api.github.com/repos/" + repo;
    const meta = await json(base);
    if (meta.private !== false ||
        meta.full_name?.toLowerCase() !== repo.toLowerCase())
        throw Error("Repository mismatch");
    const checks = [];
    for (const endpoint of ["readme", "contents/CITATION.cff"]) {
        try {
            const file = await json(base + "/" + endpoint, {
                ref: meta.default_branch,
            });
            if (file.encoding !== "base64" ||
                typeof file.content !== "string" ||
                file.size > 1000000)
                throw Error("Unsupported file");
            const match = citationMatch(Buffer.from(file.content, "base64").toString("utf8"), identifier);
            checks.push({
                path: file.path,
                blob_sha: file.sha,
                url: file.html_url,
                match,
                status: match ? "identifier_found" : "not_found",
            });
        }
        catch (e) {
            const status = e instanceof Error && e.message.endsWith("HTTP 404")
                ? "missing"
                : "unavailable";
            checks.push({ path: endpoint, status });
        }
    }
    return {
        repository: meta.full_name,
        url: meta.html_url,
        archived: meta.archived,
        fork: meta.fork,
        default_branch: meta.default_branch,
        license: meta.license?.spdx_id === "NOASSERTION"
            ? null
            : (meta.license?.spdx_id ?? null),
        checks,
        identifier,
        caveat: "An identifier match establishes a reference only. Review the implementation, data instructions and license separately. Missing or unavailable files are not negative evidence.",
    };
}
