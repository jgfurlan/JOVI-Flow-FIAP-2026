#!/usr/bin/env node
/**
 * Lighthouse mobile budget (JOVI-116).
 * Fails when a score or metric is outside the budget. Scores and timings sit
 * slightly below the measured baseline (perf 100, a11y 94, best-practices 96,
 * LCP 1.7 s) so runner noise passes and a real regression fails. The transfer
 * ceiling is the Sprint 2 architecture limit (docs/guidelines/architecture.md:
 * "Total transferred budget < 150 KB"), not a tuned number.
 *
 * Usage: node scripts/lighthouse-budget.mjs <report.json>
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const BUDGET = {
    scores: { performance: 0.9, accessibility: 0.9, 'best-practices': 0.9 },
    // [audit id, maximum numericValue, unit label]
    metrics: [
        ['first-contentful-paint', 2000, 'ms'],
        ['largest-contentful-paint', 2500, 'ms'],
        ['total-blocking-time', 200, 'ms'],
        ['cumulative-layout-shift', 0.1, ''],
        ['total-byte-weight', 150 * 1024, 'bytes']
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
    for (const [id, max, unit] of BUDGET.metrics) {
        const value = report.audits?.[id]?.numericValue ?? Infinity;
        const ok = value <= max;
        lines.push(`${ok ? '✓' : '✗'} ${id}: ${Math.round(value * 1000) / 1000}${unit} (max ${max}${unit})`);
        if (!ok) failures.push(id);
    }
    return { lines, failures };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const reportPath = process.argv[2];
    if (!reportPath) {
        console.error('Usage: node scripts/lighthouse-budget.mjs <report.json>');
        process.exit(2);
    }
    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    if (report.configSettings?.formFactor !== 'mobile') {
        console.error(`Report is not a mobile run (formFactor=${report.configSettings?.formFactor}).`);
        process.exit(2);
    }
    const { lines, failures } = evaluate(report);
    console.log(lines.join('\n'));
    if (failures.length) {
        console.error(`\nLighthouse mobile budget exceeded: ${failures.join(', ')}`);
        process.exit(1);
    }
    console.log('\nLighthouse mobile budget met.');
}
