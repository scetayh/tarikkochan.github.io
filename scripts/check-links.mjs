import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA_URL = new URL('../assets/json/domains.json', import.meta.url);

function parseArgs(argv) {
    const options = {
        report: null,
        failOnDead: false,
        timeoutMs: 20000,
        concurrency: 4
    };

    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '--report') options.report = argv[++i];
        else if (arg === '--fail-on-dead') options.failOnDead = true;
        else if (arg === '--timeout') options.timeoutMs = Number(argv[++i]) || options.timeoutMs;
        else if (arg === '--concurrency') options.concurrency = Math.max(1, Number(argv[++i]) || options.concurrency);
        else {
            console.warn(`Ignoring unknown argument: ${arg}`);
        }
    }

    return options;
}

function getHref(domain) {
    return /^https?:\/\//i.test(domain) ? domain : `https://${domain}`;
}

function classifyStatus(status) {
    if (status >= 200 && status < 400) return 'ok';
    if (status === 404 || status === 410) return 'dead';
    return 'warn';
}

async function checkEntry(entry, timeoutMs) {
    const url = getHref(entry.domain);
    const startedAt = Date.now();

    try {
        const response = await fetch(url, {
            method: 'GET',
            redirect: 'follow',
            signal: AbortSignal.timeout(timeoutMs),
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; tarikkochan-link-checker/1.0; +https://tarikkochan.top/)',
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
            }
        });

        const kind = classifyStatus(response.status);
        const finalUrl = response.url && response.url !== url ? response.url : '';
        try {
            await response.body?.cancel();
        } catch (error) {
            // Ignore body cancellation errors
        }

        return {
            item: entry,
            url,
            status: response.status,
            kind,
            finalUrl,
            elapsedMs: Date.now() - startedAt,
            detail: ''
        };
    } catch (error) {
        return {
            item: entry,
            url,
            status: null,
            kind: 'dead',
            finalUrl: '',
            elapsedMs: Date.now() - startedAt,
            detail: error?.name === 'TimeoutError' ? `timeout after ${timeoutMs}ms` : (error?.cause?.code || error?.message || String(error))
        };
    }
}

async function runPool(entries, concurrency, worker) {
    const results = new Array(entries.length);
    let nextIndex = 0;

    async function workerLoop() {
        while (nextIndex < entries.length) {
            const current = nextIndex;
            nextIndex += 1;
            results[current] = await worker(entries[current], current);
        }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, () => workerLoop()));
    return results;
}

function escapeCell(value) {
    return String(value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function renderReport(results, generatedAt) {
    const counts = { ok: 0, warn: 0, dead: 0 };
    results.forEach(result => {
        counts[result.kind] += 1;
    });

    const lines = [
        '# 界域連結巡檢報告',
        '',
        `- 巡檢時間（UTC）：${generatedAt}`,
        `- 檢查條目：${results.length}（現存）`,
        `- 正常：${counts.ok} ・ 需確認：${counts.warn} ・ 失聯：${counts.dead}`,
        '',
        '| 狀態 | 題銘 | 域名 | HTTP | 備註 |',
        '| --- | --- | --- | --- | --- |'
    ];

    const kindLabel = { ok: '正常', warn: '需確認', dead: '失聯' };

    results.forEach(result => {
        const note = [
            result.detail,
            result.finalUrl ? `→ ${result.finalUrl}` : '',
            `${result.elapsedMs}ms`
        ].filter(Boolean).join(' ');
        lines.push(`| ${kindLabel[result.kind]} | ${escapeCell(result.item.title)} | ${escapeCell(result.item.domain)} | ${result.status ?? '—'} | ${escapeCell(note)} |`);
    });

    lines.push('');
    lines.push('> 此報告由 `scripts/check-links.mjs` 自動產生。403/429 等站點防爬狀態僅列為「需確認」，請手動判斷是否已停用。');
    lines.push('');

    return { markdown: lines.join('\n'), counts };
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    const rawText = readFileSync(DATA_URL, 'utf-8');
    const data = JSON.parse(rawText);
    const enabledEntries = data.filter(item => item.enabled !== false);

    console.log(`Checking ${enabledEntries.length} enabled domain(s) with concurrency ${options.concurrency}, timeout ${options.timeoutMs}ms...`);

    const results = await runPool(enabledEntries, options.concurrency, (entry) => checkEntry(entry, options.timeoutMs));
    const generatedAt = new Date().toISOString();
    const { markdown, counts } = renderReport(results, generatedAt);

    for (const result of results) {
        const icon = result.kind === 'ok' ? 'OK  ' : result.kind === 'warn' ? 'WARN' : 'DEAD';
        const status = result.status ?? 'ERR';
        const extra = [result.detail, result.finalUrl ? `-> ${result.finalUrl}` : ''].filter(Boolean).join(' ');
        console.log(`[${icon}] ${status} ${result.item.domain} ${extra}`.trim());
    }

    console.log(`\nSummary: ${counts.ok} ok, ${counts.warn} warn, ${counts.dead} dead (${results.length} checked)`);

    if (options.report) {
        writeFileSync(fileURLToPath(new URL(options.report, `file://${process.cwd()}/`)), markdown);
        console.log(`Report written to ${options.report}`);
    }

    if (options.failOnDead && counts.dead > 0) {
        console.error(`${counts.dead} dead link(s) detected.`);
        process.exit(1);
    }
}

main().catch(error => {
    console.error(error);
    process.exit(1);
});
