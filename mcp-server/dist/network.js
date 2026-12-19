import { doi, works } from "./clients.js";
import { json } from "./http.js";
import { arxivId } from "./evidence.js";
const select = "id,doi,title,publication_year,open_access,cited_by_count,is_retracted,referenced_works";
function eligible(w) {
    return (/^https:\/\/openalex.org\/W\d+$/.test(w?.id) &&
        w.open_access?.is_oa === true &&
        w.is_retracted === false);
}
async function resolve(input) {
    const id = input.trim().replace(/^https:\/\/openalex.org\//i, "");
    if (/^W\d+$/i.test(id))
        return json(works + "/" + id.toUpperCase(), { select });
    const key = doi(id);
    if (/^10\.\d{4,9}\/\S+$/.test(key))
        return json(works + "/https://doi.org/" + encodeURIComponent(key), {
            select,
        });
    const aid = arxivId(id);
    if (!aid)
        throw Error("Invalid paper identifier");
    const page = await json(works, {
        filter: "ids.arxiv:" + aid + ",is_oa:true,is_retracted:false",
        per_page: "2",
        select,
    });
    if (page.results?.length !== 1)
        throw Error("No unique open-access match");
    return page.results[0];
}
export async function citationNetwork({ identifier, direction = "both", limit = 5, }) {
    const seed = await resolve(identifier);
    if (!eligible(seed))
        throw Error("No eligible open access paper");
    const short = seed.id.split("/").pop();
    const nodes = new Map([[seed.id, seed]]);
    const warnings = [];
    const sides = direction === "both" ? ["incoming", "outgoing"] : [direction];
    const results = await Promise.allSettled(sides.map(async (side) => {
        const filter = (side === "incoming" ? "cites:" : "cited_by:") +
            short +
            ",is_oa:true,is_retracted:false";
        const page = await json(works, {
            filter,
            select,
            sort: "cited_by_count:desc",
            per_page: String(limit),
        });
        if (!Array.isArray(page.results))
            throw Error("Invalid OpenAlex response");
        return { items: page.results, total: page.meta?.count ?? null };
    }));
    const counts = {};
    results.forEach((result, i) => {
        const side = sides[i];
        if (result.status === "rejected") {
            warnings.push(side + " citation lookup unavailable");
            counts[side] = { eligible: null, returned: 0, status: "unavailable" };
            return;
        }
        const returned = new Set();
        for (const w of result.value.items.slice(0, limit)) {
            if (!eligible(w) || w.id === seed.id)
                continue;
            const from = side === "incoming" ? w : seed, to = side === "incoming" ? seed : w;
            if (!from.referenced_works?.includes(to.id)) {
                warnings.push("Unconfirmed " + side + " link omitted for " + w.id);
                continue;
            }
            nodes.set(w.id, w);
            returned.add(w.id);
        }
        counts[side] = {
            eligible: result.value.total,
            returned: returned.size,
            status: "ok",
        };
    });
    const edges = [];
    for (const w of nodes.values()) {
        for (const target of new Set(w.referenced_works ?? [])) {
            if (w.id === target || !nodes.has(target))
                continue;
            const side = w.id === seed.id
                ? "outgoing"
                : target === seed.id
                    ? "incoming"
                    : "between_neighbors";
            if (side !== "between_neighbors" && !sides.includes(side))
                continue;
            edges.push({
                from: w.id,
                to: target,
                relation: "cites",
                direction: side,
                source: w.id,
                field: "referenced_works",
            });
        }
    }
    return {
        root: seed.id,
        counts,
        nodes: [...nodes.values()].map((w) => ({
            id: w.id,
            title: w.title,
            doi: w.doi,
            year: w.publication_year,
            open_access_url: w.open_access.oa_url,
            cited_by_count: w.cited_by_count,
        })),
        edges,
        warnings,
        scope: "One hop. Highest cited open-access works per direction, excluding flagged retractions. Edges point from citing to cited work. Totals reflect indexed matches and can change.",
    };
}
