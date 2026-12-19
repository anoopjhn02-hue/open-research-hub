import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { doi } from "./clients.js";
import { validDOI } from "./fulltext.js";
import { LibraryError } from "./personal.js";
import { bundledPapers } from "./semantic.js";
const files = {
    apa: "apa.csl",
    ieee: "ieee.csl",
    mla: "modern-language-association.csl",
};
const text = (max) => z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^<>\p{Cc}]+$/u);
const id = text(500);
const name = z.union([
    z.strictObject({ family: text(200), given: text(200).optional() }),
    z.strictObject({ literal: text(300) }),
]);
const article = z.strictObject({
    id,
    // Permit simple numeric inequalities, without admitting processor markup.
    title: z
        .string()
        .trim()
        .min(1)
        .max(2000)
        .refine((s) => {
        if (/<[A-Za-z][^<>]*>/.test(s))
            return false;
        const stripped = s
            .replace(/(?<=\d)\s*[<>]\s*(?=\p{L}(?!\p{L}))/gu, "")
            .replace(/[<>]\s*(?=\d)/g, "");
        return !/[<>\p{Cc}]/u.test(stripped);
    }),
    authors: z.array(name).max(100).optional(),
    year: z.number().int().min(1000).max(9999).optional(),
    venue: text(500).optional(),
    volume: text(50).optional(),
    issue: text(50).optional(),
    pages: text(100).optional(),
    doi: text(300).refine(validDOI).optional(),
    url: text(2048)
        .refine((value) => {
        if (!/^https?:\/\/[^/]/i.test(value) || /[\s\\]/.test(value))
            return false;
        try {
            const url = new URL(value);
            return !url.username && !url.password;
        }
        catch {
            return false;
        }
    })
        .optional(),
});
export const styleSchema = z.strictObject({
    style: z.enum(["apa", "ieee", "mla"]),
    items: z.array(article).min(1).max(25).optional(),
    paper_ids: z.array(id).min(1).max(25).optional(),
});
async function snapshot(ids) {
    const catalog = new Map((await bundledPapers()).map((p) => [p.id, p]));
    return ids.map((key) => {
        const p = catalog.get(key);
        if (!p)
            throw new LibraryError("Unknown bundled ID. Check the current snapshot.");
        const year = Number(p.published_date?.slice(0, 4));
        const item = article.safeParse({
            id: key,
            title: p.title.replace(/<\/?i>/g, ""),
            authors: p.authors.map((literal) => ({ literal })),
            year: year || undefined,
            venue: p.venue || undefined,
            doi: p.doi || undefined,
            url: p.landing_url || p.open_access_url || undefined,
        });
        if (!item.success)
            throw new LibraryError("Supply checked article metadata manually for this record.");
        return item.data;
    });
}
function warnings(r, fromSnapshot) {
    const result = [];
    if (fromSnapshot)
        result.push("Check article type, author order and venue against the original. Display names are kept literally.");
    if (!r.authors?.length)
        result.push("Missing authors.");
    for (const field of ["year", "venue", "volume", "issue", "pages"])
        if (!r[field])
            result.push("Missing " + field + ". Check whether it applies.");
    if (!r.doi && !r.url)
        result.push("Missing DOI and URL.");
    return result;
}
// Only locally shipped styles and locale data can reach the processor.
const asset = (file) => readFile(new URL("../../csl/" + file, import.meta.url), "utf8");
export async function formatCitations(input) {
    const { style, items, paper_ids } = styleSchema.parse(input);
    if (Boolean(items) === Boolean(paper_ids))
        throw new LibraryError("Choose either items or paper_ids.");
    const rows = items ?? (await snapshot(paper_ids));
    const ids = rows.map((r) => r.id);
    const dois = rows.flatMap((r) => (r.doi ? [doi(r.doi)] : []));
    if (new Set(ids).size !== ids.length || new Set(dois).size !== dois.length)
        throw new LibraryError("Use unique record IDs and DOIs.");
    // Do not expose arbitrary user IDs to the processor's object-key registry.
    const records = rows.map((r, i) => ({
        id: "item" + i,
        type: "article-journal",
        title: r.title,
        ...(r.authors?.length ? { author: r.authors } : {}),
        ...(r.year ? { issued: { "date-parts": [[r.year]] } } : {}),
        "container-title": r.venue,
        volume: r.volume,
        issue: r.issue,
        page: r.pages,
        DOI: r.doi ? doi(r.doi) : undefined,
        URL: r.doi ? undefined : r.url,
    }));
    const registry = new Map(records.map((r) => [r.id, r]));
    const [xml, locale] = await Promise.all([
        asset(files[style]),
        asset("locales-en-US.xml"),
    ]);
    const CSL = createRequire(import.meta.url)("citeproc");
    const engine = new CSL.Engine({
        retrieveLocale: () => locale,
        retrieveItem: (key) => registry.get(key),
    }, xml, "en-US");
    engine.setOutputFormat("text");
    engine.updateItems(records.map((r) => r.id));
    const citations = records.map((r, i) => ({
        id: ids[i],
        in_text: String(engine.makeCitationCluster([{ id: r.id }])).trim(),
        warnings: warnings(rows[i], !!paper_ids),
    }));
    const [params, entries] = engine.makeBibliography();
    const keys = new Map(records.map((r, i) => [r.id, ids[i]]));
    const bibliography_ids = params.entry_ids.map(([key]) => keys.get(key));
    if (entries.length !== rows.length || bibliography_ids.some((id) => !id))
        throw new LibraryError("Could not align formatted references with the supplied records.");
    return {
        style,
        citations,
        bibliography_ids,
        bibliography: entries.map((entry) => entry.trim()),
        scope: "Offline journal article drafts, plain text. Check title casing, typography, metadata, and required edition. No publication or claim verification. In-text markers are standalone examples in input order. Bibliography IDs follow style order.",
        processor: "citeproc-js by Frank Bennett (CPAL 1.0). Citation Style Language styles and US English locale (CC BY-SA 3.0).",
    };
}
