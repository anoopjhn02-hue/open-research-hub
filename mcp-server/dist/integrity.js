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
            for (const x of list(w["update-to"]))
                if (x?.type === "retraction")
                    add("retraction", doiId(x.DOI), id);
            for (const x of list(w["updated-by"]))
                if (x?.type === "retraction")
                    add("retraction", id, doiId(x.DOI));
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
    return out;
}
