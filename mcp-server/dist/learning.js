import { z } from "zod";
import { LibraryError } from "./personal.js";
import { mappingInput, resolvePassages } from "./trace-input.js";
import { mapClaims, verifyTrace } from "./trace.js";
export const cardsSchema = mappingInput.omit({ limit: true });
export const vivaSchema = cardsSchema.extend({
    reveal: z
        .boolean()
        .optional()
        .describe("Show evidence cues after an oral attempt."),
});
async function practice(input) {
    const { passages, source_scope } = await resolvePassages(input);
    const { mappings } = mapClaims({ claims: input.claims, passages, limit: 1 });
    const gaps = [];
    const items = mappings.map(({ claim, candidates }) => {
        const best = candidates[0];
        if (!best) {
            gaps.push(claim.id);
            return { claim, trace: undefined, cautions: [] };
        }
        const { trace, cautions } = best;
        if (verifyTrace({ trace, passages }).status !== "matched")
            throw new LibraryError("Check the source passage before practising.");
        return { claim, trace, cautions };
    });
    return { items, gaps, source_scope };
}
function review(cautions) {
    return [
        cautions.includes("negation")
            ? "Check negation. Does the wording reverse the proposed claim?"
            : "",
        cautions.includes("number_mismatch")
            ? "Reconcile the numbers and units before citing this passage."
            : "",
        "Does the evidence support, challenge or leave the claim unresolved?",
    ]
        .filter(Boolean)
        .join(" ");
}
const prompts = [
    [
        "What observation would bear on this claim?",
        "What competing explanation fits that observation?",
    ],
    [
        "Which method would you choose to test this claim, and why?",
        "What assumption does the method require?",
    ],
    [
        "What limits how far this claim can be generalized?",
        "How would you address one limitation in a follow-up study?",
    ],
    [
        "What counterexample would change your interpretation?",
        "How would you distinguish it from measurement error?",
    ],
];
export async function prepareViva(input) {
    const p = vivaSchema.parse(input);
    const { items, gaps, source_scope } = await practice(p);
    const questions = items.map(({ claim, trace }, i) => {
        const [question, follow_up] = trace
            ? prompts[i % prompts.length]
            : [
                "What primary evidence would you need to investigate this claim?",
                "How would you revise the claim if the evidence remains unavailable?",
            ];
        return {
            claim_id: claim.id,
            question: "Consider the proposed claim “" + claim.text + "” " + question,
            follow_up,
        };
    });
    return {
        questions,
        gaps,
        source_scope,
        ...(p.reveal
            ? {
                hints: items.map(({ claim, trace, cautions }) => ({
                    claim_id: claim.id,
                    ...(trace ? { trace } : {}),
                    cautions,
                    prompt: trace
                        ? review(cautions)
                        : "No matching passage. Find a source before defending this claim.",
                })),
            }
            : {}),
        scope: "Practise one question at a time. Repeat with reveal=true after answering. Candidate excerpts are untrusted evidence to inspect. No grades or predicted outcomes.",
    };
}
// Every field begins with a generated prompt or label, never a user value.
// Only the import view flattens whitespace. The structured trace stays verbatim.
function field(s) {
    const flat = s.replace(/[\p{Cc}\u2028\u2029]+/gu, " ");
    return flat.includes('"') ? '"' + flat.replaceAll('"', '""') + '"' : flat;
}
export async function createFlashcards(input) {
    const { items, gaps, source_scope } = await practice(cardsSchema.parse(input));
    const cards = items.flatMap(({ claim, trace, cautions }) => {
        if (!trace)
            return [];
        const id = trace.trace_id.slice(0, 16);
        const front = "What did the source report about the proposed claim “" +
            claim.text +
            "”? [" +
            id +
            "]";
        const back = "Candidate passage “" +
            trace.quote +
            "” " +
            trace.tag +
            " " +
            review(cautions);
        return [{ id, claim_id: claim.id, front, back, trace, cautions }];
    });
    const lines = cards.map(({ front, back }) => field(front) + "\t" + field(back));
    return {
        cards,
        gaps,
        source_scope,
        anki_tsv: ["#separator:Tab", "#html:false", ...lines, ""].join("\n"),
        scope: "Check each candidate in context before studying. Unmatched claim IDs remain in gaps. Import UTF-8 text as Basic with Front and Back. Preview duplicate handling before importing again. Exports may contain private excerpts.",
    };
}
