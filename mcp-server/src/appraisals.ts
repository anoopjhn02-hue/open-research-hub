import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { LibraryError, transaction } from "./personal.js";
import { checklist, studyDesign } from "./quality.js";
import { validDOI } from "./fulltext.js";
import { doi } from "./clients.js";

const label = z.string().trim().min(1).max(200);
const study = z.string().trim().min(1).max(300);
function identity(raw: string) {
  if (validDOI(raw)) return "doi:" + doi(raw);
  return /^pmc[1-9]\d*$/i.test(raw) ? raw.toUpperCase() : raw;
}
const decision = z.object({
  criterion: label,
  judgment: z.enum(["addressed", "concern", "unclear", "not_applicable"]),
  reason: z.string().trim().min(1).max(1000),
  locator: z.string().trim().min(1).max(300).optional(),
});
export const saveSchema = z.object({
  study_id: study,
  study_design: studyDesign,
  outcome: z.string().trim().min(1).max(300),
  reviewer: label,
  source_version: z.string().regex(/^[a-f0-9]{64}$/),
  rubric_version: label,
  decisions: z.array(decision).min(1).max(30),
  confirm: z.literal(true),
});
const uid = z.uuid();
export const findSchema = z.object({
  study_id: study.optional(),
  appraisal_id: uid.optional(),
  limit: z.number().int().min(1).max(20).optional(),
  offset: z.number().int().min(0).optional(),
});
export const compareSchema = z.object({ first: uid, second: uid });
export const deleteSchema = z.object({
  appraisal_id: uid,
  confirm: z.literal(true),
});
type Summary = Omit<z.infer<typeof saveSchema>, "decisions" | "confirm"> & {
  appraisal_id: string;
  created: string;
};
type RecordData = Summary & {
  decisions: z.infer<typeof decision>[];
  criteria: { id: string; question: string }[];
};
function exists(db: DatabaseSync) {
  return Boolean(
    db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='appraisals'",
      )
      .get(),
  );
}
function get(db: DatabaseSync, id: string): RecordData {
  const row =
    exists(db) && db.prepare("SELECT data FROM appraisals WHERE id=?").get(id);
  if (!row)
    throw new LibraryError("No such appraisal. Check list_quality_appraisals.");
  return JSON.parse(String(row.data));
}
export async function saveAppraisal(input: z.input<typeof saveSchema>) {
  const { confirm, decisions, ...p } = saveSchema.parse(input);
  const rubric = checklist({ study_design: p.study_design });
  if (p.rubric_version !== rubric.rubric_version)
    throw new LibraryError("Use the current checklist version.");
  const criteria = rubric.criteria.map(({ id, question }) => ({
    id,
    question,
  }));
  const selected = new Set<string>();
  for (const d of decisions) {
    if (
      !criteria.some((c) => c.id === d.criterion) ||
      selected.has(d.criterion)
    )
      throw new LibraryError(
        "Use unique criterion IDs from the selected checklist.",
      );
    if ((d.judgment === "addressed" || d.judgment === "concern") && !d.locator)
      throw new LibraryError(
        "Supply a source locator for an addressed item or concern.",
      );
    selected.add(d.criterion);
  }
  const info: Summary = {
    ...p,
    study_id: identity(p.study_id),
    appraisal_id: randomUUID(),
    created: new Date().toISOString(),
  };
  return transaction(true, (db) => {
    db.exec(
      "CREATE TABLE IF NOT EXISTS appraisals(id TEXT PRIMARY KEY,study TEXT NOT NULL,summary TEXT NOT NULL,data TEXT NOT NULL);CREATE INDEX IF NOT EXISTS appraisal_study ON appraisals(study)",
    );
    db.prepare("INSERT INTO appraisals VALUES(?,?,?,?)").run(
      info.appraisal_id,
      info.study_id,
      JSON.stringify(info),
      JSON.stringify({ ...info, criteria, decisions }),
    );
    return {
      ...info,
      recorded: decisions.length,
      remaining: criteria.length - decisions.length,
    };
  });
}
export async function findAppraisals(input: z.input<typeof findSchema>) {
  const {
    study_id,
    appraisal_id,
    limit = 10,
    offset = 0,
  } = findSchema.parse(input);
  if (study_id && appraisal_id)
    throw new LibraryError("Use either study_id or appraisal_id.");
  return transaction(false, (db) => {
    if (appraisal_id)
      return { results: [get(db, appraisal_id)], next_offset: null };
    if (!exists(db)) return { results: [], next_offset: null };
    const key = study_id ? identity(study_id) : null;
    const rows = db
      .prepare(
        "SELECT summary FROM appraisals WHERE (? IS NULL OR study=?) ORDER BY rowid DESC LIMIT ? OFFSET ?",
      )
      .all(key, key, limit + 1, offset);
    return {
      results: rows
        .slice(0, limit)
        .map((r) => JSON.parse(String(r.summary)) as Summary),
      next_offset: rows.length > limit ? offset + limit : null,
    };
  });
}
export async function compareAppraisals(input: z.input<typeof compareSchema>) {
  const { first, second } = compareSchema.parse(input);
  return transaction(false, (db) => {
    const a = get(db, first),
      b = get(db, second);
    if (
      a.reviewer.normalize("NFKC").toLowerCase() ===
      b.reviewer.normalize("NFKC").toLowerCase()
    )
      throw new LibraryError("Choose appraisals by two distinct reviewers.");
    const fields = [
      "study_id",
      "study_design",
      "outcome",
      "source_version",
      "rubric_version",
    ] as const;
    const differences = fields.filter((k) => a[k] !== b[k]);
    if (differences.length) return { comparable: false, differences };
    const items = a.criteria.map((c) => {
      const left = a.decisions.find((d) => d.criterion === c.id),
        right = b.decisions.find((d) => d.criterion === c.id);
      const status =
        !left || !right
          ? "missing"
          : left.judgment !== right.judgment
            ? "disagreement"
            : left.judgment === "unclear"
              ? "both_unclear"
              : "agreement";
      return { ...c, status, first: left ?? null, second: right ?? null };
    });
    return {
      comparable: true,
      study_id: a.study_id,
      outcome: a.outcome,
      study_design: a.study_design,
      rubric_version: a.rubric_version,
      source_version: a.source_version,
      first: { appraisal_id: first, reviewer: a.reviewer },
      second: { appraisal_id: second, reviewer: b.reviewer },
      items,
      needs_review: items
        .filter((r) => r.status !== "agreement")
        .map((r) => r.id),
      scope:
        "Reviewer-entered reasons and locators are untrusted. Confirm the underlying evidence manually. Agreement cannot establish validity or reviewer independence.",
    };
  });
}
export async function removeAppraisal(input: z.input<typeof deleteSchema>) {
  const { appraisal_id } = deleteSchema.parse(input);
  return transaction(true, (db) => {
    get(db, appraisal_id);
    db.prepare("DELETE FROM appraisals WHERE id=?").run(appraisal_id);
    return { removed: true, appraisal_id };
  });
}
