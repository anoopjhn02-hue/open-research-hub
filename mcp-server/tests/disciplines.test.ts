import assert from "node:assert/strict";
import { test } from "node:test";
import { assessQuality, checklist } from "../src/quality.js";
import { saveSchema } from "../src/appraisals.js";

const examples = {
  law: ["jurisdiction", "binding", "dissent"],
  economics: ["parallel trends", "standard errors", "robustness"],
  humanities: ["archives", "translation", "close reading"],
  engineering: ["tolerances", "prototype", "failure modes"],
  education: ["learning outcomes", "classrooms", "fidelity"],
};
for (const [name, cues] of Object.entries(examples)) {
  test(
    name +
      " accepts appraisal records and flags uncertain evidence without scores",
    async () => {
      const study_design = saveSchema.shape.study_design.parse(name);
      const guide = checklist({ study_design });
      const report = await assessQuality({
        study_design,
        text:
          "# Discussion\n" +
          cues.map((cue) => "No " + cue + " was reported.").join("\n"),
      });
      assert.equal(new Set(guide.criteria.map((c) => c.id)).size, 7);
      assert.deepEqual(
        report.criteria.map((c) => c.id),
        guide.criteria.map((c) => c.id),
      );
      assert.equal("score" in report, false);
      assert(report.unresolved.includes("limitations"));
      for (const [i, c] of report.criteria.slice(4).entries()) {
        assert.equal(c.status, "cue_found");
        assert.equal(c.evidence[0].cue, cues[i]);
        assert.equal(c.evidence[0].section, "Discussion");
        assert.equal(c.evidence[0].possible_negation, true);
      }
    },
  );
}
