import { AsyncLocalStorage } from "node:async_hooks";
const direct = new AsyncLocalStorage();
export function withoutCache(job) {
    return direct.run(true, job);
}
const cache = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let queue = Promise.resolve();
let next = 0;
const slots = new Map();
async function throttle(host) {
    if (!["api.crossref.org", "api.semanticscholar.org"].includes(host))
        return;
    const now = Date.now(), start = Math.max(now, slots.get(host) ?? 0);
    slots.set(host, start + 1050);
    await sleep(start - now);
}
async function arxiv(url, options) {
    const work = queue.then(async () => {
        await sleep(Math.max(0, next - Date.now()));
        try {
            const response = await fetch(url, {
                ...options,
                signal: AbortSignal.timeout(15000),
            });
            await response.text().then((t) => {
                body.set(response, t);
            });
            return response;
        }
        finally {
            next = Date.now() + 3100;
        }
    });
    queue = work.then(() => { }, () => { });
    return work;
}
const body = new WeakMap();
export async function request(url, headers = {}, wait = sleep) {
    const cached = cache.get(url);
    if (!direct.getStore() && cached && cached.until > Date.now())
        return cached.value;
    const host = new URL(url).hostname;
    for (let n = 0; n <= 3; n++) {
        await throttle(host);
        const options = {
            headers: {
                "User-Agent": "OpenResearchHub/0.1 (mailto:" +
                    (process.env.CONTACT_EMAIL || "research-bot@example.com") +
                    ")",
                ...headers,
            },
            signal: AbortSignal.timeout(host === "www.ebi.ac.uk" ? 22000 : 15000),
        };
        const response = host === "export.arxiv.org"
            ? await arxiv(url, options)
            : await fetch(url, options);
        if (response.ok) {
            const value = body.get(response) ?? (await response.text());
            if (value.length < 2000000) {
                if (cache.size >= 80)
                    cache.delete(cache.keys().next().value);
                cache.set(url, { until: Date.now() + 900000, value });
            }
            return value;
        }
        if (!response.bodyUsed)
            await response.body?.cancel();
        if (response.status !== 429 || n === 3)
            throw Error(host + " HTTP " + response.status);
        const after = response.headers.get("retry-after") || "0";
        const delay = Number.isNaN(+after)
            ? Date.parse(after) - Date.now()
            : +after * 1000;
        if (delay > 30000 || !Number.isFinite(delay))
            throw Error(host + " rate limited");
        await wait(Math.max(delay, 1000 * 2 ** n) + Math.random() * 300);
    }
    throw Error("Retry limit");
}
export async function json(url, params = {}, headers) {
    const u = new URL(url);
    for (const [k, v] of Object.entries(params))
        u.searchParams.set(k, v);
    if (u.hostname === "api.openalex.org" && process.env.OPENALEX_API_KEY)
        u.searchParams.set("api_key", process.env.OPENALEX_API_KEY);
    try {
        return JSON.parse(await request(u.href, headers));
    }
    catch (error) {
        // One bounded retry for transient DataCite failures. HTTP 429 has its own policy.
        if (u.hostname !== "api.datacite.org" ||
            !(error instanceof Error) ||
            !(error.name === "TimeoutError" ||
                error.message === "fetch failed" ||
                /^api\.datacite\.org HTTP (502|503|504)$/.test(error.message)))
            throw error;
        await sleep(750);
        return JSON.parse(await request(u.href, headers));
    }
}
