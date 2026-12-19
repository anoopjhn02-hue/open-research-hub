import { open, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import { studentBrief } from "./trace-input.js";
import { planWorkspace } from "./workspace.js";
import { LibraryError } from "./personal.js";
// Called only from the explicit CLI branch. No filename is accepted from MCP.
export async function exportStudent(input, output) {
    if (!input || !output || extname(input).toLowerCase() !== ".json")
        throw new LibraryError("Pass an input .json file and a new .pptx or .md filename.");
    const file = await open(input, "r");
    let raw;
    try {
        const st = await file.stat();
        if (!st.isFile() || st.size > 1024 * 1024)
            throw new LibraryError("Expected a JSON file of at most 1 MiB.");
        raw = await file.readFile("utf8");
    }
    finally {
        await file.close();
    }
    const config = JSON.parse(raw.replace(/^\uFEFF/, ""));
    const brief = config?.duration_minutes !== undefined || config?.word_count !== undefined
        ? await planWorkspace(config)
        : await studentBrief(config);
    const ext = extname(output).toLowerCase();
    if (ext !== ".md" && !(ext === ".pptx" && brief.format === "presentation"))
        throw new LibraryError("Use .md for a brief or .pptx for presentation input.");
    const data = ext === ".md"
        ? brief.markdown
        : await (await import("./deck.js")).renderDeck(brief);
    await writeFile(output, data, { flag: "wx", mode: 0o600 });
}
