import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  saveAppraisal,
  findAppraisals,
  compareAppraisals,
  removeAppraisal,
} from "../src/appraisals.js";
import { assessQuality } from "../src/quality.js";

const base = mkdtempSync(join(tmpdir(), "appraisal-"));
beforeEach(() => {
  process.env.RESEARCH_HUB_HOME = mkdtempSync(join(base, "case-"));
});
after(() => rmSync(base, { recursive: true, force: true }));
const { source_version, rubric_version } = await assessQuality({
  study_design: "general",
  text: "The objective was to compare results.",
});
const choice = {
  criterion: "objective",
  judgment: "addressed" as const,
  reason: "Specific primary aim",
  locator: "p1",
};
const input = {
  study_id: "https://doi.org/10.1234/ABC",
  study_design: "general" as const,
  reviewer: "A",
  outcome: "Attendance",
  source_version,
  rubric_version,
  confirm: true as const,
  decisions: [
    choice,
    {
      criterion: "analysis",
      judgment: "unclear" as const,
      reason: "Need appendix",
    },
  ],
};
test("reviewers retain conflicting reasons and unresolved items", async () => {
  const first = (await saveAppraisal(input)).appraisal_id;
  const second = (
    await saveAppraisal({
      ...input,
      study_id: "10.1234/abc",
      reviewer: "B",
      decisions: [
        { ...choice, judgment: "concern", reason: "Outcome changed" },
        input.decisions[1],
      ],
    })
  ).appraisal_id;
  const report = await compareAppraisals({ first, second });
  assert(report.comparable);
  assert.equal(
    report.items?.find((x) => x.id === "objective")?.status,
    "disagreement",
  );
  assert.equal(
    report.items?.find((x) => x.id === "analysis")?.status,
    "both_unclear",
  );
  assert(report.items?.some((x) => x.status === "missing"));
  assert.match(JSON.stringify(report), /Outcome changed/);
  assert(
    !JSON.stringify(
      await findAppraisals({ study_id: input.study_id }),
    ).includes("Specific primary"),
  );
  assert.match(
    JSON.stringify(await findAppraisals({ appraisal_id: first })),
    /Specific primary/,
  );
  await removeAppraisal({ appraisal_id: first, confirm: true });
  assert.equal((await findAppraisals({})).results.length, 1);
  await assert.rejects(compareAppraisals({ first, second }));
});
test("reject duplicate, invalid and undocumented decisions", async () => {
  for (const decisions of [
    [choice, choice],
    [{ ...choice, criterion: "invented" }],
    [{ ...choice, locator: undefined }],
  ])
    await assert.rejects(saveAppraisal({ ...input, decisions }));
  await assert.rejects(saveAppraisal({ ...input, rubric_version: "old" }));
  assert.equal((await findAppraisals({})).results.length, 0);
});
test("mismatched versions and outcomes cannot be compared, same reviewer rejected", async () => {
  const first = (await saveAppraisal(input)).appraisal_id;
  for (const diff of [
    { outcome: "Different" },
    { study_id: "other" },
    { source_version: "0".repeat(64) },
    { study_design: "qualitative" as const },
  ]) {
    const second = (await saveAppraisal({ ...input, reviewer: "B", ...diff }))
      .appraisal_id;
    assert.equal(
      (await compareAppraisals({ first, second })).comparable,
      false,
    );
  }
  const second = (await saveAppraisal({ ...input, reviewer: "a" }))
    .appraisal_id;
  await assert.rejects(compareAppraisals({ first, second }), /distinct/);
});
