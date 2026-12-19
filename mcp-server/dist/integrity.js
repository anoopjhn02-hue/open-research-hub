import { doi } from "./clients.js";
import { validDOI } from "./fulltext.js";
const doiId = (v) => typeof v === "string" && v.length <= 300 && validDOI(v)
    ? "doi:" + doi(v)
    : undefined;
const pmcId = (r) => typeof r?.source === "string" &&
    /^[A-Z]{2,8}$/.test(r.source) &&
    /^[\w.-]{1,100}$/.test(String(r.id ?? ""))
    ? "epmc:" + r.source + ":" + r.id
    : undefined;
const list = (v) => (Array.isArray(v) ? v.slice(0, 100) : []);
export function integrity(source, records) {
    const out = [];
    const retractions = new Map();
    for (const w of records) {
        if (!w || typeof w !== "object")
            continue;
        const id = doiId(w.DOI ?? w.doi) ??
            (source === "europe_pmc"
                ? pmcId(w)
                : source === "openalex" &&
                    typeof w.id === "string" &&
                    /^(?:https:\/\/openalex.org\/)?W\d+$/i.test(w.id)
                    ? w.id
                    : undefined);
        const add = (kind, record_id, target_id) => {
            if (record_id && record_id !== target_id)
                out.push({
                    kind,
                    source,
                    priority: "high",
                    record_id,
                    ...(target_id ? { target_id } : {}),
                });
        };
        if (source === "openalex" && w.is_retracted === true)
            add("retraction", id);
        if (source === "crossref") {
            collectRetractions(w, retractions);
            for (const x of list(w.relation?.["is-preprint-of"]))
                if (doiId(x?.id))
                    add("published_version", id, doiId(x.id));
            for (const x of list(w.relation?.["has-preprint"]))
                if (id)
                    add("published_version", doiId(x?.id), id);
        }
        if (source === "europe_pmc") {
            let flagged = false;
            for (const x of list(w.commentCorrectionList?.commentCorrection)) {
                const other = doiId(x?.doi) ?? pmcId(x);
                if (x?.type === "Preprint of" && other)
                    add("published_version", id, other);
                if (x?.type === "Retraction of")
                    add("retraction", other, id);
                if (x?.type === "Retraction in") {
                    add("retraction", id, other);
                    flagged = true;
                }
            }
            if (!flagged &&
                list(w.pubTypeList?.pubType).includes("Retracted Publication"))
                add("retraction", id);
        }
    }
    return [...out, ...retractions.values()];
}
// The work is always record_id. A retraction notice is its target, never
// evidence that the notice itself has been withdrawn.
function collectRetractions(w, pairs) {
    const id = doiId(w?.DOI ?? w?.doi);
    let partial = !id;
    for (const key of ["updated-by", "update-to"]) {
        const links = w?.[key];
        if (links == null)
            continue;
        if (!Array.isArray(links) || links.length > 100)
            partial = true;
        for (const link of list(links)) {
            if (typeof link?.type !== "string")
                partial = true;
            if (link?.type !== "retraction")
                continue;
            const related = doiId(link.DOI);
            const [record_id, target_id] = key === "updated-by" ? [id, related] : [related, id];
            if (!related || record_id === target_id)
                partial = true;
            if (!record_id || record_id === target_id)
                continue;
            const pair = JSON.stringify([record_id, target_id]);
            const lead = pairs.get(pair) ?? {
                kind: "retraction",
                source: "crossref",
                priority: "high",
                record_id,
                ...(target_id ? { target_id } : {}),
            };
            if (["publisher", "retraction-watch"].includes(link.source)) {
                lead.reported_by = [
                    ...new Set([...(lead.reported_by ?? []), link.source]),
                ].sort();
            }
            pairs.set(pair, lead);
        }
    }
    return partial;
}
export function crossrefRetractions(w) {
    const pairs = new Map();
    const partial = collectRetractions(w, pairs);
    return { leads: [...pairs.values()], partial };
}
