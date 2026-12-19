import { z } from "zod";
import fields from "./fields.json" with { type: "json" };
import { alex, works } from "./clients.js";
import { integrity } from "./integrity.js";
import { json } from "./http.js";
import { LibraryError } from "./personal.js";
import { validDOI } from "./fulltext.js";
const id = z.number().int().positive().optional();
export const fieldSchema = z.object({
    field_id: id.describe("OpenAlex field number. Omit all arguments for the offline field directory."),
    subfield_id: id.describe("OpenAlex subfield number instead of field_id."),
    query: z
        .string()
        .trim()
        .min(1)
        .max(300)
        .optional()
        .describe("Send this query and one scope to OpenAlex. Omit for offline taxonomy only."),
    limit: z.number().int().min(1).max(12).optional(),
});
export async function searchField(input) {
    const { field_id, subfield_id, query, limit = 8 } = fieldSchema.parse(input);
    if (field_id && subfield_id)
        throw new LibraryError("Choose one field or one subfield.");
    if (!field_id && !subfield_id) {
        if (query)
            throw new LibraryError("Select a field_id or subfield_id for a live search.");
        return {
            source: "OpenAlex CC0",
            fields: fields.map(({ field_id, name }) => ({ field_id, name })),
        };
    }
    const parent = fields.find((f) => f.field_id === field_id ||
        f.subfields.some((s) => s.subfield_id === subfield_id));
    if (!parent)
        throw new LibraryError("Unknown OpenAlex scope. List the directory without a query.");
    const scope = {
        ...parent,
        subfields: parent.subfields.filter((s) => !subfield_id || s.subfield_id === subfield_id),
    };
    if (!query)
        return { source: "OpenAlex CC0", ...scope };
    const kind = subfield_id ? "subfield" : "field", number = subfield_id ?? field_id;
    const filter = "primary_topic." + kind + ".id:" + number + ",is_oa:true";
    const origin = {
        source: "OpenAlex",
        filter,
        field_id: parent.field_id,
        subfield_id,
    };
    let data;
    try {
        data = await json(works, {
            filter,
            search: query,
            per_page: String(limit),
        });
        if (!Array.isArray(data?.results))
            throw Error();
    }
    catch {
        return {
            ...origin,
            partial: true,
            results: [],
            passages: [],
            integrity_leads: [],
            total_available: null,
            sampled_count: 0,
            coverage_warning: "OpenAlex unavailable or rate limited. Coverage unknown. Retry later.",
        };
    }
    const sample = data.results.slice(0, limit);
    const total = data.meta?.count;
    const known = Number.isSafeInteger(total) && total >= data.results.length;
    const results = [];
    const ids = new Set();
    let truncated = 0;
    for (const w of sample) {
        if (w?.primary_topic?.[kind]?.id !==
            "https://openalex.org/" + kind + "s/" + number ||
            !/^https:\/\/openalex\.org\/W\d+$/.test(w?.id) ||
            (w.doi != null &&
                (typeof w.doi !== "string" || w.doi.length > 300 || !validDOI(w.doi))))
            continue;
        try {
            // Reject sparse or malformed offsets before the common decoder allocates an array.
            for (const positions of Object.values(w.abstract_inverted_index ?? {})) {
                if (!Array.isArray(positions) ||
                    positions.some((n) => !Number.isInteger(n) || n < 0 || n >= 50000))
                    throw Error();
            }
            const p = alex(w, parent.name);
            if (!p.title || ids.has(p.id))
                continue;
            ids.add(p.id);
            if (p.abstract.length > 1200)
                truncated++;
            results.push({ ...p, abstract: p.abstract.slice(0, 1200) });
        }
        catch {
            continue;
        }
    }
    const partial = !known || total > sample.length || results.length !== sample.length;
    const passages = results
        .filter((p) => p.abstract.trim())
        .map((p) => ({
        source_id: p.id,
        title: p.title.slice(0, 2000),
        section: "Abstract",
        tag: "[" + p.id + " | OpenAlex abstract excerpt]",
        text: p.abstract,
    }));
    return {
        ...origin,
        results,
        passages,
        truncated_abstracts: truncated,
        integrity_leads: integrity("openalex", sample),
        total_available: known ? total : null,
        sampled_count: sample.length,
        excluded_count: sample.length - results.length,
        partial,
        coverage_warning: partial
            ? "One bounded OpenAlex page. Totals may be unknown and ineligible, flagged, duplicate or malformed rows are excluded. Narrow the query or split by subtopic."
            : undefined,
        guidance: "Abstract excerpts only. Review original sources and any integrity leads before citing. Absence of a flag cannot rule out retraction.",
    };
}
