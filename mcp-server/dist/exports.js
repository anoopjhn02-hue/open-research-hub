import { z } from "zod";
import { combine, indexName } from "./multisource.js";
import { get } from "./living.js";
import { transaction, LibraryError } from "./personal.js";
export const exportReviewSchema = z.object({
    review_name: indexName,
    version: z.number().int().positive().optional(),
});
const plain = (value) => value.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").trim();
const tex = (s) => plain(s).replace(/[\\{}#$%&_~^]/g, (c) => c === "\\"
    ? "\\textbackslash{}"
    : c === "~"
        ? "\\textasciitilde{}"
        : c === "^"
            ? "\\textasciicircum{}"
            : "\\" + c);
export function bib(r, i) {
    const fields = [
        ["title", tex(r.title)],
        ["author", r.authors.map(tex).filter(Boolean).join(" and ")],
        ["year", r.year?.toString()],
        ["doi", r.doi && tex(r.doi)],
        ["url", tex(r.url)],
    ];
    return ("@misc{hub" +
        (i + 1) +
        ",\n" +
        fields
            .filter(([, v]) => v)
            .map(([k, v]) => "  " + k + " = {" + v + "}")
            .join(",\n") +
        "\n}\n");
}
export function risEntry(r) {
    return ([
        "TY  - GEN",
        "TI  - " + plain(r.title),
        ...r.authors
            .map(plain)
            .filter(Boolean)
            .map((a) => "AU  - " + a),
        ...(r.year ? ["PY  - " + r.year] : []),
        ...(r.doi ? ["DO  - " + plain(r.doi)] : []),
        "UR  - " + plain(r.url),
        "ER  - ",
    ].join("\r\n") + "\r\n");
}
export async function exportReview(input) {
    const p = exportReviewSchema.parse(input);
    const { version, report, snapshot } = await transaction(false, (db) => get(db, p.review_name, p.version));
    const identified = snapshot.batches.reduce((sum, b) => sum + b.entries.length, 0);
    const { duplicate, ...excluded_by_reason } = report.screening.excluded;
    const screened = report.screening.examined - duplicate, duplicates_removed = identified - screened;
    const ids = new Set(report.evidence.map((e) => e.id));
    const rows = combine(snapshot.batches).filter((r) => ids.has(r.id));
    const included = rows.length;
    if (included !== report.screening.included ||
        included + Object.values(excluded_by_reason).reduce((a, b) => a + b, 0) !==
            screened ||
        duplicates_removed < 0)
        throw new LibraryError("Inconsistent review counts.");
    const coverage_warning = report.index.coverage_warning;
    const integrity_leads = report.index.integrity_leads ?? [];
    const integrity_warning = "Stored metadata only. Leads can concern excluded works. Check original notices before citing. Missing signals cannot establish that a paper is current.";
    const markdown = [
        "# PRISMA summary for review version " + version,
        "",
        "Observed metadata screening only. Inclusion requires human verification.",
        ...(coverage_warning ? [coverage_warning] : []),
        ...(report.index.partial
            ? ["Incomplete or retained provider batches."]
            : []),
        "",
        "- Identified: " + identified,
        "- Duplicates removed: " + duplicates_removed,
        "- Screened: " + screened,
        "- Excluded by reason",
        ...Object.entries(excluded_by_reason).map(([k, v]) => "  - " + k + ": " + v),
        "- Included: " + included,
        "",
        "## Integrity leads",
        "",
        integrity_warning,
        "",
        ...integrity_leads.map((l) => "- High priority for human verification: " +
            l.kind +
            " (" +
            l.source +
            ") " +
            encodeURI(l.record_id) +
            (l.target_id ? " → " + encodeURI(l.target_id) : "") +
            (l.reported_by?.length ? " via " + l.reported_by.join(", ") : "")),
        "",
    ].join("\n");
    return {
        version,
        integrity_leads,
        integrity_warning,
        partial: report.index.partial,
        identified,
        duplicates_removed,
        screened,
        excluded_by_reason,
        included,
        coverage_warning,
        markdown,
        bibtex: rows.map(bib).join("\n"),
        ris: rows.map(risEntry).join("\r\n"),
    };
}
