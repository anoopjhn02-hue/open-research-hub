import { z } from "zod";
import { LibraryError } from "./personal.js";
export const thesisInput = z.strictObject({
    question: z.string().trim().min(1).max(1500),
    method: z.enum(["qualitative", "quantitative", "mixed", "review"]),
    objectives: z
        .array(z.string().trim().min(1).max(300))
        .min(1)
        .max(5)
        .refine((items) => new Set(items.map((s) => s.normalize("NFKC").replace(/\s+/g, " ").toLowerCase())).size === items.length, "Use distinct objectives."),
    weeks: z.number().int().min(6).max(104),
    deadline: z.iso
        .date()
        .optional()
        .describe("Inclusive final day in YYYY-MM-DD. Omit for relative weeks only."),
    word_count: z
        .number()
        .int()
        .min(1000)
        .max(100000)
        .optional()
        .describe("Chapter target excluding references and appendices."),
});
const designs = {
    qualitative: {
        design: "Justify case selection, interview or observation access, consent, confidentiality and a reflexive coding strategy.",
        material: "De-identified material with an access log and a coding memo",
        analysis: "Theme map with contrasting cases and a record of coding decisions",
        title: "Themes and contrasting cases",
        prompt: "Which extracts support each theme, and what challenges your interpretation? Protect participant identities.",
    },
    quantitative: {
        design: "Define variables, units, sampling frame, sample size rationale, missing-data rules and analysis assumptions.",
        material: "Checked dataset, codebook and missing-data log",
        analysis: "Reproducible estimates with uncertainty and sensitivity checks",
        title: "Estimates and uncertainty",
        prompt: "Which estimates address each objective? Report denominators and uncertainty. Distinguish association from causation.",
    },
    mixed: {
        design: "Justify combining qualitative and quantitative evidence. Specify sequence, sampling, integration point and how to handle disagreement.",
        material: "Documented numeric and qualitative evidence with privacy safeguards",
        analysis: "Joint display of estimates and themes with unresolved discrepancies",
        title: "Integrated evidence",
        prompt: "Where do themes and estimates converge or diverge? What does integration add to either strand alone?",
    },
    review: {
        design: "Specify databases, search terms, eligibility rules, duplicate handling, screening, appraisal and synthesis strategy.",
        material: "Dated search log, screening decisions and extraction table",
        analysis: "Study comparison with appraisal notes and coverage limits",
        title: "Evidence synthesis",
        prompt: "Which studies address each objective? Compare designs, risk of bias and conflicting results. Account for exclusions.",
    },
};
const safe = (s) => s
    .replace(/[\s\p{Cc}]+/gu, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[\\*_~#|!\[\]()$\x60]/g, "\\$&");
// Allocate by cumulative boundaries so integer rounding preserves the total.
function allocate(total, weights, minimum = 0) {
    const available = total - weights.length * minimum;
    const sum = weights.reduce((a, b) => a + b, 0);
    let cumulative = 0;
    const boundary = () => Math.round((available * cumulative) / sum);
    return weights.map((weight) => {
        const previous = boundary();
        cumulative += weight;
        return minimum + boundary() - previous;
    });
}
export async function planThesis(input) {
    const p = thesisInput.parse(input);
    const d = designs[p.method];
    const objectives = p.objectives.map((text, i) => ({
        id: "O" + (i + 1),
        text,
    }));
    const ids = objectives.map((o) => o.id);
    const gate = "Confirm access, data protection and any required ethics approvals with your supervisor before collection or restricted data use. If pending, pause and replan.";
    const proposal = [
        {
            title: "Question and rationale",
            prompt: "Who needs an answer, in what setting, and why? Set boundaries for the question.",
        },
        {
            title: "Prior work",
            prompt: "Which original sources establish the problem? Check opposing evidence and document search limits before proposing a gap.",
        },
        {
            title: "Objectives",
            prompt: "For each objective identify the evidence needed, the analysis and a completion criterion.",
            objective_ids: ids,
        },
        { title: "Design", prompt: d.design, objective_ids: ids },
        {
            title: "Feasibility and permissions",
            prompt: gate +
                " Record training, costs, storage and a fallback if access fails.",
        },
        {
            title: "Contribution and limits",
            prompt: "What could this design clarify? Which uncertainties would remain even if all objectives were met?",
        },
    ];
    const targets = p.word_count === undefined
        ? undefined
        : allocate(p.word_count, [10, 20, 20, 25, 20, 5]);
    const chapters = [
        [
            "Introduction",
            "How does each objective help answer the research question?",
        ],
        [
            "Literature and context",
            "Which debates and definitions frame the question? Compare original sources and explain scope.",
        ],
        ["Methods", d.design],
        [d.title, d.prompt],
        [
            "Discussion",
            "How do your observations compare with prior work? Consider alternative explanations and limitations.",
        ],
        [
            "Conclusion",
            "Which objectives can you address, which remain open and what should be investigated next?",
        ],
    ].map(([title, prompt], i) => ({
        title,
        prompt,
        objective_ids: ids,
        ...(targets ? { words: targets[i] } : {}),
    }));
    const spans = allocate(p.weeks, [12, 18, 22, 22, 16, 10], 1);
    const end = p.deadline ? Date.parse(p.deadline + "T00:00:00Z") : undefined;
    function date(day) {
        const iso = new Date(end - (p.weeks * 7 - day) * 86400000).toISOString();
        if (iso.startsWith("-") || iso.startsWith("0000"))
            throw new LibraryError("Choose a later deadline for this schedule.");
        return iso.slice(0, 10);
    }
    let week = 1;
    const milestones = [
        [
            "Scope",
            "Question, objectives and handbook deadlines checked with supervisor",
        ],
        [
            "Proposal and access",
            "Proposal, protocol and permissions checklist. " + gate,
        ],
        [
            p.method === "review"
                ? "Screening and extraction"
                : "Evidence collection",
            d.material,
        ],
        ["Analysis", d.analysis],
        [
            "Draft and feedback",
            "Complete chapter draft and supervisor feedback log",
        ],
        [
            "Revision and submission",
            "Revisions, verified citations, formatting check and submission receipt",
        ],
    ].map(([phase, deliverable], i) => {
        const start_week = week;
        week += spans[i];
        const end_week = week - 1;
        return {
            phase,
            deliverable,
            start_week,
            end_week,
            ...(end === undefined
                ? {}
                : {
                    start_date: date((start_week - 1) * 7 + 1),
                    end_date: date(end_week * 7),
                }),
        };
    });
    const scope = "Editable planning prompts only. Confirm the structure and deadlines with your department. No findings or approvals are assumed. Dates include both endpoints. Word targets exclude references and appendices.";
    const markdown = [
        "# Thesis plan",
        scope,
        "## Research question",
        safe(p.question),
        "Proposed method — " + p.method,
        "## Objectives",
        ...objectives.map((o) => o.id + " · " + safe(o.text)),
        "## Proposal",
        ...proposal.map((row) => "### " + row.title + "\n\n" + row.prompt),
        "## Chapters",
        ...chapters.map((c, i) => "### " +
            (i + 1) +
            ". " +
            c.title +
            ("words" in c ? " · " + c.words + " words" : "") +
            "\n\n" +
            c.prompt),
        "## Milestones",
        ...milestones.map((m) => "### Weeks " +
            m.start_week +
            "–" +
            m.end_week +
            " · " +
            m.phase +
            "\n\n" +
            (m.start_date ? m.start_date + " to " + m.end_date + "\n\n" : "") +
            m.deliverable),
    ].join("\n\n") + "\n";
    return { ...p, objectives, proposal, chapters, milestones, scope, markdown };
}
