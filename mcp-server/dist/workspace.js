import { z } from "zod";
import { LibraryError } from "./personal.js";
import { studentBrief, studyInput } from "./trace-input.js";
export const workspaceInput = studyInput.extend({
    duration_minutes: z
        .number()
        .int()
        .min(1)
        .max(120)
        .optional()
        .describe("Presentation only. Defaults to 5 minutes."),
    word_count: z
        .number()
        .int()
        .min(100)
        .max(20000)
        .optional()
        .describe("Assignment only. Defaults to 1000 words."),
});
export const referencesPerSlide = 4;
export async function planWorkspace(input) {
    const { duration_minutes, word_count, ...study } = workspaceInput.parse(input);
    const slides = study.format === "presentation";
    if (slides ? word_count !== undefined : duration_minutes !== undefined)
        throw new LibraryError("Use duration_minutes for a presentation or word_count for an assignment.");
    const brief = await studentBrief(study);
    const unit = slides ? "seconds" : "words";
    const total = slides ? (duration_minutes ?? 5) * 60 : (word_count ?? 1000);
    const count = brief.sections.length;
    const margin = Math.floor(total / 10);
    const objection = slides ? 0 : Math.floor(total * 0.15);
    const body = total - 2 * margin - objection;
    const plan = [];
    function add(step) {
        if (slides)
            step.physical_slide = plan.length + 1;
        plan.push(step);
    }
    add({
        kind: "opening",
        budget: margin,
        cue: slides
            ? "Introduce the research question and explain why it matters to this audience."
            : "Define the question, scope and provisional thesis in your own words.",
        question: "Which assumption would most change your argument?",
    });
    brief.sections.forEach(({ claim, reference, cautions }, i) => {
        const negation = cautions.includes("negation");
        const numbers = cautions.includes("number_mismatch");
        const sourceIndex = brief.references.findIndex((r) => r.key === reference);
        const page = slides && sourceIndex >= 0
            ? count + 3 + Math.floor(sourceIndex / referencesPerSlide)
            : undefined;
        const cue = reference
            ? [
                slides
                    ? `Credit source ${reference} aloud and cite any visual on this slide.`
                    : `Cite source ${reference} and distinguish its wording from your interpretation.`,
                negation ? "Check the negation against the proposed claim." : "",
                numbers ? "Resolve the number mismatch and verify units." : "",
            ]
                .filter(Boolean)
                .join(" ")
            : "Evidence gap. Present this as an open question until you find a source.";
        add({
            kind: "claim",
            claim_id: claim.id,
            budget: Math.floor(body / count) + (i < body % count ? 1 : 0),
            ...(page === undefined ? {} : { reference_slide: page }),
            cue,
            question: !reference
                ? "What primary evidence could resolve this gap?"
                : negation
                    ? "Does the original wording reverse the proposed conclusion?"
                    : numbers
                        ? "Which value and unit does the original study report?"
                        : slides
                            ? "What visual would show the evidence and its limitations?"
                            : "How does this passage affect the thesis, and where might the comparison fail?",
        });
    });
    if (!slides)
        add({
            kind: "counterargument",
            budget: objection,
            cue: "State the strongest plausible objection fairly and seek independent evidence for it.",
            question: "What would make you revise or narrow the thesis?",
        });
    add({
        kind: "closing",
        budget: margin,
        cue: "Summarize what the checked evidence allows and name an unresolved limitation.",
        question: "Which finding would you verify next, and why?",
    });
    // All plan text comes from fixed prompts, numeric budgets and generated source keys.
    const lines = [
        slides ? "## Rehearsal plan" : "## Writing plan",
        "",
        `Target of ${total} ${unit}, excluding references.`,
        slides
            ? "Deck numbers include the cover. Review speaker notes and source details before sharing."
            : "Adapt these targets to the assignment rubric.",
    ];
    let section = 0;
    for (const step of plan) {
        const label = step.kind === "claim"
            ? (slides ? "Content slide " : "Section ") + ++section
            : step.kind;
        const prefix = slides ? `Deck slide ${step.physical_slide} · ` : "";
        lines.push("", `### ${prefix}${label} · ${step.budget} ${unit}`, "", step.cue, "", step.question);
        if (step.reference_slide)
            lines.push("", `See references on deck slide ${step.reference_slide}.`);
    }
    return {
        ...brief,
        unit,
        total,
        plan,
        markdown: [brief.markdown, ...lines, ""].join("\n"),
    };
}
