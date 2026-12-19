import assert from "node:assert/strict";
export async function checkResearcherTools(client, home) {
  async function call(name, args) {
    const r = await client.callTool({ name, arguments: args });
    assert(!r.isError, r.content[0].text);
    assert(r.structuredContent);
    return JSON.parse(r.content[0].text);
  }
  const benchmark = await call("get_benchmark_report", {});
  const planner = "plan_research_workflow";
  const inventory = new Set(
    (await client.listTools()).tools.map((t) => t.name),
  );
  for (const goal of [
    "thesis",
    "project",
    "assignment",
    "presentation",
    "evidence",
    "review",
    "viva",
    "flashcards",
    "citations",
  ]) {
    const route = await call(planner, { goal, detail: "full" });
    for (const step of route.steps) {
      if (step.tool !== null) assert(inventory.has(step.tool), step.tool);
    }
  }
  const coach = await client.getPrompt({
    name: "research_coach",
    arguments: { request: "Plan my presentation" },
  });
  assert.match(coach.messages[0].content.text, /plan_research_workflow/);
  const evaluation = await call("evaluate_research_workflows", {});
  assert.deepEqual(evaluation.failed_ids, []);
  assert.equal(evaluation.passed, evaluation.total);
  assert(
    evaluation.total >= 28 && evaluation.compact_bytes < evaluation.full_bytes,
  );
  assert(!("cases" in evaluation));
  // The test client, not the server, drives the tool calls and human decisions.
  const completed = [];
  async function advance(name) {
    const state = await call(planner, { goal: "project", completed });
    assert.equal(state.next.tool, name);
    completed.push(state.next.id);
  }
  await advance("explore_research_topics");
  const discovery = await call("explore_research_topics", {
    query: "student learning",
    limit: 5,
  });
  assert(discovery.papers.length > 0 && discovery.papers.length <= 5);
  await advance(null);
  await advance("frame_research_question");
  const framed = await call("frame_research_question", {
    topic: "feedback",
    unit: "students",
    context: "online courses",
    aim: "explore",
  });
  assert(framed.methods.length >= 2);
  await advance(null);
  await advance("plan_thesis_project");
  const thesis = await call("plan_thesis_project", {
    question: framed.question,
    method: "review",
    objectives: ["Compare how studies define feedback."],
    weeks: 12,
    deadline: "2028-02-29",
    word_count: 8000,
  });
  assert.equal(thesis.milestones.at(-1).end_date, "2028-02-29");
  assert.equal(
    thesis.chapters.reduce((sum, c) => sum + c.words, 0),
    8000,
  );
  const planning = await client.getPrompt({
    name: "thesis_planning",
    arguments: { topic: "Feedback" },
  });
  assert.match(planning.messages[0].content.text, /plan_thesis_project/);
  await advance("hybrid_search");
  const sources = await call("hybrid_search", {
    query: "student feedback",
    limit: 10,
  });
  assert(sources.results.length);
  await advance(null);
  // The student supplies an independent fictional passage for this exercise.
  await advance("map_claim_evidence");
  const exercise = {
    claims: [{ id: "first", text: "Students reported faster feedback." }],
    passages: [
      {
        tag: "[demo | Results]",
        text: "Students did not report faster feedback.",
      },
    ],
  };
  const disputed = await call("map_claim_evidence", exercise);
  assert(disputed.mappings[0].candidates[0].cautions.includes("negation"));
  const pause = await call(planner, {
    goal: "project",
    completed,
    blocked: true,
  });
  assert.equal(pause.next, null);
  assert.equal(pause.pending.id, "project.inspect");
  completed.pop();
  exercise.claims[0].text = exercise.passages[0].text;
  await advance("map_claim_evidence");
  const revised = await call("map_claim_evidence", exercise);
  await advance(null);
  await advance("plan_research_workspace");
  const slides = await call("plan_research_workspace", {
    ...exercise,
    format: "presentation",
    title: "Feedback",
  });
  assert.equal(
    slides.sections[0].trace.trace_id,
    revised.mappings[0].candidates[0].trace.trace_id,
  );
  await advance("check_workspace_evidence");
  const check = await call("check_workspace_evidence", {
    ...exercise,
    traces: [slides.sections[0].trace],
  });
  assert.equal(check.checks[0].status, "matched");
  assert(check.checks[0].cautions.includes("negation"));
  await advance(null);
  await advance(null);
  assert.equal(
    (await call(planner, { goal: "project", completed })).status,
    "complete",
  );
  const example = {
    claims: [{ id: "c1", text: "The trial measured classroom noise." }],
    passages: [
      { tag: "[demo | Methods]", text: "The trial measured classroom noise." },
    ],
  };
  const evidence = await call("map_claim_evidence", example);
  const trace = evidence.mappings[0].candidates[0].trace;
  const checked = await call("verify_evidence_trace", {
    trace,
    passages: example.passages,
  });
  assert.equal(checked.status, "matched");
  const plan = await call("plan_research_workspace", {
    ...example,
    title: "Noise",
    format: "presentation",
    duration_minutes: 3,
  });
  assert.equal(
    plan.plan.reduce((n, row) => n + row.budget, 0),
    180,
  );
  assert.equal(plan.plan[1].physical_slide, 2);
  const assignment = await call("plan_research_workspace", {
    ...example,
    title: "Noise",
    format: "assignment",
    word_count: 817,
  });
  assert.equal(assignment.total, 817);
  assert(assignment.plan.some((row) => row.kind === "counterargument"));
  const audit = await call("check_workspace_evidence", {
    ...example,
    traces: [plan.sections[0].trace],
    claims: [{ id: "c1", text: "A revised claim." }],
  });
  assert.equal(audit.checks[0].status, "claim_changed");
  const rehearsal = await client.getPrompt({
    name: "rehearse_presentation",
    arguments: { topic: "Noise" },
  });
  assert.match(rehearsal.messages[0].content.text, /plan_research_workspace/);
  const practice = await call("prepare_viva", example);
  assert.equal(practice.questions.length, 1);
  assert(!("hints" in practice));
  const revealed = await call("prepare_viva", { ...example, reveal: true });
  assert.equal(revealed.hints[0].trace.trace_id, trace.trace_id);
  const cards = await call("create_research_flashcards", example);
  assert.equal(cards.cards[0].trace.trace_id, trace.trace_id);
  assert(cards.anki_tsv.includes("#separator:Tab"));
  const oral = await client.getPrompt({
    name: "viva_practice",
    arguments: { topic: "Study design" },
  });
  assert.match(oral.messages[0].content.text, /prepare_viva/);
  for (const style of ["apa", "ieee", "mla"]) {
    const refs = await call("format_citations", {
      style,
      items: [
        {
          id: "one",
          title: "Campus sound",
          authors: [{ family: "Morgan", given: "Alex" }],
          year: 2024,
          venue: "Example Journal",
          volume: "2",
          issue: "3",
          pages: "12-15",
        },
      ],
    });
    assert.match(refs.bibliography[0], /Morgan/);
    assert.equal(refs.bibliography_ids[0], "one");
  }
  const outline = await call("prepare_student_brief", {
    ...example,
    title: "Classroom noise",
    format: "assignment",
  });
  assert.equal(outline.sections[0].trace.trace_id, trace.trace_id);
  assert.match(outline.markdown, /\[S1\]/);
  const studyPrompt = await client.getPrompt({
    name: "student_research",
    arguments: { topic: "Classroom noise", format: "assignment" },
  });
  assert.match(studyPrompt.messages[0].content.text, /map_claim_evidence/);
  assert.equal(benchmark.hybrid_study.production.hybrid.at_10.missed, 63);
  const denied = await client.callTool({
    name: "get_evidence_passages",
    arguments: { source: "pmc", identifier: "PMC1234" },
  });
  assert(denied.isError);
  assert.match(denied.content[0].text, /online|consent|opt.in/i);
  const { buildIndex } = await import("../dist/multisource.js");
  const originalHome = process.env.RESEARCH_HUB_HOME,
    originalFetch = globalThis.fetch;
  process.env.RESEARCH_HUB_HOME = home;
  let fixtureIndex;
  try {
    globalThis.fetch = async () =>
      Response.json({
        meta: { count: 2 },
        results: [
          {
            id: "https://openalex.org/W1",
            title: "Rainfall",
            doi: "10.1234/1",
            open_access: { is_oa: true, oa_url: "https://example.org/1" },
          },
        ],
      });
    fixtureIndex = await buildIndex({
      index_name: "fixture",
      query: "rainfall",
      sources: ["openalex"],
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalHome === undefined) delete process.env.RESEARCH_HUB_HOME;
    else process.env.RESEARCH_HUB_HOME = originalHome;
  }
  const fixtureReview = await call("create_living_review", {
    review_name: "fixture",
    index_name: "fixture",
    query: "rainfall",
  });
  const ranked = await call("hybrid_search", {
    index_name: "fixture",
    revision: fixtureIndex.revision,
    query: "precipitation",
    aliases: ["rainfall"],
  });
  assert.equal(ranked.results[0].id, "doi:10.1234/1");
  assert.equal(ranked.results[0].bm25_rank, 1);
  assert.equal(ranked.results[0].semantic_rank, 1);
  assert.ok(ranked.coverage_warning);
  const offline = await call("hybrid_search", {
    query: "machine learning",
    limit: 3,
  });
  assert.equal(offline.results.length, 3);
  const reviewRef = { review_name: "fixture", version: 1 };
  const prisma = await call("export_review_prisma_and_citations", reviewRef);
  assert.equal(prisma.included, 1);
  assert.ok(prisma.coverage_warning);
  const matrix = await call("save_evidence_matrix", {
    ...reviewRef,
    revision: fixtureReview.revision,
    columns: ["Metric"],
    rows: [
      {
        record_id: "doi:10.1234/1",
        cells: [
          { column: "Metric", value: "12", citation: "[10.1234/1 | Page 2]" },
        ],
      },
    ],
  });
  const exported = await call("export_evidence_matrix", reviewRef);
  assert.equal(exported.matrix_revision, matrix.matrix_revision);
  assert.match(exported.csv, /Metric/);
  await call("remove_living_review", {
    review_name: "fixture",
    revision: fixtureReview.revision,
    confirm: true,
  });
  await call("remove_research_index", {
    index_name: "fixture",
    revision: fixtureIndex.revision,
    confirm: true,
  });
}
