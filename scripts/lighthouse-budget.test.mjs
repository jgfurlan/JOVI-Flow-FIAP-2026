// Intent: the CI budget gate (JOVI-116 task) must fail on each regression on
// its own. Baseline numbers are a real Lighthouse 12 mobile run of src/poc.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from './lighthouse-budget.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const baseline = () => ({
    categories: {
        performance: { score: 1 },
        accessibility: { score: 0.94 },
        'best-practices': { score: 0.96 }
    },
    audits: {
        'first-contentful-paint': { numericValue: 1203.07 },
        'largest-contentful-paint': { numericValue: 1682.05 },
        'total-blocking-time': { numericValue: 0 },
        'cumulative-layout-shift': { numericValue: 0.00061 },
        'total-byte-weight': { numericValue: 124352 }
    }
});

test('real baseline report passes', () => {
    assert.deepEqual(evaluate(baseline()).failures, []);
});

test('a low performance score fails alone', () => {
    const r = baseline();
    r.categories.performance.score = 0.5;
    assert.deepEqual(evaluate(r).failures, ['performance']);
});

test('a slow LCP fails alone', () => {
    const r = baseline();
    r.audits['largest-contentful-paint'].numericValue = 9000;
    assert.deepEqual(evaluate(r).failures, ['largest-contentful-paint']);
});

test('transfer of exactly 150,000 bytes fails, 149,999 passes', () => {
    const r = baseline();
    r.audits['total-byte-weight'].numericValue = 149999;
    assert.deepEqual(evaluate(r).failures, []);
    r.audits['total-byte-weight'].numericValue = 150000;
    assert.deepEqual(evaluate(r).failures, ['total-byte-weight']);
});

test('the CLI exits 1 on a failing report, also when started through a symlink', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'lh-budget-'));
    try {
        const bad = baseline();
        bad.configSettings = { formFactor: 'mobile' };
        bad.audits['largest-contentful-paint'].numericValue = 9000;
        const report = path.join(dir, 'report.json');
        writeFileSync(report, JSON.stringify(bad));
        const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'lighthouse-budget.mjs');
        const link = path.join(dir, 'budget-link.mjs');
        symlinkSync(script, link);
        assert.equal(spawnSync(process.execPath, [script, report]).status, 1);
        assert.equal(spawnSync(process.execPath, [link, report]).status, 1);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('a missing audit counts as a failure, not a pass', () => {
    const r = baseline();
    delete r.audits['total-blocking-time'];
    assert.deepEqual(evaluate(r).failures, ['total-blocking-time']);
});
