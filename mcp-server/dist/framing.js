import { z } from "zod";
import { hybridSchema, hybridSearch } from "./hybrid.js";
import { LibraryError } from "./personal.js";
import { words } from "./semantic.js";
export const topicsInput = z.strictObject({
    query: hybridSchema.shape.query,
    domain: hybridSchema.shape.domain,
    limit: z.number().int().min(1).max(10).optional(),
});
const generic = new Set("approach review systematic case across among between toward towards evidence role impact effects effect development application international conference journal data method methods use used assessment evaluation model models framework design perspective perspectives implications applications via under insights".split(" "));
export async function exploreTopics(input) {
    const { query, domain, limit = 10 } = topicsInput.parse(input);
    const { results: papers, unknown_terms, warning, } = await hybridSearch({ query, domain, limit });
    const excluded = new Set([
        ...words(query),
        ...generic,
        "context",
        "evaluating",
    ]);
    // Suppress simple English number variants only in suggestions, never retrieval.
    for (const token of words(query)) {
        if (token.length < 4 || !/^[a-z]+$/.test(token))
            continue;
        if (!token.endsWith("s"))
            excluded.add(token + "s");
        else if (!/(ss|is|us)$/.test(token))
            excluded.add(token.slice(0, -1));
    }
    const byTerm = new Map();
    for (const paper of papers) {
        if (paper.match !== "term_overlap")
            continue;
        for (const term of words(paper.title)) {
            if (excluded.has(term) || term.length > 60)
                continue;
            const ids = byTerm.get(term) ?? new Set();
            ids.add(paper.id);
            byTerm.set(term, ids);
        }
    }
    const directions = [...byTerm]
        .filter(([, ids]) => ids.size >= 2)
        .sort(([a, x], [b, y]) => y.size - x.size || a.localeCompare(b, "en"))
        .slice(0, 5)
        .map(([term, ids]) => ({
        term,
        paper_ids: [...ids],
        query: query.length + 1 + term.length <= 240 ? query + " " + term : term,
    }));
    return {
        papers,
        directions,
        unknown_terms,
        warning: warning ??
            (!directions.length
                ? "No repeated focus terms in the eligible titles. Broaden the search, try a synonym or inspect more papers."
                : undefined),
        scope: "Bundled titles and available abstract excerpts only. Each suggested term appears in at least two returned titles with query overlap in the title or abstract. Topic-only hits are exploratory and excluded from suggestions. Inspect the original papers. This sample cannot establish novelty or a research gap.",
    };
}
const phrase = z.string().trim().min(1).max(120);
export const questionInput = z.strictObject({
    topic: phrase,
    unit: phrase.describe("Population, case or corpus to study."),
    context: phrase.describe("Setting or time window."),
    aim: z.enum(["explore", "describe", "compare", "associate"]),
    comparator: phrase
        .optional()
        .describe("Second unit or group. Required only for compare."),
    outcome: phrase
        .optional()
        .describe("Second variable. Required for associate. Otherwise an optional focus."),
});
export async function frameQuestion(input) {
    const { topic, unit, context, aim, comparator, outcome } = questionInput.parse(input);
    if ((aim === "compare") !== Boolean(comparator))
        throw new LibraryError("Provide a comparator only for a comparison and always include it for that aim.");
    if (aim === "associate" && !outcome)
        throw new LibraryError("Specify the outcome to examine alongside the topic.");
    const normalize = (s) => s.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ");
    if (comparator && normalize(unit) === normalize(comparator))
        throw new LibraryError("Choose two distinct units to compare.");
    if (aim === "associate" && outcome && normalize(topic) === normalize(outcome))
        throw new LibraryError("Choose distinct variables to examine.");
    const focus = outcome && aim !== "associate" ? ", with a focus on " + outcome : "";
    const question = {
        explore: `What themes emerge when examining ${topic} for ${unit} in ${context}${focus}?`,
        describe: `What patterns characterize ${topic} for ${unit} in ${context}${focus}?`,
        compare: `How does ${topic} differ between ${unit} and ${comparator} in ${context}${focus}?`,
        associate: `What association, if any, exists between ${topic} and ${outcome} for ${unit} in ${context}?`,
    }[aim];
    const methods = [
        {
            method: "qualitative",
            fit: {
                explore: "Discover unexpected themes and meanings across cases.",
                describe: "Describe variation in how cases are understood.",
                compare: "Contrast accounts from both groups using a shared coding frame.",
                associate: "Explore interpretations of a possible relationship before selecting measures.",
            }[aim],
            data: "Interviews, field notes or documents with a defensible selection rationale.",
            skills: "Interpretive coding, reflexivity and time for close reading.",
            limitations: "Selected accounts cannot estimate population frequency or association strength.",
        },
        {
            method: "quantitative",
            fit: {
                explore: "Use preliminary distributions to generate hypotheses for later testing.",
                describe: "Estimate frequencies and uncertainty with a defined denominator.",
                compare: "Compare both groups on the same measure and examine baseline differences.",
                associate: "Estimate the direction, strength and uncertainty of the association.",
            }[aim],
            data: "Consistent measurements, a sampling frame and a justified sample size.",
            skills: "Measurement design, data cleaning and statistical analysis.",
            limitations: "Selection and confounding can distort estimates. Association alone cannot establish causation.",
        },
        {
            method: "mixed",
            fit: "Combine measured patterns with accounts of how they arise. Plan how to reconcile disagreements.",
            data: "Comparable qualitative and quantitative evidence covering the same question.",
            skills: "Both analysis approaches plus time to integrate results in a joint display.",
            limitations: "Separate strands without an integration strategy can leave contradictions unresolved.",
        },
        {
            method: "review",
            fit: "Synthesize existing studies when primary access is limited. Check whether they cover the target setting.",
            data: "Accessible studies, search strategy and explicit inclusion criteria.",
            skills: "Search, screening, critical appraisal and synthesis.",
            limitations: "Publication bias and incompatible definitions can restrict conclusions.",
        },
    ];
    return {
        question,
        methods,
        checks: [
            "Define the unit of analysis and a feasible time window.",
            "Confirm access, workload and training with a supervisor.",
            "Check applicable ethics, consent and data permissions before gathering evidence.",
        ],
        scope: "Editable question and unranked design options. Review fit, feasibility and disciplinary requirements before choosing a method.",
    };
}
