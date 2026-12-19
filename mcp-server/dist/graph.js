import { researchAssets } from "./library.js";
import { arxivId } from "./evidence.js";
import { doi } from "./clients.js";
export function assemble(discoveries, limit) {
    const nodes = new Map(), edges = new Map(), roots = new Set(), warnings = [];
    function add(n) {
        if (!nodes.has(n.id))
            nodes.set(n.id, n);
        return n.id;
    }
    function edge(e) {
        edges.set(JSON.stringify(e), e);
    }
    for (const result of discoveries) {
        const { identifier, paper: p } = result;
        warnings.push(...result.warnings.map((w) => identifier + " — " + w));
        const aid = arxivId(identifier);
        const key = doi(identifier);
        const root = add({
            kind: p ? "paper" : "unresolved_paper",
            id: p?.id ||
                (aid
                    ? "arxiv:" + aid
                    : /^10\./.test(key)
                        ? "doi:" + key
                        : "unresolved:" + identifier),
            label: p?.title || identifier,
            url: p?.landing_url || p?.open_access_url,
            license: p?.license,
        });
        roots.add(root);
        const source = p?.landing_url || p?.open_access_url || identifier;
        if (p) {
            const labels = [...new Set(p.authors.filter(Boolean))];
            if (labels.length > limit)
                warnings.push(identifier + " — author names limited");
            for (const name of labels.slice(0, limit)) {
                const id = add({
                    id: "name:" + name.normalize("NFC").toLowerCase(),
                    kind: "author_name",
                    label: name,
                });
                edge({
                    from: root,
                    to: id,
                    relation: "lists_author_name",
                    source,
                    detail: p.source,
                });
            }
            if (p.domain && p.domain !== "general") {
                const topic = add({
                    id: "subject:" + p.domain,
                    kind: "subject",
                    label: p.domain,
                });
                edge({
                    from: root,
                    to: topic,
                    relation: "indexed_under",
                    source,
                    detail: p.source,
                });
            }
        }
        if (result.assets.length > limit)
            warnings.push(identifier + " — asset list limited");
        for (const a of result.assets.slice(0, limit)) {
            const url = a.repository ? "https://github.com/" + a.repository : a.url;
            const id = add({
                id: a.repository ? "github:" + a.repository.toLowerCase() : a.url,
                kind: a.kind,
                label: a.repository || a.title || url,
                url,
                license: a.license,
            });
            if (a.source === "DataCite" && a.relations) {
                for (const relation of a.relations)
                    edge({
                        from: id,
                        to: root,
                        relation,
                        source: a.metadata_url || a.url,
                        detail: a.source,
                    });
            }
            else if (a.relationship === "card_cites") {
                edge({
                    from: id,
                    to: root,
                    relation: "card_cites",
                    source: a.url,
                    detail: a.evidence,
                });
            }
            else {
                const hf = a.relationship === "listed_on_paper_page";
                edge({
                    from: root,
                    to: id,
                    relation: hf
                        ? "listed_on_paper_page"
                        : a.relationship === "hosted_at"
                            ? "hosted_at"
                            : "mentions",
                    source: hf ? a.source || source : source,
                    detail: a.url,
                });
            }
        }
    }
    return {
        roots: [...roots],
        nodes: [...nodes.values()],
        edges: [...edges.values()],
        warnings,
        scope: "Author names can be shared by different people. Mentions do not establish use or authorship. DataCite relations point from the registered object to the paper.",
    };
}
export async function researchGraph({ identifiers, limit = 8, online = false, }) {
    const records = [];
    for (const identifier of new Set(identifiers)) {
        try {
            records.push(await researchAssets(identifier, limit, online));
        }
        catch {
            records.push({
                identifier,
                paper: null,
                providers: [],
                assets: [],
                warnings: ["Discovery failed"],
                caveat: "",
            });
        }
    }
    return assemble(records, limit);
}
