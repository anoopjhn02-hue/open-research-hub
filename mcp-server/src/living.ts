import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { transaction, LibraryError } from "./personal.js";
import { analyze, reviewSchema } from "./review.js";
import {
  indexName,
  load,
  combine,
  summary,
  fetchSnapshot,
  type Saved,
} from "./multisource.js";

const page = {
  offset: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(15).optional(),
};
const named = { review_name: indexName };
const current = { ...named, revision: z.uuid() };
export const createLivingSchema = reviewSchema
  .pick({
    query: true,
    year_from: true,
    year_to: true,
    exclude: true,
    themes: true,
  })
  .extend({
    ...named,
    index_name: indexName,
    index_revision: z.uuid().optional(),
    interval_days: z.number().int().min(1).max(365).optional(),
  });
export const listLivingSchema = z.object({
  ...page,
  due_only: z.boolean().optional(),
});
export const readLivingSchema = z.object({
  ...named,
  ...page,
  version: z.number().int().positive().optional(),
});
export const refreshLivingSchema = z.object(current);
export const historyLivingSchema = z.object({ ...named, ...page });
export const removeLivingSchema = z.object({
  ...current,
  confirm: z.literal(true),
});

type Rules = z.infer<typeof createLivingSchema>;
function reportFor(snapshot: Saved, rules: Rules) {
  const { index_name, query, year_from, year_to, exclude, themes } = rules;
  const rows = combine(snapshot.batches);
  const result = analyze(rows, {
    index_name,
    query,
    year_from,
    year_to,
    exclude,
    themes,
    limit: Math.max(rows.length, 1),
  });
  if (!("evidence" in result))
    throw new LibraryError("Expected a literature review.");
  const { limit, offset, ...protocol } = result.protocol;
  const coverage = summary(snapshot, rows);
  return { ...result, protocol, evidence: result.evidence, index: coverage };
}
type Report = ReturnType<typeof reportFor>;
type Version = {
  snapshot: Saved;
  rules: Rules;
  report: Report;
  version: number;
  revision: string;
  created: string;
  changes: { added: string[]; changed: string[]; no_longer_seen: string[] };
};
function present(v: Version) {
  const interval_days = v.rules.interval_days ?? 30;
  const next_due = new Date(
    Date.parse(v.snapshot.updated) + interval_days * 86400000,
  ).toISOString();
  return {
    review_name: v.rules.review_name,
    version: v.version,
    revision: v.revision,
    created: v.created,
    index: v.report.index,
    coverage_warning: v.report.index.coverage_warning,
    integrity_leads: v.report.index.integrity_leads,
    screening: v.report.screening,
    changes: v.changes,
    interval_days,
    next_due,
    due: Date.now() >= Date.parse(next_due),
    scope:
      "Changes compare included records against the previous bounded provider sample. Changed IDs reflect metadata or source coverage differences, not necessarily publication revisions. Check partial batches. A disappearance is not a retraction.",
  };
}
function exists(db: DatabaseSync) {
  return !!db
    .prepare(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='living_versions'",
    )
    .get();
}
export function get(db: DatabaseSync, name: string, version?: number): Version {
  const row =
    exists(db) &&
    db
      .prepare(
        "SELECT data FROM living_versions WHERE name=? AND (? IS NULL OR version=?) ORDER BY version DESC LIMIT 1",
      )
      .get(name, version ?? null, version ?? null);
  if (!row) throw new LibraryError("Review or version missing.");
  return JSON.parse(String(row.data));
}
function check(db: DatabaseSync, name: string, revision: string) {
  const v = get(db, name);
  if (v.revision !== revision)
    throw new LibraryError(
      "Review changed. Check the latest revision and retry.",
    );
  return v;
}
function append(
  db: DatabaseSync,
  rules: Rules,
  snapshot: Saved,
  previous?: Version,
) {
  const report = reportFor(snapshot, rules);
  const old = new Set(previous?.report.evidence.map((r) => r.id));
  const now = new Set(report.evidence.map((r) => r.id));
  // Exclude provider ranks, order and timestamps from the comparison.
  function records(s: Saved) {
    const fields = new Map<string, Set<string>>();
    for (const batch of s.batches) {
      for (const { id, rank: _rank, ...metadata } of batch.entries) {
        const values = fields.get(id) ?? new Set<string>();
        values.add(JSON.stringify([batch.source, metadata]));
        fields.set(id, values);
      }
    }
    return new Map(
      [...fields].map(([id, values]) => [
        id,
        JSON.stringify([...values].sort()),
      ]),
    );
  }
  const before = previous
    ? records(previous.snapshot)
    : new Map<string, string>();
  const after = records(snapshot);
  const changes = {
    added: [...now].filter((id) => !old.has(id)),
    changed: [...now].filter(
      (id) => old.has(id) && before.get(id) !== after.get(id),
    ),
    no_longer_seen: [...old].filter((id) => !now.has(id)),
  };
  const v: Version = {
    snapshot,
    rules,
    report,
    version: (previous?.version ?? 0) + 1,
    revision: randomUUID(),
    created: new Date().toISOString(),
    changes,
  };
  const info = present(v);
  db.prepare(
    "INSERT INTO living_versions(name,version,next_due,summary,data) VALUES(?,?,?,?,?)",
  ).run(
    rules.review_name,
    v.version,
    info.next_due,
    JSON.stringify(info),
    JSON.stringify(v),
  );
  return info;
}
export async function createLiving(input: z.input<typeof createLivingSchema>) {
  const rules = createLivingSchema.parse(input);
  return transaction(true, (db) => {
    const snapshot = load(db, rules.index_name);
    if (!snapshot)
      throw new LibraryError(
        "No such local index. Check list_research_indexes.",
      );
    if (rules.index_revision && rules.index_revision !== snapshot.revision)
      throw new LibraryError("Index changed. Check its latest revision.");
    db.exec(
      "CREATE TABLE IF NOT EXISTS living_versions(name TEXT NOT NULL,version INTEGER NOT NULL,next_due TEXT NOT NULL,summary TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(name,version))",
    );
    if (
      db
        .prepare("SELECT 1 FROM living_versions WHERE name=?")
        .get(rules.review_name)
    )
      throw new LibraryError("Review name already used.");
    return append(db, rules, snapshot);
  });
}
export async function refreshLiving(
  input: z.input<typeof refreshLivingSchema>,
) {
  const { review_name, revision } = refreshLivingSchema.parse(input);
  const prior = await transaction(false, (db) =>
    check(db, review_name, revision),
  );
  const { index_name, query } = prior.snapshot;
  // Network requests never hold a writer lock. Compare the revision again at commit.
  const snapshot = await fetchSnapshot({ index_name, query }, prior.snapshot);
  return transaction(true, (db) => {
    check(db, review_name, revision);
    return append(db, prior.rules, snapshot, prior);
  });
}
function compact(raw: unknown) {
  const data: ReturnType<typeof present> = JSON.parse(String(raw));
  const { added, changed, no_longer_seen } = data.changes;
  return {
    ...data,
    changes: {
      added: added.length,
      changed: changed.length,
      no_longer_seen: no_longer_seen.length,
    },
  };
}
export async function historyLiving(
  input: z.input<typeof historyLivingSchema>,
) {
  const {
    review_name,
    offset = 0,
    limit = 10,
  } = historyLivingSchema.parse(input);
  return transaction(false, (db) => {
    if (
      !exists(db) ||
      !db.prepare("SELECT 1 FROM living_versions WHERE name=?").get(review_name)
    )
      throw new LibraryError("Review missing.");
    const rows = db
      .prepare(
        "SELECT summary FROM living_versions WHERE name=? ORDER BY version DESC LIMIT ? OFFSET ?",
      )
      .all(review_name, limit + 1, offset);
    return {
      results: rows.slice(0, limit).map((row) => {
        const { version, revision, created, index, screening, changes } =
          compact(row.summary);
        return {
          version,
          revision,
          created,
          partial: index.partial,
          coverage_warning: index.coverage_warning,
          integrity_leads: index.integrity_leads,
          included: screening.included,
          ...changes,
        };
      }),
      next_offset: rows.length > limit ? offset + limit : null,
    };
  });
}
export async function listLiving(input: z.input<typeof listLivingSchema>) {
  const {
    offset = 0,
    limit = 10,
    due_only = false,
  } = listLivingSchema.parse(input);
  return transaction(false, (db) => {
    if (!exists(db)) return { results: [], next_offset: null };
    const now = new Date().toISOString();
    const rows = db
      .prepare(
        "SELECT summary,next_due FROM living_versions v WHERE version=(SELECT MAX(version) FROM living_versions WHERE name=v.name) AND (?=0 OR next_due<=?) ORDER BY next_due,name LIMIT ? OFFSET ?",
      )
      .all(Number(due_only), now, limit + 1, offset);
    return {
      results: rows.slice(0, limit).map((row) => ({
        ...compact(row.summary),
        due: String(row.next_due) <= now,
      })),
      next_offset: rows.length > limit ? offset + limit : null,
    };
  });
}
export async function readLiving(input: z.input<typeof readLivingSchema>) {
  const {
    review_name,
    version,
    limit = 8,
    offset = 0,
  } = readLivingSchema.parse(input);
  return transaction(false, (db) => {
    const v = get(db, review_name, version);
    const { evidence, scope, ...report } = v.report;
    return {
      ...report,
      ...present(v),
      review_scope: scope,
      interpretation:
        "The overview samples the whole saved version and may cite records outside this page. Excerpt cues are heuristic. Inspect original sources before drawing conclusions.",
      evidence: evidence.slice(offset, offset + limit),
      next_offset: offset + limit < evidence.length ? offset + limit : null,
    };
  });
}
export async function removeLiving(input: z.input<typeof removeLivingSchema>) {
  const { review_name, revision } = removeLivingSchema.parse(input);
  return transaction(true, (db) => {
    check(db, review_name, revision);
    if (
      db
        .prepare(
          "SELECT 1 FROM sqlite_master WHERE type='table' AND name='evidence_matrices'",
        )
        .get()
    )
      db.prepare("DELETE FROM evidence_matrices WHERE review_name=?").run(
        review_name,
      );
    const removed_versions = db
      .prepare("DELETE FROM living_versions WHERE name=?")
      .run(review_name).changes;
    return { removed: true, review_name, removed_versions };
  });
}
