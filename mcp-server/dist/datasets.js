import { community, licenses, landing } from "./community.js";
import { json } from "./http.js";
import { doi } from "./clients.js";
function license(input) {
    if (typeof input !== "string")
        return;
    const value = input.toLowerCase().trim();
    const key = value === "cc-zero" || value === "cc0" ? "cc0-1.0" : value;
    if (licenses.some((l) => l === key))
        return key;
    if (/^https?:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\/(legalcode\/?)?$/.test(value))
        return "cc0-1.0";
    const cc = /^https?:\/\/creativecommons\.org\/licenses\/(by|by-sa)\/4\.0\/(legalcode\/?)?$/.exec(value);
    return cc ? "cc-" + cc[1] + "-4.0" : undefined;
}
function key(input) {
    if (typeof input !== "string")
        return;
    const k = doi(input);
    return /^10\.\d{4,9}\/[^\s?#]+$/.test(k) ? k : undefined;
}
function clean(input) {
    return typeof input === "string"
        ? input
            .replace(/<[^>]*>/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 280)
        : "";
}
function local(query) {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return community
        .filter((r) => {
        const text = [r.title, r.domain, r.id, r.doi, ...r.keywords]
            .join(" ")
            .toLowerCase();
        return terms.every((t) => text.includes(t));
    })
        .map((r) => ({
        ...r,
        url: landing(r.provider, r.id),
        source: "community",
        access: "previously_checked",
    }));
}
async function search(source, query, limit) {
    if (source === "community")
        return local(query);
    const n = String(Math.min(50, Math.max(10, limit * 3)));
    const hits = [];
    const phrase = query.replace(/["\\]/g, " ").trim();
    if (!phrase)
        return [];
    if (source === "zenodo") {
        const data = await json("https://zenodo.org/api/records", {
            q: '"' + phrase + '"',
            type: "dataset",
            access_right: "open",
            size: String(Math.max(10, limit)),
        });
        for (const item of data.hits.hits) {
            const m = item.metadata;
            const l = license(m?.license?.id);
            const title = clean(m?.title);
            if (!l ||
                !title ||
                m?.access_right !== "open" ||
                m.resource_type?.type !== "dataset" ||
                !/^[1-9]\d*$/.test(String(item.id)))
                continue;
            hits.push({
                source,
                title,
                license: l,
                access: "open",
                doi: key(item.doi || m.doi),
                url: landing(source, String(item.id)),
            });
        }
    }
    else if (source === "huggingface") {
        const data = await json("https://huggingface.co/api/datasets", {
            search: query,
            limit: n,
            full: "true",
        });
        for (const item of data) {
            const tags = (item.tags ?? []).filter((s) => s.startsWith("license:"));
            const l = tags.length === 1 ? license(tags[0].slice(8)) : undefined;
            if (!l ||
                item.gated !== false ||
                item.private !== false ||
                item.disabled ||
                !/^[\w-][\w.-]*\/[\w-][\w.-]*$/.test(item.id))
                continue;
            hits.push({
                source,
                title: clean(item.cardData?.pretty_name) || item.id,
                license: l,
                access: "ungated",
                url: landing(source, item.id),
                doi: key(item.doi),
            });
        }
    }
    else {
        const data = await json("https://api.datacite.org/dois", {
            query: 'titles.title:"' + phrase + '"',
            "resource-type-id": "dataset",
            "page[size]": n,
        });
        for (const item of data.data) {
            const a = item.attributes, k = key(item.id), rights = a?.rightsList;
            if (a?.types?.resourceTypeGeneral !== "Dataset" ||
                !k ||
                rights?.length !== 1)
                continue;
            const l = license(rights[0].rightsUri || rights[0].rightsIdentifier), title = clean(a.titles?.[0]?.title);
            if (!l || !title)
                continue;
            hits.push({
                source,
                title,
                license: l,
                access: "unconfirmed",
                doi: k,
                url: "https://doi.org/" + k,
            });
        }
    }
    return hits;
}
export async function discover({ query, online = false, include_unconfirmed = false, limit = 8, }) {
    const providers = online
        ? [
            "zenodo",
            "huggingface",
            ...(include_unconfirmed ? ["datacite"] : []),
        ]
        : ["community"];
    const batches = await Promise.allSettled(providers.map((p) => search(p, query, limit)));
    const warnings = [];
    const groups = batches.map((b, i) => {
        if (b.status === "fulfilled")
            return b.value;
        warnings.push(providers[i] + " unavailable");
        return [];
    });
    const results = [], seen = new Set();
    for (let i = 0; i < Math.max(...groups.map((g) => g.length)); i++) {
        for (const group of groups) {
            const r = group[i];
            if (!r || seen.has(r.url) || (r.doi && seen.has(r.doi)))
                continue;
            seen.add(r.url);
            if (r.doi)
                seen.add(r.doi);
            results.push(r);
        }
    }
    return {
        providers,
        results: results.slice(0, limit),
        warnings,
        scope: "Metadata only. Recheck license, access and third-party rights at the source. Community checks are dated. DataCite licensing alone does not establish public file access. Searches sample a single page per provider.",
    };
}
