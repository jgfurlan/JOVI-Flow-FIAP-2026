#!/usr/bin/env node
/**
 * Lighthouse mobile budget (JOVI-116; score floors raised after the Aura redesign).
 * Fails when a score or metric is outside the budget. Accessibility, best practices
 * and SEO read 100 on every run of this page and their floors are 100: they do not
 * depend on CPU speed, so any drop is a real regression. Performance depends on CPU
 * speed: a floor of 95 leaves headroom for the CI runner, whose middle run of three
 * reads 100 here, and still catches a real regression. FCP, LCP, TBT and CLS keep
 * the limits set before the redesign, and they still catch a blocking script or a
 * heavy image. The transfer ceiling is the Sprint 2 architecture limit
 * (docs/guidelines/architecture.md: "Total transferred budget < 150 KB"); 150,000
 * bytes fails.
 *
 * Usage: node scripts/lighthouse-budget.mjs <report.json> [<report.json> ...]
 *        With several reports the budget is read from the middle one (see medianRun).
 */
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const BUDGET = {
    scores: { performance: 0.95, accessibility: 1, 'best-practices': 1, seo: 1 },
    // [audit id, limit on numericValue, unit label, exclusive]; inclusive unless flagged
    metrics: [
        ['first-contentful-paint', 2500, 'ms'],
        ['largest-contentful-paint', 3000, 'ms'],
        ['total-blocking-time', 600, 'ms'],
        ['cumulative-layout-shift', 0.1, ''],
        ['total-byte-weight', 150000, 'bytes', true]
    ]
};

/** Returns { lines, failures } for a parsed Lighthouse report. */
export function evaluate(report) {
    const lines = [];
    const failures = [];
    for (const [id, min] of Object.entries(BUDGET.scores)) {
        const score = report.categories?.[id]?.score ?? 0;
        const ok = score >= min;
        lines.push(`${ok ? '✓' : '✗'} ${id}: ${Math.round(score * 100)} (min ${min * 100})`);
        if (!ok) failures.push(id);
    }
    for (const [id, max, unit, exclusive] of BUDGET.metrics) {
        const value = report.audits?.[id]?.numericValue ?? Infinity;
        const ok = exclusive ? value < max : value <= max;
        lines.push(`${ok ? '✓' : '✗'} ${id}: ${Math.round(value * 1000) / 1000}${unit} (${exclusive ? 'below' : 'max'} ${max}${unit})`);
        if (!ok) failures.push(id);
    }
    return { lines, failures };
}

/**
 * The report the budget is read from: the middle one by performance score. A fresh
 * runner starts the browser cold and the first run then reads the machine, not the
 * page: first runs of one page read performance from 73 to 98, while every run that
 * followed a first one in the same job read 100. Only the order by score decides, so a
 * page that is slow on two runs of three still fails.
 */
export function medianRun(reports) {
    const score = report => report.categories?.performance?.score ?? 0;
    const byScore = [...reports].sort((a, b) => score(a) - score(b));
    return byScore[Math.floor((byScore.length - 1) / 2)];
}

/**
 * Lines that say where the main thread's time went. The report itself stays on the
 * runner, and a blocking-time reading cannot be reproduced on a faster machine, so the
 * log has to carry what explains it.
 */
export function breakdown(report) {
    const items = id => report.audits?.[id]?.details?.items ?? [];
    const ms = value => `${Math.round(value)} ms`;
    const metrics = items('metrics')[0] ?? {};
    const totals = items('diagnostics')[0] ?? {};
    return [
        `interactive at ${ms(metrics.interactive)}, speed index ${ms(metrics.speedIndex)}, first paint seen at ${ms(metrics.observedFirstContentfulPaint)}, trace of ${ms(metrics.observedTraceEnd)}`,
        `tasks: ${totals.numTasks} in ${ms(totals.totalTaskTime)} unthrottled, ${totals.numTasksOver50ms} above 50 ms`,
        `main thread (throttled): ${items('mainthread-work-breakdown').map(item => `${item.group} ${ms(item.duration)}`).join(', ')}`,
        `scripts (throttled): ${items('bootup-time').map(item => `${item.url.split('/').pop() || '/'} ${ms(item.total)} (run ${ms(item.scripting)})`).join(', ')}`,
        `long tasks (throttled): ${items('long-tasks').map(item => `${ms(item.duration)} at ${ms(item.startTime)}`).join(', ') || 'none'}`
    ];
}

// Canonical paths: a symlinked invocation must not silently skip the gate.
const isCli = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (isCli) {
    const reportPaths = process.argv.slice(2);
    if (!reportPaths.length) {
        console.error('Usage: node scripts/lighthouse-budget.mjs <report.json> [<report.json> ...]');
        process.exit(2);
    }
    const reports = reportPaths.map(reportPath => JSON.parse(readFileSync(reportPath, 'utf8')));
    for (const report of reports) {
        if (report.configSettings?.formFactor !== 'mobile') {
            console.error(`Report is not a mobile run (formFactor=${report.configSettings?.formFactor}).`);
            process.exit(2);
        }
    }
    const report = medianRun(reports);
    if (reports.length > 1) {
        reports.forEach((run, index) => {
            const performance = Math.round((run.categories?.performance?.score ?? 0) * 100);
            const blocking = Math.round(run.audits?.['total-blocking-time']?.numericValue ?? NaN);
            console.log(`run ${index + 1}: performance ${performance}, total blocking time ${blocking} ms${run === report ? ' (read for the budget)' : ''}`);
        });
        console.log('');
    }
    const { lines, failures } = evaluate(report);
    console.log(lines.join('\n'));
    console.log(`\n${breakdown(report).join('\n')}`);
    if (failures.length) {
        console.error(`\nLighthouse mobile budget exceeded: ${failures.join(', ')}`);
        process.exit(1);
    }
    console.log('\nLighthouse mobile budget met.');
}
