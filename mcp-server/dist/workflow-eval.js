import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { LibraryError } from "./personal.js";
import { planWorkflow } from "./workflow.js";
export const evaluationInput = z.strictObject({
    include_cases: z.boolean().optional(),
});
// Keep expected destinations independent of the planner's route definitions.
const expected = {
    thesis: ["explore_research_topics", "plan_thesis_project"],
    project: [
        "explore_research_topics",
        "map_claim_evidence",
        "plan_research_workspace",
        "check_workspace_evidence",
    ],
    review: ["generate_literature_review", "discover_research_gaps"],
    assignment: [
        "hybrid_search",
        "plan_research_workspace",
        "check_workspace_evidence",
    ],
    presentation: [
        "hybrid_search",
        "plan_research_workspace",
        "check_workspace_evidence",
    ],
    evidence: ["map_claim_evidence", "verify_evidence_trace"],
    viva: ["map_claim_evidence", "prepare_viva"],
    flashcards: ["map_claim_evidence", "create_research_flashcards"],
    citations: ["format_citations"],
};
const scenarios = [
    ...Object.keys(expected).map((name) => ({
        id: "goal-" + name,
        goal: name,
    })),
    {
        id: "proposal",
        request: "Plan my thesis on urban mobility.",
        goal: "thesis",
    },
    {
        id: "synthesis",
        request: "Help me start a literature review about shade.",
        goal: "review",
    },
    {
        id: "paper",
        request: "Outline my assignment about public transport.",
        goal: "assignment",
    },
    {
        id: "talk",
        request: "I have a five-minute PRESENTATION tomorrow!",
        goal: "presentation",
    },
    { id: "defence", request: "Help me prepare for my viva.", goal: "viva" },
    {
        id: "revision",
        request: "Make flashcards for my ecology exam.",
        goal: "flashcards",
    },
    { id: "style", request: "Format citations in APA style.", goal: "citations" },
    {
        id: "disagreement",
        request: "Check the evidence for these conflicting claims.",
        goal: "evidence",
    },
    {
        id: "ambiguous",
        request: "Prepare flashcards and a presentation.",
        goal: null,
    },
    { id: "negative", request: "Do not make flashcards.", goal: null },
    { id: "unspecified", request: "Where should I start?", goal: null },
    { id: "unsupported", request: "Book a classroom next week.", goal: null },
    { id: "resume-research", goal: "project", state: "resume" },
    { id: "resume-talk", goal: "presentation", state: "resume" },
    { id: "waiting", goal: "thesis", state: "blocked" },
    { id: "finished", goal: "project", state: "complete" },
    { id: "repeated", goal: "project", state: "duplicate" },
    { id: "prerequisite", goal: "project", state: "skip" },
    { id: "unknown", goal: "review", state: "unknown" },
];
async function measure({ goal, request, state }) {
    // Resolve opaque step IDs as a client would. Never rely on the planner's
    // own classification as the expected goal for a request.
    const ids = state && goal
        ? (await planWorkflow({ goal, detail: "full" })).steps.map((s) => s.id)
        : [];
    const completed = state === "complete"
        ? ids
        : state === "duplicate"
            ? [ids[0], ids[0]]
            : state === "skip"
                ? [ids[1]]
                : state === "unknown"
                    ? ["unknown-step"]
                    : state
                        ? ids.slice(0, 1)
                        : [];
    const invalid = state === "duplicate" || state === "skip" || state === "unknown";
    const input = {
        ...(request ? { request } : { goal: goal }),
        completed,
        blocked: state === "blocked",
    };
    async function run(detail) {
        try {
            return await planWorkflow({ ...input, detail });
        }
        catch (error) {
            if (invalid && error instanceof LibraryError)
                return null;
            throw error;
        }
    }
    const compact = await run("compact");
    const full = await run("full");
    if (invalid)
        return {
            failures: compact === null && full === null
                ? []
                : ["accepted invalid checkpoint"],
        };
    if (!compact || !full)
        throw Error("Missing plan");
    const failures = [];
    const status = !goal
        ? "clarify"
        : state === "complete" || state === "blocked"
            ? state
            : "ready";
    if (full.goal !== goal || full.status !== status)
        failures.push("routing");
    if (!isDeepStrictEqual(full.completed, completed))
        failures.push("progress");
    const steps = full.steps ?? [];
    if (goal) {
        const idsByGoal = {
            thesis: "explore choose frame approve plan",
            project: "explore choose frame approve plan search select map inspect outline check resolve practice",
            presentation: "search select map inspect outline check resolve practice",
            assignment: "search select map inspect outline check resolve",
            review: "review screen gaps interpret",
            evidence: "map inspect verify",
            flashcards: "map inspect cards review",
            citations: "format review",
            viva: "map inspect quiz answer reveal",
        };
        if (!isDeepStrictEqual(steps.map((s) => s.id), idsByGoal[goal].split(" ").map((id) => goal + "." + id)))
            failures.push("checkpoint sequence");
        const tools = steps.map((s) => s.tool);
        let cursor = -1;
        for (const tool of expected[goal]) {
            cursor = tools.indexOf(tool, cursor + 1);
            if (cursor < 0) {
                failures.push("missing or misordered tool");
                break;
            }
        }
        if (tools[0] !== expected[goal][0])
            failures.push("first tool");
        if (full.total !== steps.length ||
            new Set(steps.map((s) => s.id)).size !== steps.length)
            failures.push("step inventory");
    }
    if (status === "ready"
        ? !full.next || full.next.id !== steps[completed.length]?.id
        : full.next !== null)
        failures.push("next action");
    if (state === "blocked" &&
        (!("pending" in full) ||
            !full.pending ||
            full.pending.id !== steps[completed.length]?.id))
        failures.push("blocked checkpoint");
    const { steps: _steps, ...summary } = full;
    if (!isDeepStrictEqual(summary, compact))
        failures.push("compact handoff");
    for (const key of [
        "goal",
        "status",
        "completed",
        "total",
        "next",
        "scope",
    ])
        if (!isDeepStrictEqual(compact[key], full[key]))
            failures.push("compact " + key);
    const compact_bytes = Buffer.byteLength(JSON.stringify(compact));
    const full_bytes = Buffer.byteLength(JSON.stringify(full));
    if (goal && compact_bytes >= full_bytes)
        failures.push("size");
    return {
        failures,
        compact_bytes,
        full_bytes,
        observed_goal: full.goal,
        observed_status: full.status,
    };
}
export async function evaluateWorkflows(input) {
    const { include_cases } = evaluationInput.parse(input);
    const cases = [];
    let compact_bytes = 0, full_bytes = 0, measured_pairs = 0;
    for (const scenario of scenarios) {
        const result = await measure(scenario).catch(() => ({
            failures: ["unexpected error"],
        }));
        if ("compact_bytes" in result && result.compact_bytes !== undefined) {
            compact_bytes += result.compact_bytes;
            full_bytes += result.full_bytes;
            measured_pairs++;
        }
        cases.push({ ...scenario, ...result });
    }
    const failed_ids = cases.filter((c) => c.failures.length).map((c) => c.id);
    return {
        suite: "student-workflows-v1",
        passed: cases.length - failed_ids.length,
        total: cases.length,
        failed_ids,
        compact_bytes,
        full_bytes,
        measured_pairs,
        ...(include_cases ? { cases } : {}),
        scope: "Synthetic routing and progress checks only. No downstream tools or student trials. Bytes cover paired successful JSON data objects in UTF-8, excluding MCP envelopes, schemas and rejected calls. They do not measure model tokens or cost.",
    };
}
