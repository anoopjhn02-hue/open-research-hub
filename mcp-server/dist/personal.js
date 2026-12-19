import { z } from "zod";
import { homedir } from "node:os";
import { join, isAbsolute } from "node:path";
import { mkdirSync, existsSync } from "node:fs";
export class LibraryError extends Error {
}
const short = z.string().trim().min(1).max(200);
export const key = z.string().regex(/^[A-Z0-9]{8}$/);
export const labels = z
    .array(short)
    .max(30)
    .transform((a) => [...new Set(a)]);
export const state = z.enum(["to_read", "reading", "read", "archived"]);
export const paper = z.object({
    title: z.string().trim().min(1).max(2000),
    authors: z.array(short).max(100).optional(),
    year: z.number().int().min(1).max(9999).optional(),
    doi: z
        .string()
        .trim()
        .max(300)
        .transform((s) => s
        .replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "")
        .toLowerCase())
        .pipe(z.string().regex(/^10\.\d{4,9}\/\S+$/))
        .optional(),
    url: z
        .url({ protocol: /^https?$/ })
        .max(2000)
        .refine((s) => URL.canParse(s) && !new URL(s).username && !new URL(s).password)
        .optional(),
});
export const fields = {
    tags: labels.optional(),
    collection: short.optional(),
    status: state.optional(),
    note: z.string().max(8000).optional(),
};
const edit = z.object(fields);
export const ref = {
    id: z.number().int().positive(),
    revision: z.number().int().positive(),
};
export const filters = z.object({
    query: short.optional(),
    collection: short.optional(),
    tag: short.optional(),
    status: state.optional(),
    id: ref.id.optional(),
    include_notes: z.boolean().optional(),
    offset: z.number().int().min(0).optional(),
    limit: z.number().int().min(1).max(25).optional(),
});
export async function transaction(write, fn) {
    const dir = process.env.RESEARCH_HUB_HOME || join(homedir(), ".open-research-hub");
    if (!isAbsolute(dir))
        throw new LibraryError("Use an absolute RESEARCH_HUB_HOME directory.");
    let db;
    try {
        const { DatabaseSync } = await import("node:sqlite");
        if (write)
            mkdirSync(dir, { recursive: true, mode: 0o700 });
        const path = join(dir, "personal.sqlite");
        const empty = !write && !existsSync(path);
        db = empty
            ? new DatabaseSync(":memory:")
            : new DatabaseSync(path, { readOnly: !write });
        db.exec("PRAGMA busy_timeout=3000");
        if (write || empty)
            db.exec("CREATE TABLE IF NOT EXISTS papers(id INTEGER PRIMARY KEY AUTOINCREMENT, revision INTEGER DEFAULT 1, doi TEXT UNIQUE, zotero TEXT UNIQUE, url TEXT, data TEXT NOT NULL, updated TEXT NOT NULL)");
        db.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
        const result = fn(db);
        db.exec("COMMIT");
        return result;
    }
    catch (e) {
        if (e instanceof LibraryError)
            throw e;
        throw new LibraryError("Cannot access personal library. Check Node 22.13+, directory permissions and database locks.");
    }
    finally {
        db?.close();
    }
}
export async function save(rows, meta = {}) {
    return transaction(true, (db) => {
        const results = rows.map((row) => {
            const { zotero, ...raw } = row;
            const p = paper.parse(raw);
            const existing = db
                .prepare("SELECT id, revision FROM papers WHERE doi=? OR zotero=? OR (url=? AND (doi IS NULL OR ? IS NULL))")
                .all(p.doi ?? null, zotero ?? null, p.url ?? null, p.doi ?? null);
            if (existing.length > 1)
                throw new LibraryError("Conflicting identifiers. Review duplicates before importing.");
            if (existing.length)
                return { ...existing[0], action: "skipped", title: p.title };
            const data = {
                ...p,
                ...edit.parse(meta),
                status: meta.status ?? "to_read",
                tags: meta.tags ?? [],
            };
            const id = db
                .prepare("INSERT INTO papers(doi,zotero,url,data,updated) VALUES(?,?,?,?,?)")
                .run(p.doi ?? null, zotero ?? null, p.url ?? null, JSON.stringify(data), new Date().toISOString()).lastInsertRowid;
            return { id, revision: 1, action: "saved", title: p.title };
        });
        return { results };
    });
}
export async function list(f) {
    return transaction(false, (db) => {
        const limit = f.limit ?? 10, offset = f.offset ?? 0;
        const results = [];
        let total = 0;
        for (const row of db
            .prepare("SELECT * FROM papers ORDER BY updated DESC,id DESC")
            .iterate()) {
            if (f.id && f.id !== row.id)
                continue;
            const { note, ...p } = JSON.parse(String(row.data));
            if ((f.collection && p.collection !== f.collection) ||
                (f.tag && !p.tags.includes(f.tag)) ||
                (f.status && p.status !== f.status))
                continue;
            const text = [
                p.title,
                p.doi,
                p.url,
                p.collection,
                ...p.tags,
                ...(p.authors ?? []),
                f.include_notes ? note : "",
            ]
                .join(" ")
                .toLowerCase();
            if (f.query && !text.includes(f.query.toLowerCase()))
                continue;
            if (total++ >= offset && results.length < limit)
                results.push({
                    ...p,
                    id: row.id,
                    revision: row.revision,
                    zotero_key: row.zotero,
                    updated: row.updated,
                    ...(f.include_notes ? { note } : {}),
                });
        }
        return {
            results,
            total,
            next_offset: offset + limit < total ? offset + limit : null,
        };
    });
}
export async function change(id, revision, patch) {
    return transaction(true, (db) => {
        const row = db
            .prepare("SELECT data FROM papers WHERE id=? AND revision=?")
            .get(id, revision);
        if (!row)
            throw new LibraryError("Missing or changed record. Search your personal library again.");
        if (patch === null) {
            db.prepare("DELETE FROM papers WHERE id=?").run(id);
            return { id, removed: true };
        }
        const data = { ...JSON.parse(String(row.data)), ...edit.parse(patch) };
        db.prepare("UPDATE papers SET data=?, revision=revision+1, updated=? WHERE id=?").run(JSON.stringify(data), new Date().toISOString(), id);
        return { id, revision: revision + 1 };
    });
}
