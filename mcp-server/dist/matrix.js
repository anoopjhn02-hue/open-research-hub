import { z } from "zod";
import { randomUUID } from "node:crypto";
import { transaction, LibraryError } from "./personal.js";
import { get } from "./living.js";
import { combine, indexName } from "./multisource.js";
import { formats } from "./formats.js";
const text = (max) => z.string().trim().min(1).max(max);
const column = text(80);
const cell = z.object({ column, value: text(400), citation: text(300) });
const row = z.object({
    record_id: text(500),
    decision: text(150).optional(),
    notes: text(2000).optional(),
    cells: z.array(cell).max(20),
});
export const exportMatrixSchema = z.object({
    review_name: indexName,
    version: z.number().int().positive(),
});
export const saveMatrixSchema = exportMatrixSchema.extend({
    revision: z.uuid(),
    matrix_revision: z.uuid().optional(),
    columns: z.array(column).min(1).max(20),
    rows: z.array(row).max(200),
});
const unique = (items) => new Set(items).size === items.length;
export async function saveMatrix(input) {
    const { review_name, version, revision, matrix_revision, columns, rows } = saveMatrixSchema.parse(input);
    const data = JSON.stringify({ columns, rows });
    if (data.length > 300000)
        throw new LibraryError("Matrix exceeds 300000 characters.");
    if (!unique(columns.map((c) => c.toLowerCase())) ||
        !unique(rows.map((r) => r.record_id)) ||
        rows.some((r) => !unique(r.cells.map((c) => c.column)) ||
            r.cells.some((c) => !columns.includes(c.column))))
        throw new LibraryError("Use unique columns, records and cells with known column names.");
    return transaction(true, (db) => {
        const v = get(db, review_name, version);
        if (v.revision !== revision)
            throw new LibraryError("Review revision mismatch.");
        const ids = new Set(combine(v.snapshot.batches).map((r) => r.id));
        if (rows.some((r) => !ids.has(r.record_id)))
            throw new LibraryError("Record outside this version.");
        db.exec("CREATE TABLE IF NOT EXISTS evidence_matrices(review_name TEXT NOT NULL,version INTEGER NOT NULL,matrix_revision TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(review_name,version))");
        const old = db
            .prepare("SELECT matrix_revision FROM evidence_matrices WHERE review_name=? AND version=?")
            .get(review_name, version);
        if (old?.matrix_revision !== matrix_revision)
            throw new LibraryError("Matrix revision mismatch. Export again before replacing.");
        const next = randomUUID();
        db.prepare("INSERT OR REPLACE INTO evidence_matrices(review_name,version,matrix_revision,data) VALUES(?,?,?,?)").run(review_name, version, next, data);
        return {
            matrix_revision: next,
            coverage_warning: v.report.index.coverage_warning,
        };
    });
}
export async function exportMatrix(input) {
    const ref = exportMatrixSchema.parse(input);
    const result = await transaction(false, (db) => {
        const v = get(db, ref.review_name, ref.version);
        const r = db
            .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='evidence_matrices'")
            .get() &&
            db
                .prepare("SELECT matrix_revision,data FROM evidence_matrices WHERE review_name=? AND version=?")
                .get(ref.review_name, ref.version);
        if (!r)
            throw new LibraryError("Matrix missing.");
        const saved = saveMatrixSchema
            .pick({ columns: true, rows: true })
            .parse(JSON.parse(String(r.data)));
        const titles = new Map(combine(v.snapshot.batches).map((r) => [r.id, r.title]));
        return {
            ...ref,
            revision: v.revision,
            matrix_revision: String(r.matrix_revision),
            columns: saved.columns,
            coverage_warning: v.report.index.coverage_warning,
            rows: saved.rows.map((r) => ({ ...r, title: titles.get(r.record_id) })),
        };
    });
    return { ...result, ...formats(result.columns, result.rows) };
}
