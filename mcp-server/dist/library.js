import { arxivId, dataCite } from "./evidence.js";
import { domains } from "./clients.js";
import { latest, details } from "./tools.js";
import { json } from "./http.js";
export function mentions(p) {
    const found = new Map();
    const sourceLinks = new Set([p.landing_url, p.open_access_url].filter(Boolean));
    for (const raw of [
        p.abstract,
        ...(p.reference_urls ?? []),
        p.landing_url,
        p.open_access_url,
    ]
        .join(" ")
        .match(/https?:\/\/[^\s<>"']+/gi) ?? []) {
        try {
            const u = new URL(raw.replace(/[.,;:!?)\]}]+$/, ""));
            if (u.username || u.password || u.port)
                continue;
            const host = u.hostname.replace(/^www\./, "");
            const parts = u.pathname.slice(1).split("/");
            const [owner, repo] = parts;
            const url = "https://" + host + u.pathname;
            const fromLocation = sourceLinks.has(raw);
            const evidence = fromLocation
                ? "Paper location"
                : "Mentioned in abstract";
            if (fromLocation && host !== "github.com")
                continue;
            if (host === "doi.org" &&
                u.pathname.slice(1).toLowerCase() === p.doi?.toLowerCase())
                continue;
            if (host === "zenodo.org" &&
                p.doi?.toLowerCase() === "10.5281/zenodo." + parts[1])
                continue;
            if (!fromLocation && sourceLinks.has(url))
                continue;
            if (host === "github.com" &&
                /^[\w-]+$/.test(owner) &&
                repo &&
                /^[\w.-]+$/.test(repo) &&
                !["orgs", "topics", "search", "features", "users"].includes(owner)) {
                found.set(url, {
                    kind: "github",
                    url,
                    evidence,
                    relationship: fromLocation ? "hosted_at" : "mentions",
                    repository: owner + "/" + repo.replace(/\.git$/, ""),
                });
            }
            else if (host === "huggingface.co" && repo) {
                if (owner === "datasets")
                    found.set(url, { kind: "dataset", url, evidence });
                else if (![
                    "papers",
                    "spaces",
                    "docs",
                    "blog",
                    "collections",
                    "models",
                ].includes(owner))
                    found.set(url, { kind: "model", url, evidence });
            }
            else if ([
                "zenodo.org",
                "figshare.com",
                "osf.io",
                "dataverse.harvard.edu",
            ].includes(host) ||
                (host === "doi.org" && /^\/10\.5281\/zenodo\./i.test(u.pathname)))
                found.set(url, { kind: "archive", url, evidence });
        }
        catch {
            continue;
        }
    }
    return [...found.values()];
}
async function library(domain) {
    const keys = domain ? [domain] : Object.keys(domains);
    const pages = await Promise.allSettled(keys.map((k) => latest(k, 100)));
    const missing = keys.filter((_, i) => pages[i].status === "rejected");
    if (missing.length === keys.length)
        throw Error("Index unavailable");
    return {
        rows: pages.flatMap((p) => (p.status === "fulfilled" ? p.value : [])),
        missing,
    };
}
export async function searchLibrary({ query = "", domain, asset, limit = 8, }) {
    const { rows, missing } = await library(domain);
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = new Map();
    for (const r of rows) {
        const text = [
            r.id,
            r.title,
            r.abstract,
            r.venue,
            ...(r.reference_urls ?? []),
            r.authors.join(" "),
            r.doi,
        ]
            .join(" ")
            .toLowerCase();
        if (terms.every((t) => text.includes(t)) &&
            (!asset || mentions(r).some((a) => asset === "any" || a.kind === asset)))
            hits.set(r.id, r);
    }
    const results = [...hits.values()]
        .sort((a, b) => b.published_date.localeCompare(a.published_date))
        .slice(0, limit)
        .map((p) => ({ ...p, assets: mentions(p) }));
    return { total: hits.size, missing_domains: missing, results };
}
export async function linked(id, limit) {
    const tasks = [
        json("https://huggingface.co/api/papers/" + id),
        ...["datasets", "models"].map((k) => json("https://huggingface.co/api/" + k, {
            filter: "arxiv:" + id,
            limit: String(limit),
        })),
    ];
    const [page, ...groups] = await Promise.allSettled(tasks);
    const assets = [], warnings = [];
    if (page.status === "fulfilled" &&
        page.value.id === id &&
        typeof page.value.githubRepo === "string") {
        for (const a of mentions({ abstract: page.value.githubRepo }))
            if (a.kind === "github")
                assets.push({
                    ...a,
                    relationship: "listed_on_paper_page",
                    source: "https://huggingface.co/papers/" + id,
                    evidence: "Hugging Face paper page " + id,
                });
    }
    else if (page.status === "rejected")
        warnings.push("No accessible Hugging Face paper page");
    groups.forEach((group, i) => {
        const kind = i ? "model" : "dataset";
        if (group.status === "rejected" || !Array.isArray(group.value)) {
            warnings.push(kind + " lookup unavailable");
            return;
        }
        for (const r of group.value) {
            if (!r.tags?.includes("arxiv:" + id) || !/^[-\w.]+\/[-\w.]+$/.test(r.id))
                continue;
            assets.push({
                kind,
                url: "https://huggingface.co/" + (i ? "" : "datasets/") + r.id,
                relationship: "card_cites",
                evidence: "Card cites arxiv:" + id,
            });
        }
    });
    return { assets, warnings };
}
export async function researchAssets(identifier, limit = 5, online = true) {
    const raw = identifier.trim();
    const key = raw.replace(/^https?:\/\/doi.org\//i, "doi:").toLowerCase();
    const rows = await library()
        .then((l) => l.rows)
        .catch(() => []);
    const rawAid = arxivId(raw);
    const local = rows.find((p) => [p.id, p.doi, p.arxiv_url, p.landing_url, p.open_access_url].some((v) => v && (v.toLowerCase() === key || (rawAid && arxivId(v) === rawAid))));
    const warnings = [];
    const paper = local ??
        (online ? await details(rawAid || raw).catch(() => undefined) : undefined);
    if (!paper)
        warnings.push(online ? "Paper metadata unavailable" : "No exact match in the snapshot");
    const assets = paper ? mentions(paper) : [];
    const arxiv = rawAid ||
        [
            paper?.id,
            paper?.doi,
            paper?.arxiv_url,
            paper?.landing_url,
            paper?.open_access_url,
        ]
            .map((v) => arxivId(v || ""))
            .find(Boolean);
    const paperDoi = paper?.doi || (key.startsWith("doi:") ? key.slice(4) : key);
    const providers = [];
    if (online && arxiv && /^\d/.test(arxiv)) {
        providers.push("Hugging Face");
        const extra = await linked(arxiv, limit);
        assets.push(...extra.assets);
        warnings.push(...extra.warnings);
    }
    if (online && /^10\.\d{4,9}\/\S+$/.test(paperDoi)) {
        providers.push("DataCite");
        try {
            const extra = await dataCite(paperDoi, limit);
            assets.push(...extra.matches);
            if (extra.partial)
                warnings.push("DataCite results limited to a sample");
        }
        catch {
            warnings.push("DataCite unavailable");
        }
    }
    return {
        identifier,
        providers,
        paper: paper ?? null,
        assets: [...new Map(assets.map((a) => [a.url, a])).values()],
        warnings,
        caveat: "Mentions and citations do not prove authorship, reproducibility, access or reuse rights. Check the README, citation and license. No matches does not mean no code exists.",
    };
}
