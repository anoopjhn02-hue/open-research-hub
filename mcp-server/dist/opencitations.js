// Only the citing DOI leaves this process. Match the complete ordered pair locally.
const starts = [];
const hasDOI = (ids, doi) => typeof ids === "string" &&
    ids
        .toLowerCase()
        .split(/\s+/)
        .includes("doi:" + doi);
export async function crossCheck(from, to) {
    const source = "https://api.opencitations.net/index/v2/references/doi:" +
        from.split("/").map(encodeURIComponent).join("/");
    const result = {
        from,
        to,
        source,
        scope: "OpenCitations Index (CC0). Coverage is incomplete. A citation does not establish support.",
    };
    const unavailable = { ...result, status: "unavailable" };
    const inconclusive = { ...result, status: "inconclusive" };
    const now = Date.now();
    while (starts.length && starts[0] <= now - 60000)
        starts.shift();
    if (starts.length >= 180)
        return unavailable;
    starts.push(now);
    try {
        const response = await fetch(source, {
            headers: { Accept: "application/json" },
            redirect: "error",
            signal: AbortSignal.timeout(10000),
        });
        if (response.status !== 200 || !response.body) {
            await response.body?.cancel();
            return response.status === 404 || response.status === 206
                ? inconclusive
                : unavailable;
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8", { fatal: true });
        let size = 0, body = "";
        for (;;) {
            const { done, value } = await reader.read();
            if (done)
                break;
            size += value.byteLength;
            if (size > 1048576) {
                await reader.cancel();
                return { ...inconclusive, warning: "Reference list exceeds 1 MiB." };
            }
            body += decoder.decode(value, { stream: true });
        }
        const edges = JSON.parse(body + decoder.decode());
        if (!Array.isArray(edges))
            return unavailable;
        const edge = edges.find((e) => hasDOI(e?.citing, from) && hasDOI(e?.cited, to));
        if (!edge)
            return inconclusive;
        return {
            ...result,
            status: "listed",
            oci: typeof edge.oci === "string" && /^\d{1,100}-\d{1,100}$/.test(edge.oci)
                ? edge.oci
                : undefined,
        };
    }
    catch {
        return unavailable;
    }
}
