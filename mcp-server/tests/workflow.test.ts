import assert from "node:assert/strict";
import test from "node:test";
import { planWorkflow } from "../src/workflow.js";

const first = {
  thesis: "explore_research_topics",
  review: "generate_literature_review",
  assignment: "hybrid_search",
  presentation: "hybrid_search",
  viva: "map_claim_evidence",
  flashcards: "map_claim_evidence",
  citations: "format_citations",
  evidence: "map_claim_evidence",
  project: "explore_research_topics",
};
const goals = Object.keys(first) as (keyof typeof first)[];
const allowed = new Set([
  ...Object.values(first),
  "frame_research_question",
  "plan_thesis_project",
  "discover_research_gaps",
  "verify_evidence_trace",
  "plan_research_workspace",
  "check_workspace_evidence",
  "prepare_viva",
  "create_research_flashcards",
]);

test("plans suggest only offline tools and keep human checkpoints distinct", async (t) => {
  const net = t.mock.method(globalThis, "fetch", () => {
    throw Error("Unexpected network access");
  });
  for (const goal of goals) {
    const result = await planWorkflow({ goal, detail: "full" });
    const steps = result.steps;
    assert(steps?.length);
    assert.equal(result.goal, goal);
    assert.equal(result.total, steps.length);
    assert.equal(steps[0].tool, first[goal]);
    assert.equal(new Set(steps.map((s) => s.id)).size, steps.length);
    for (const step of steps) {
      assert(step.id.startsWith(goal + "."));
      assert(step.inputs.trim() && step.handoff.trim());
      if (step.tool !== null) assert(allowed.has(step.tool), step.tool);
    }
    if (goal === "project") {
      let previous = -1;
      for (const name of [
        "explore_research_topics",
        "frame_research_question",
        "plan_thesis_project",
        "hybrid_search",
        "map_claim_evidence",
        "plan_research_workspace",
        "check_workspace_evidence",
      ]) {
        const index = steps.findIndex((s) => s.tool === name);
        assert(index > previous, name);
        previous = index;
      }
      assert(steps.some((s) => s.tool === null));
    }
  }
  assert.equal(net.mock.callCount(), 0);
});

test("every contiguous checkpoint resumes at the same action in compact and full modes", async () => {
  for (const goal of goals) {
    const { steps } = await planWorkflow({ goal, detail: "full" });
    assert(steps);
    for (let i = 0; i <= steps.length; i++) {
      const completed = steps.slice(0, i).map((s) => s.id);
      const state = { goal, completed };
      const compact = await planWorkflow(state);
      const full = await planWorkflow({ ...state, detail: "full" });
      assert.equal(compact.steps, undefined);
      assert.equal(compact.status, i === steps.length ? "complete" : "ready");
      assert.equal(compact.status, full.status);
      assert.equal(compact.scope, full.scope);
      assert.deepEqual(compact.completed, completed);
      assert.equal(compact.total, steps.length);
      assert.deepEqual(compact.next, steps[i] ?? null);
      assert.deepEqual(compact.next, full.next);
      if (i === steps.length) {
        await assert.rejects(planWorkflow({ ...state, blocked: true }));
        continue;
      }
      for (const detail of ["compact", "full"] as const) {
        const paused = await planWorkflow({ ...state, blocked: true, detail });
        assert.equal(paused.status, "blocked");
        assert.equal(paused.next, null);
        assert.deepEqual(paused.pending, steps[i]);
        assert.deepEqual(paused.completed, completed);
      }
    }
    // Starting again without a checkpoint cannot inherit a previous call.
    assert.deepEqual((await planWorkflow({ goal })).completed, []);
  }
});

test("revised work reopens a previous step and rejects inconsistent progress", async () => {
  const goal = "project";
  const { steps } = await planWorkflow({ goal, detail: "full" });
  assert(steps && steps.length >= 3);
  const [a, b, c] = steps.map((s) => s.id);
  for (const completed of [
    [a, a],
    [a, c],
    [b, a],
    ["made.up"],
    ["thesis.explore"],
  ]) {
    await assert.rejects(planWorkflow({ goal, completed }));
  }
  assert.deepEqual(
    (await planWorkflow({ goal, completed: [a, b] })).next,
    steps[2],
  );
  assert.deepEqual(
    (await planWorkflow({ goal, completed: [a] })).next,
    steps[1],
  );
});

test("ambiguous or unsupported requests stay unresolved and private text is never echoed", async () => {
  const marker = "fictional_draft_9f4ab";
  for (const request of [
    "Help me.",
    "I need a viva and flashcards.",
    "Book a train ticket.",
    "Do not make flashcards.",
    "Verify my citations.",
    "Are these APA citations real?",
  ]) {
    const response = await planWorkflow({ request: request + " " + marker });
    assert.equal(response.status, "clarify", request);
    assert.equal(response.next, null);
    assert.equal(response.goal, null);
    assert(!JSON.stringify(response).includes(marker));
  }
  const request = "Make FLASHCARDS! " + marker;
  assert.equal((await planWorkflow({ request })).goal, "flashcards");
  const explicit = await planWorkflow({
    request,
    goal: "thesis",
    detail: "full",
  });
  assert.equal(explicit.goal, "thesis");
  assert(!JSON.stringify(explicit).includes(marker));
});

test("invalid inputs cannot inject actions or alter planner state", async () => {
  for (const input of [
    {},
    { request: " " },
    { request: "x".repeat(401) },
    { goal: "remove_personal_paper" },
    { goal: "review", blocked: 1 },
    { goal: "review", detail: "verbose" },
    { goal: "review", completed: "all" },
    { goal: "review", execute: true },
    { goal: "review", index_name: "example" },
  ]) {
    await assert.rejects(
      planWorkflow(input as Parameters<typeof planWorkflow>[0]),
    );
  }
});
