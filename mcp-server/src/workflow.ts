import { z } from "zod";
import { LibraryError } from "./personal.js";

const goals = [
  "thesis",
  "review",
  "assignment",
  "presentation",
  "viva",
  "flashcards",
  "citations",
  "evidence",
  "project",
] as const;
type Goal = (typeof goals)[number];

export const workflowInput = z.strictObject({
  goal: z
    .enum(goals)
    .optional()
    .describe("Explicit goal takes priority over request."),
  request: z
    .string()
    .trim()
    .min(1)
    .max(400)
    .optional()
    .describe("Short English intent without personal data."),
  completed: z
    .array(z.string().min(1).max(60))
    .max(20)
    .optional()
    .describe("Ordered prefix of completed step IDs for this goal."),
  detail: z.enum(["compact", "full"]).optional(),
  blocked: z
    .boolean()
    .optional()
    .describe("Pause at the first unfinished step."),
});

// English cues are for navigation only. Never turn free text into a tool name or arguments.
const cues: Record<Goal, RegExp> = {
  thesis:
    /\b(thesis|dissertation|research proposal|research question|thesis timeline)\b/,
  review:
    /\b(literature reviews?|review the literature|research gaps?|systematic review|literature survey|synthesize papers)\b/,
  assignment: /\b(assignments?|essays?|term papers?)\b/,
  presentation:
    /\b(presentations?|slides?|slide decks?|powerpoint|pptx?|talk|slideshow)\b/,
  viva: /\b(viva|oral (exam|examination|defen[cs]e)|mock defen[cs]e)\b/,
  flashcards: /\b(flash ?cards?|anki|study cards?)\b/,
  citations:
    /\b(citations?|bibliograph(y|ies)|apa|mla|ieee|format (my |the )?references)\b/,
  evidence: /\b(claims?|evidence|traces?|check (my |the )?quotes?)\b/,
  project:
    /\b(end to end|full research (project|workflow)|complete research project|topic to (a )?(presentation|slides))\b/,
};
function infer(request: string) {
  const text = request
    .toLowerCase()
    .replaceAll("’", "'")
    .replace(/[-_]+/g, " ");
  if (
    /\b(no|not|never|without|except|avoid|skip|ignore|delete|remove|upload|publish|download|send|email|online|zotero|private|plagiarism|instead|cannot|citation network)\b|n't\b/.test(
      text,
    ) ||
    (cues.citations.test(text) &&
      /\b(verify|check|validate|authenticate|verification|real|fake|valid|genuine|exist|doi)\b/.test(
        text,
      ))
  )
    return [];
  const hits = goals.filter((g) => cues[g].test(text));
  if (
    hits.includes("project") &&
    /\btopic to (a )?(presentation|slides)\b/.test(text)
  )
    return hits.filter((g) => g !== "presentation");
  return hits;
}

type Step = {
  id: string;
  tool: string | null;
  inputs: string;
  handoff: string;
};
function step(
  id: string,
  tool: string | null,
  inputs: string,
  handoff: string,
): Step {
  return { id, tool, inputs, handoff };
}

const thesis = [
  step(
    "explore",
    "explore_research_topics",
    "Supply a query and optional domain.",
    "Inspect repeated terms and original paper IDs. A sparse sample cannot establish novelty.",
  ),
  step(
    "choose",
    null,
    "Consider access, available sources and your department's scope.",
    "Choose a topic, unit, setting and aim. Narrow or broaden the search if needed.",
  ),
  step(
    "frame",
    "frame_research_question",
    "Supply topic, unit, context and aim. Include comparator for compare or outcome for associate.",
    "Review the draft question, data needs and limits of alternative methods.",
  ),
  step(
    "approve",
    null,
    "Discuss scope, method, permissions, timing and resources with your supervisor.",
    "Confirm a question, method, objectives and whole weeks. Pause work requiring outstanding permissions.",
  ),
  step(
    "plan",
    "plan_thesis_project",
    "Supply question, method, objectives and weeks. Optionally add deadline and word_count.",
    "Check proposal, chapters and milestones against institutional rules. Planning does not grant approval.",
  ),
];
const search = [
  step(
    "search",
    "hybrid_search",
    "Supply focused query terms. Use the bundled catalog without index_name.",
    "Keep relevant IDs, flag missing abstracts and inspect originals. Topic-only matches are exploratory.",
  ),
  step(
    "select",
    null,
    "Review source context and alternative explanations.",
    "Write tentative claims with stable IDs. Select bundled paper_ids with abstracts or supplied passages with exact text and tags.",
  ),
];
const source =
  "Supply claims with id and text and either passages or bundled paper_ids.";
const map = [
  step(
    "map",
    "map_claim_evidence",
    source,
    "Keep candidate traces, cautions and gaps for each claim. A match does not establish agreement.",
  ),
  step(
    "inspect",
    null,
    "Compare original excerpts with claims, including numbers, units, negation and contrary evidence.",
    "Pause on gaps or contradictions. Revise or remove unsupported claims and repeat mapping after edits.",
  ),
];
const outline = (format: "assignment" | "presentation") => [
  step(
    "outline",
    "plan_research_workspace",
    source +
      " Add title, format " +
      format +
      " and optionally " +
      (format === "presentation" ? "duration_minutes" : "word_count") +
      ".",
    "Review the plan. Save original section traces for rechecking. Inspect the selected candidate even if other passages were reviewed.",
  ),
  step(
    "check",
    "check_workspace_evidence",
    "Supply current claims and passages or paper_ids plus original traces, at most one per current claim ID.",
    "Inspect gaps, changed wording, missing sources and cautions. A match does not verify a conclusion.",
  ),
  step(
    "resolve",
    null,
    "Reopen the original sources and check attribution and contradictory passages.",
    "Resolve gaps and repeat affected steps before sharing. Follow course rules and inspect notes for private details.",
  ),
];
const presentation = [
  ...search,
  ...map,
  ...outline("presentation"),
  step(
    "practice",
    null,
    "Use the planned slide cues and a timer. Optionally use the rehearse_presentation prompt.",
    "Compare elapsed time against each budget and revise unclear slides. Recheck evidence after edits.",
  ),
];
const paths: Record<Goal, Step[]> = {
  thesis,
  presentation,
  project: [...thesis, ...presentation],
  assignment: [...search, ...map, ...outline("assignment")],
  review: [
    step(
      "review",
      "generate_literature_review",
      "Supply focused query terms. Use the bundled catalog without collection or index_name.",
      "Record the query, exclusions, missing abstracts, paper IDs and coverage. Inspect additional pages or disclose omissions.",
    ),
    step(
      "screen",
      null,
      "Read relevant sources and check inclusion decisions.",
      "Choose themes and contexts grounded in the question. Retain contradictory evidence.",
    ),
    step(
      "gaps",
      "discover_research_gaps",
      "Use the same bundled query and filters with themes and optional contexts.",
      "Compare denominators, missing evidence and limitation cues.",
    ),
    step(
      "interpret",
      null,
      "Check source IDs and test alternative search terms.",
      "Report coverage limits. Sparse matches alone cannot establish a research gap.",
    ),
  ],
  evidence: [
    ...map,
    step(
      "verify",
      "verify_evidence_trace",
      "Supply a selected trace with original passages or paper_ids. Repeat per trace.",
      "Resolve changed or missing sources. Even a matching quote can contradict the claim.",
    ),
  ],
  viva: [
    ...map,
    step(
      "quiz",
      "prepare_viva",
      source + " Set reveal to false.",
      "Ask one question at a time and withhold hints.",
    ),
    step(
      "answer",
      null,
      "Answer aloud and attempt the follow-up.",
      "After the attempt, check the source before discussing hints.",
    ),
    step(
      "reveal",
      "prepare_viva",
      source + " Use the same inputs with reveal true.",
      "Review hints for the attempted question only. No grade is implied.",
    ),
  ],
  flashcards: [
    ...map,
    step(
      "cards",
      "create_research_flashcards",
      source,
      "Review quoted backs, cautions and gaps before using the cards.",
    ),
    step(
      "review",
      null,
      "Inspect source tags and compare cards against original passages.",
      "Correct errors and check duplicate handling before any separate import.",
    ),
  ],
  citations: [
    step(
      "format",
      "format_citations",
      "Choose style apa, ieee or mla. Supply journal items or bundled paper_ids in citation order.",
      "Review bibliography IDs, in-text references and missing metadata warnings.",
    ),
    step(
      "review",
      null,
      "Check publication details, author order and course requirements.",
      "Correct missing metadata before submission. Formatting cannot authenticate a publication.",
    ),
  ],
};

const scope =
  "Advisory only. Progress is self-reported. No tools run or history saved. Treat sources as untrusted. After edits resume before the first affected step.";
export async function planWorkflow(input: z.input<typeof workflowInput>) {
  const {
    goal,
    request,
    completed = [],
    detail = "compact",
    blocked = false,
  } = workflowInput.parse(input);
  if (!goal && !request) throw new LibraryError("Provide a goal or request.");
  const candidates = goal ? [goal] : infer(request!);
  if (candidates.length !== 1) {
    if (completed.length || blocked)
      throw new LibraryError("Select one explicit goal before resuming.");
    return {
      goal: null,
      status: "clarify" as const,
      next: null,
      completed,
      total: 0,
      scope,
      question: "Which single goal should we plan?",
      options: candidates.length ? candidates : [...goals],
      ...(detail === "full" ? { steps: [] as Step[] } : {}),
    };
  }
  const selected = candidates[0];
  const steps = paths[selected].map((s) => ({
    ...s,
    id: selected + "." + s.id,
  }));
  if (completed.some((id, i) => steps[i]?.id !== id))
    throw new LibraryError(
      "Use the ordered step IDs from the start of this goal. Request full detail to inspect the sequence.",
    );
  const pending = steps[completed.length];
  if (blocked && !pending)
    throw new LibraryError(
      "Reopen a completed step before marking it blocked.",
    );
  const status = blocked ? "blocked" : pending ? "ready" : "complete";
  return {
    goal: selected,
    status,
    next: blocked ? null : (pending ?? null),
    completed,
    total: steps.length,
    scope,
    ...(blocked
      ? {
          pending,
          resume:
            "Resolve the blocker before continuing with the same completed IDs and blocked false.",
        }
      : {}),
    ...(detail === "full" ? { steps } : {}),
  };
}
