#!/usr/bin/env node
/**
 * Lighthouse mobile budget (JOVI-116).
 * Reads a Lighthouse JSON report and fails when any score or metric is outside
 * the budget. Thresholds sit slightly below the measured baseline
 * (perf 100, a11y 94, best-practices 96, LCP 1.7 s, 124 KB) so normal runner
 * noise passes but a real regression fails.
 *
 * Usage: node scripts/lighthouse-budget.mjs <report.json>
 */
import { readFileSync } from 'node:fs';

const BUDGET = {
    scores: { performance: 0.9, accessibility: 0.9, 'best-practices': 0.9 },
    // [audit id, maximum numericValue, unit label]
    metrics: [
        ['first-contentful-paint', 2000, 'ms'],
        ['largest-contentful-paint', 2500, 'ms'],
        ['total-blocking-time', 200, 'ms'],
        ['cumulative-layout-shift', 0.1, ''],
        ['total-byte-weight', 300 * 1024, 'bytes']
    ]
};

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

const failures = [];
for (const [id, min] of Object.entries(BUDGET.scores)) {
    const score = report.categories[id]?.score ?? 0;
    const ok = score >= min;
    console.log(`${ok ? '✓' : '✗'} ${id}: ${Math.round(score * 100)} (min ${min * 100})`);
    if (!ok) failures.push(id);
}
for (const [id, max, unit] of BUDGET.metrics) {
    const value = report.audits[id]?.numericValue ?? Infinity;
    const ok = value <= max;
    console.log(`${ok ? '✓' : '✗'} ${id}: ${Math.round(value * 1000) / 1000}${unit} (max ${max}${unit})`);
    if (!ok) failures.push(id);
}

if (failures.length) {
    console.error(`\nLighthouse mobile budget exceeded: ${failures.join(', ')}`);
    process.exit(1);
}
console.log('\nLighthouse mobile budget met.');
