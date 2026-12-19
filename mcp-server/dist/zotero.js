import { z } from "zod";
import { LibraryError, key, paper, save, fields } from "./personal.js";
export const page = {
    offset: z.number().int().min(0).max(1000000).optional(),
    limit: z.number().int().min(1).max(25).optional(),
};
export const lookup = z.object({
    ...page,
    query: z.string().trim().min(1).max(200).optional(),
    collection_key: key.optional(),
});
export const selection = z.object({
    keys: z.array(key).min(1).max(25),
    collection: fields.collection,
    tags: fields.tags,
});
const envelope = z.object({ key, data: z.record(z.string(), z.unknown()) });
async function request(path, params) {
    if (process.env.RESEARCH_HUB_ZOTERO !== "local")
        throw new LibraryError("Set RESEARCH_HUB_ZOTERO=local and enable the Zotero Desktop local API.");
    const url = new URL("http://127.0.0.1:23119/api/users/0/" + path);
    url.search = new URLSearchParams({ ...params, format: "json" }).toString();
    try {
        const r = await fetch(url, {
            redirect: "error",
            signal: AbortSignal.timeout(8000),
            headers: { "Zotero-API-Version": "3" },
        });
        if (!r.ok)
            throw Error();
        const rows = z
            .array(envelope)
            .max(25)
            .parse(await r.json());
        const count = r.headers.get("Total-Results");
        const next = Number(params.start || 0) + rows.length;
        return {
            rows,
            next_offset: rows.length &&
                (count === null
                    ? rows.length === Number(params.limit)
                    : next < Number(count))
                ? next
                : null,
        };
    }
    catch {
        throw new LibraryError("Zotero unavailable or invalid response. Open Zotero Desktop and enable the local API under Settings > Advanced.");
    }
}
export async function collections({ offset = 0, limit = 10, }) {
    const { rows, next_offset } = await request("collections", {
        start: String(offset),
        limit: String(limit),
    });
    return {
        results: rows.map(({ key, data }) => ({
            key,
            name: String(data.name ?? "").slice(0, 300),
            parent: keySchema(data.parentCollection),
        })),
        next_offset,
    };
}
function keySchema(value) {
    return key.safeParse(value).data ?? null;
}
function citation({ key: zotero, data: d }) {
    if (typeof d.itemType !== "string" ||
        ["attachment", "annotation", "note"].includes(d.itemType) ||
        d.deleted ||
        d.parentItem)
        return [];
    const authors = z
        .array(z.object({
        creatorType: z.string(),
        firstName: z.string().optional(),
        lastName: z.string().optional(),
        name: z.string().optional(),
    }))
        .safeParse(d.creators)
        .data?.filter((c) => c.creatorType === "author")
        .map((c) => (c.name || [c.firstName, c.lastName].filter(Boolean).join(" "))
        .trim()
        .slice(0, 200))
        .filter(Boolean)
        .slice(0, 100);
    const year = String(d.date ?? "").match(/\b[1-2]\d{3}\b/)?.[0];
    const parsed = paper.safeParse({
        title: d.title,
        authors,
        year: year ? Number(year) : undefined,
        doi: paper.shape.doi.safeParse(d.DOI).data,
        url: paper.shape.url.safeParse(d.url).data,
    });
    return parsed.success ? [{ ...parsed.data, zotero }] : [];
}
export async function items(input) {
    const { query, collection_key, offset = 0, limit = 10 } = lookup.parse(input);
    const path = (collection_key ? "collections/" + collection_key + "/" : "") + "items/top";
    const { rows, next_offset } = await request(path, {
        start: String(offset),
        limit: String(limit),
        ...(query ? { q: query, qmode: "titleCreatorYear" } : {}),
    });
    const results = rows.flatMap(citation);
    return { results, next_offset, excluded: rows.length - results.length };
}
export async function importItems(input) {
    const { keys, ...meta } = selection.parse(input);
    const wanted = [...new Set(keys)];
    const { rows } = await request("items/top", {
        itemKey: wanted.join(","),
        limit: "25",
    });
    const valid = rows.flatMap(citation).filter((p) => wanted.includes(p.zotero));
    if (valid.length !== wanted.length ||
        new Set(valid.map((p) => p.zotero)).size !== wanted.length)
        throw new LibraryError("Selection missing or unsupported. Search Zotero again. Nothing imported.");
    return save(valid, meta);
}
