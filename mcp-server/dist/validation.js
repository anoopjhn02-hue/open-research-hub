import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { runBenchmark } from "./benchmark.js";
import { compareMetadata, citationSchema } from "./citation.js";
import { inspect, textSchema } from "./fulltext.js";
import reference from "./benchmark-baseline.json" with { type: "json" };
import hybridStudy from "./hybrid-result.json" with { type: "json" };
import scifact from "./scifact-result.json" with { type: "json" };
const record = {
    registry: "Crossref",
    url: "https://example.org/",
    status: "found",
    data: {
        title: "City maps: a survey",
        years: [2020, 2021],
        first_author_family: "Jose",
    },
};
const missing = { ...record, status: "not_found", data: undefined };
const absent = { ...missing, registry: "DataCite" };
const registry = [
    {
        input: {
            title: "CITY MAPS, a survey",
            year: 2020,
            first_author_family: "Jose",
        },
        sources: [record],
        expected: "supplied_fields_match",
    },
    {
        input: { year: 2021 },
        sources: [record],
        expected: "supplied_fields_match",
    },
    { input: { year: 2023 }, sources: [record], expected: "metadata_mismatch" },
    {
        input: { title: "City maps revisited", year: 2021 },
        sources: [record],
        expected: "metadata_mismatch",
    },
    { input: { venue: "Maps" }, sources: [record], expected: "incomplete" },
    { input: {}, sources: [missing, absent], expected: "not_found" },
    {
        input: {},
        sources: [missing, { ...absent, status: "unavailable" }],
        expected: "unavailable",
    },
    {
        input: {},
        sources: [missing, { ...record, registry: "DataCite" }],
        expected: "doi_found",
    },
];
const blocks = [
    { section: "Methods", text: "We mapped two cities." },
    { section: "Results", text: "The paths overlapped in both cities." },
];
const quotes = [
    { quote: "We mapped two cities.", expected: 1 },
    { quote: "paths   overlapped in both", expected: 2 },
    { quote: "paths overlapped in both", section: "Methods", expected: null },
    { quote: "paths overlapped in three", expected: null },
    { quote: "Paths overlapped in both", expected: null },
];
function citationCases() {
    const cases = [
        ...registry.map(({ input, sources, expected }, i) => {
            const { status } = compareMetadata(citationSchema.parse({ doi: "10.1234/example", ...input }), sources);
            return { id: "metadata-" + (i + 1), expected, observed: status };
        }),
        ...quotes.map(({ quote, section, expected }, i) => {
            const found = inspect(blocks, textSchema.parse({ identifier: "PMC1234", quote, section })).quotation;
            return {
                id: "quote-" + (i + 1),
                expected,
                observed: found?.match?.paragraph ?? null,
            };
        }),
    ];
    return {
        fixture_sha256: createHash("sha256")
            .update(JSON.stringify({ registry, blocks, quotes }))
            .digest("hex"),
        correct: cases.filter((c) => c.expected === c.observed).length,
        total: cases.length,
        cases,
    };
}
export async function computeReport() {
    return {
        ...(await runBenchmark({ include_cases: true })),
        citation: citationCases(),
    };
}
export const validationSchema = z.object({
    include_cases: z.boolean().optional(),
});
export function changes(result, baseline = reference) {
    const actual = new Map(Object.entries(JSON.parse(JSON.stringify(result))));
    const expected = new Map(Object.entries(baseline));
    return [...new Set([...actual.keys(), ...expected.keys()])].filter((key) => !isDeepStrictEqual(actual.get(key), expected.get(key)));
}
export async function validation(input) {
    const report = await computeReport();
    const changed = changes(report);
    if (!validationSchema.parse(input).include_cases) {
        for (const suite of [
            report.retrieval,
            report.quality,
            report.screening,
            report.citation,
        ])
            if (suite)
                Reflect.deleteProperty(suite, "cases");
    }
    return {
        matches_baseline: changed.length === 0,
        changed_sections: changed,
        ...report,
    };
}
export const publicReport = {
    scope: "Historical English retrieval run on BEIR SciFact, base 2e93e74. Macro averages over all 300 queries. Judged relevance may include contradictions. No claim verification. Times are hardware dependent.",
    protocol: "https://github.com/anoopjhn02-hue/open-research-hub/blob/main/BENCHMARK-PROTOCOL.md",
    ...scifact,
    hybrid_study: {
        version: "0.14.0",
        protocol: "https://github.com/anoopjhn02-hue/open-research-hub/blob/main/HYBRID-RESULTS.md",
        ...hybridStudy,
    },
};
