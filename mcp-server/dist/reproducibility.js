import { json } from "./http.js";
import { citationMatch } from "./evidence.js";
const rules = [
    [
        "documentation",
        /(^|\/)readme(?:\.\w+)?$/i,
        "Locate setup instructions and expected results.",
    ],
    [
        "citation",
        /(^|\/)citation\.(cff|bib)$/i,
        "Check the paper identifier and software version.",
    ],
    [
        "license",
        /(^|\/)(license|licence|copying)(?:[.-].*)?$/i,
        "Check reuse rights for code and data separately.",
    ],
    [
        "environment",
        /(^|\/)(requirements[^/]*\.txt|pyproject\.toml|package\.json|environment\.ya?ml|project\.toml|description|cargo\.toml|go\.mod|pom\.xml)$/i,
        "Record runtime, system libraries and package versions.",
    ],
    [
        "lockfile",
        /(^|\/)(requirements\.lock|poetry\.lock|uv\.lock|pipfile\.lock|pdm\.lock|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|renv\.lock|manifest\.toml|cargo\.lock|conda-lock\.ya?ml|go\.sum)$/i,
        "Verify pins and hashes on the target platform.",
    ],
    [
        "container",
        /(^|\/)(dockerfile(\..*)?|containerfile|singularity|(?:docker-)?compose\.ya?ml)$/i,
        "Check the image digest and system dependencies.",
    ],
    [
        "workflow",
        /(^|\/)(makefile|snakefile|main\.nf|reproduce\.\w+|run_all\.\w+|dvc\.yaml)$/i,
        "Confirm the entry point reproduces the published output.",
    ],
    [
        "tests",
        /(^|\/)(tests?\/.+|test_[^/]+\.py|[^/]+\.(test|spec)\.[cm]?[jt]sx?)$/i,
        "Check whether tests exercise the published result.",
    ],
    [
        "continuous_integration",
        /^\.github\/workflows\/[^/]+\.ya?ml$/i,
        "Check recent CI outcomes for this revision.",
    ],
    [
        "data_instructions",
        /(^|\/)(data(sets?)?\/readme(?:\.\w+)?|data[_-]?availability\.\w+|download[_-]?data\.\w+|[^/]+\.dvc|checksums?(\.\w+)?)$/i,
        "Verify dataset access, version, checksum and splits.",
    ],
];
export function scan(entries, truncated) {
    const paths = entries
        .filter((e) => e.type === "blob" &&
        /^100(644|755)$/.test(e.mode) &&
        !/(^|\/)(node_modules|vendor|\.venv|dist|build)\//i.test(e.path))
        .map((e) => e.path);
    return rules.map(([check, pattern, follow_up]) => {
        const matches = paths.filter((path) => pattern.test(path));
        return {
            check,
            status: matches.length ? "found" : truncated ? "unknown" : "not_detected",
            paths: matches.slice(0, 3),
            follow_up,
        };
    });
}
const sha = /^[a-f0-9]{40}$/i;
export async function reproducibility({ repository, commit, identifier, }) {
    if (!/^[a-z\d][a-z\d-]{0,38}\/[\w.-]{1,100}$/i.test(repository) ||
        /\/\.{1,2}$/.test(repository) ||
        (commit && !sha.test(commit)))
        throw Error("Invalid repository or commit");
    if (identifier)
        citationMatch("", identifier);
    const base = "https://api.github.com/repos/" + repository;
    const meta = await json(base);
    if (meta.private !== false ||
        meta.full_name?.toLowerCase() !== repository.toLowerCase())
        throw Error("Repository unavailable");
    const [rev] = await json(base + "/commits", {
        sha: commit ?? meta.default_branch,
        per_page: "1",
    });
    const treeSha = rev?.commit?.tree?.sha;
    if (!sha.test(rev?.sha) ||
        !sha.test(treeSha) ||
        (commit && rev.sha !== commit.toLowerCase()))
        throw Error("Could not resolve revision");
    const tree = await json(base + "/git/trees/" + treeSha, { recursive: "1" });
    if (tree.sha !== treeSha || !Array.isArray(tree.tree))
        throw Error("Invalid tree");
    const checks = scan(tree.tree, tree.truncated !== false);
    const warnings = [];
    if (tree.truncated !== false)
        warnings.push("Incomplete tree. Unseen files are unknown.");
    const evidence = [];
    let readme;
    try {
        const file = await json(base + "/readme", { ref: rev.sha });
        if (file.encoding !== "base64" ||
            typeof file.content !== "string" ||
            file.size > 1000000)
            throw Error("Unsupported README");
        const text = Buffer.from(file.content, "base64").toString("utf8");
        readme = file.html_url;
        const lines = text.split("\n");
        for (const [signal, pattern] of [
            [
                "example_command",
                /(^|[\x60$>]\s*)\s*(python3?|Rscript|make|npm (run|test)|snakemake|docker run|nextflow run)\s+\S+/i,
            ],
            [
                "randomness",
                /(?:\b(random seed|random_state|set\.seed|manual_seed)|--seed)\b/i,
            ],
            ["compute", /\b(GPU|CPU|RAM|CUDA|VRAM)\b/i],
            [
                "data_reference",
                /zenodo\.org|10\.5061\/dryad|huggingface\.co\/datasets|data availability|dataset doi/i,
            ],
        ]) {
            const n = lines.findIndex((line) => pattern.test(line));
            if (n >= 0)
                evidence.push({ signal, line: n + 1 });
        }
        if (identifier) {
            const match = citationMatch(text, identifier);
            if (match)
                evidence.push({ signal: "paper_identifier", line: match.line });
        }
    }
    catch {
        warnings.push("README unavailable or unsupported at this revision.");
    }
    return {
        repository: meta.full_name,
        commit: rev.sha,
        source: "https://github.com/" + repository + "/tree/" + rev.sha,
        tree_sha: treeSha,
        archived: meta.archived,
        license: meta.license?.spdx_id ?? null,
        checks,
        readme: {
            url: readme ?? null,
            signals: evidence,
            identifier: identifier ?? null,
        },
        warnings,
        execution: "not_run",
        scope: "Static filename and README signals only. Unknown or absent signals are not failures. License metadata is repository-level. Only public metadata and README text were fetched. No repository code was run or experimental results verified.",
    };
}
