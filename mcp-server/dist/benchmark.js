import { createHash } from "node:crypto";
import { z } from "zod";
import { domains, paper } from "./clients.js";
import { createIndex } from "./semantic.js";
import { analyze } from "./review.js";
import { assessQuality, checklist, studyDesign } from "./quality.js";
import raw from "./benchmark-cases.json" with { type: "json" };
export const benchmarkSchema = z.object({
    suite: z.enum(["all", "retrieval", "screening", "quality"]).optional(),
    include_cases: z.boolean().optional(),
});
function ratio(n, d) {
    return d ? n / d : null;
}
function rate(correct, total) {
    return { correct, total, rate: ratio(correct, total) };
}
// Binary qrels. A duplicate result consumes a rank but cannot earn another hit.
export function rankingMetrics(ranked, relevant, k = 3) {
    if (!Number.isSafeInteger(k) || k < 1)
        throw Error("Expected a positive cutoff");
    const unseen = new Set(relevant);
    const count = unseen.size;
    let hits = 0, dcg = 0, ideal = 0, rr = 0;
    for (let i = 0; i < Math.min(count, k); i++)
        ideal += 1 / Math.log2(i + 2);
    for (let i = 0; i < Math.min(k, ranked.length); i++) {
        if (!unseen.delete(ranked[i]))
            continue;
        if (!hits)
            rr = 1 / (i + 1);
        hits++;
        dcg += 1 / Math.log2(i + 2);
    }
    return {
        precision: hits / k,
        recall: ratio(hits, count),
        reciprocal_rank: count ? rr : null,
        ndcg: ratio(dcg, ideal),
    };
}
export function binaryMetrics(expected, predicted) {
    if (expected.length !== predicted.length)
        throw Error("Label count mismatch");
    let tp = 0, fp = 0, tn = 0, fn = 0;
    for (let i = 0; i < expected.length; i++) {
        if (typeof expected[i] !== "boolean" || typeof predicted[i] !== "boolean")
            throw Error("Expected boolean labels");
        if (expected[i])
            predicted[i] ? tp++ : fn++;
        else
            predicted[i] ? fp++ : tn++;
    }
    return {
        tp,
        fp,
        tn,
        fn,
        precision: ratio(tp, tp + fp),
        recall: ratio(tp, tp + fn),
        f1: ratio(2 * tp, 2 * tp + fp + fn),
        accuracy: ratio(tp + tn, expected.length),
    };
}
const text = z.string().trim().min(1);
const domain = z.enum(Object.keys(domains));
const year = z.number().int().min(1000).max(2100);
const frozen = z.object({
    version: text,
    documents: z
        .array(z.object({
        id: text,
        title: text,
        abstract: z.string().optional(),
        year: year.optional(),
        domain: domain.optional(),
        doi: text.optional(),
    }))
        .min(1),
    retrieval: z
        .array(z.object({
        id: text,
        query: text,
        domain: domain.optional(),
        relevant: z.array(text),
    }))
        .min(1),
    screening: z
        .array(z.object({
        id: text,
        query: text,
        year_from: year.optional(),
        year_to: year.optional(),
        exclude: z.array(text).optional(),
        included: z.array(text),
    }))
        .min(1),
    quality: z
        .array(z.object({
        id: text,
        study_design: studyDesign,
        text,
        criterion: text,
        paragraph: z.number().int().positive().nullable(),
        negated: z.boolean().optional(),
    }))
        .min(1),
});
export function validateFixture(input) {
    const data = frozen.parse(input);
    const documents = new Map(data.documents.map((d) => [d.id, d]));
    for (const group of [
        data.documents,
        data.retrieval,
        data.screening,
        data.quality,
    ]) {
        if (new Set(group.map((c) => c.id)).size !== group.length)
            throw Error("Duplicate fixture ID");
    }
    for (const c of [...data.retrieval, ...data.screening]) {
        const ids = "relevant" in c ? c.relevant : c.included;
        if (new Set(ids).size !== ids.length ||
            ids.some((id) => !documents.has(id)))
            throw Error("Invalid document labels for " + c.id);
        if ("domain" in c &&
            c.domain &&
            ids.some((id) => documents.get(id)?.domain !== c.domain))
            throw Error("Domain mismatch for " + c.id);
    }
    for (const c of data.quality) {
        const paragraphs = c.text
            .split(/\r\n?|\n/)
            .filter((line) => line.trim() && !/^#{1,6}\s/.test(line.trim()));
        if ((c.paragraph === null ? c.negated : c.paragraph > paragraphs.length) ||
            !checklist(c).criteria.some((q) => q.id === c.criterion))
            throw Error("Invalid quality label for " + c.id);
    }
    return data;
}
function retrieval(data, detail) {
    const k = 3;
    const lookup = createIndex(data.documents.map((d) => paper({
        id: d.id,
        title: d.title,
        abstract: d.abstract,
        authors: [],
        source: "fixture",
    }, d.domain ?? "general")));
    const cases = data.retrieval.map(({ id, query, domain, relevant }) => {
        const ranked = lookup({ query, domain, limit: k }).results.map((r) => String(r.id));
        return { id, relevant, ranked, ...rankingMetrics(ranked, relevant, k) };
    });
    const judged = cases.filter((c) => c.relevant.length > 0);
    const empty = cases.filter((c) => c.relevant.length === 0);
    const mean = (key) => ratio(judged.reduce((sum, c) => sum + (c[key] ?? 0), 0), judged.length);
    return {
        queries: cases.length,
        judged_queries: judged.length,
        k,
        precision_at_k: mean("precision"),
        recall_at_k: mean("recall"),
        mrr_at_k: mean("reciprocal_rank"),
        ndcg_at_k: mean("ndcg"),
        abstention: rate(empty.filter((c) => c.ranked.length === 0).length, empty.length),
        cases: detail ? cases : undefined,
    };
}
function screening(data, detail) {
    const expected = [], predicted = [];
    const cases = data.screening.map(({ id, included, ...p }) => {
        const report = analyze(data.documents, {
            ...p,
            limit: data.documents.length,
        });
        if (!("evidence" in report))
            throw Error("Screening evidence missing");
        const observed = report.evidence.map((e) => e.id).sort();
        for (const doc of data.documents) {
            expected.push(included.includes(doc.id));
            predicted.push(observed.includes(doc.id));
        }
        return {
            id,
            included,
            observed,
            missed: included.filter((i) => !observed.includes(i)),
            extra: observed.filter((i) => !included.includes(i)),
        };
    });
    return {
        queries: cases.length,
        ...binaryMetrics(expected, predicted),
        cases: detail ? cases : undefined,
    };
}
async function quality(data, detail) {
    const cases = [];
    for (const { id, study_design, text, criterion, paragraph, negated = false, } of data.quality) {
        const result = await assessQuality({ study_design, text });
        const check = result.criteria.find((c) => c.id === criterion);
        if (!check)
            throw Error("Missing assessment criterion");
        const observed = check.evidence.map((e) => e.paragraph);
        cases.push({
            id,
            criterion,
            paragraph,
            observed,
            negated,
            flagged: check.evidence.some((e) => e.possible_negation),
            found: check.status === "cue_found",
        });
    }
    const positive = cases.filter((c) => c.paragraph !== null);
    return {
        examples: cases.length,
        cue: binaryMetrics(cases.map((c) => c.paragraph !== null), cases.map((c) => c.found)),
        negation: binaryMetrics(positive.map((c) => c.negated), positive.map((c) => c.flagged)),
        locator: rate(positive.filter((c) => c.observed.includes(c.paragraph)).length, positive.length),
        cases: detail ? cases : undefined,
    };
}
function digest(value) {
    return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export async function runBenchmark(input = {}) {
    const { suite = "all", include_cases = false } = benchmarkSchema.parse(input);
    const data = validateFixture(raw);
    return {
        fixture_version: data.version,
        fixture_sha256: digest(raw),
        corpus_sha256: digest(raw.documents),
        scope: "Frozen synthetic regression cases only. Retrieval averages include zero hits and report empty relevance separately. Screening pools document decisions. Negation and locator denominators use labeled positive passages. Undefined rates are null. No scientific validity or field accuracy claim.",
        retrieval: suite === "all" || suite === "retrieval"
            ? retrieval(data, include_cases)
            : undefined,
        screening: suite === "all" || suite === "screening"
            ? screening(data, include_cases)
            : undefined,
        quality: suite === "all" || suite === "quality"
            ? await quality(data, include_cases)
            : undefined,
    };
}
