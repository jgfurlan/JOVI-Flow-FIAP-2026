// Intent: the CI budget gate (JOVI-116 task) must fail on each regression on
// its own. Baseline numbers are a real Lighthouse 12 mobile run of src/poc.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, medianRun } from './lighthouse-budget.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const baseline = () => ({
    categories: {
        performance: { score: 1 },
        accessibility: { score: 1 },
        'best-practices': { score: 1 },
        seo: { score: 1 }
    },
    audits: {
        'first-contentful-paint': { numericValue: 1052.7519 },
        'largest-contentful-paint': { numericValue: 1801.8346 },
        'total-blocking-time': { numericValue: 0 },
        'cumulative-layout-shift': { numericValue: 0 },
        'total-byte-weight': { numericValue: 128554 }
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

test('performance of 94 fails and 95 passes', () => {
    const r = baseline();
    r.categories.performance.score = 0.94;
    assert.deepEqual(evaluate(r).failures, ['performance']);
    r.categories.performance.score = 0.95;
    assert.deepEqual(evaluate(r).failures, []);
});

test('accessibility, best practices and SEO each fail alone at 99', () => {
    for (const id of ['accessibility', 'best-practices', 'seo']) {
        const r = baseline();
        r.categories[id].score = 0.99;
        assert.deepEqual(evaluate(r).failures, [id]);
    }
});

test('a report without an SEO category fails, not passes', () => {
    const r = baseline();
    delete r.categories.seo;
    assert.deepEqual(evaluate(r).failures, ['seo']);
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

// Intent (JOVI-117): a runner's cold first run must not decide the gate. The readings are
// this page's own on the CI runner: first runs of 81, 98, 92 and 91, a run after a first
// one (100), and the 55 of a version that repainted the whole scene on every frame.
const reading = (performance, blockingMs) => {
    const r = baseline();
    r.configSettings = { formFactor: 'mobile' };
    r.categories.performance.score = performance;
    r.audits['total-blocking-time'].numericValue = blockingMs;
    return r;
};

test('the budget is read from the middle run by performance', () => {
    const picked = medianRun([reading(0.81, 690.9), reading(0.98, 147), reading(0.92, 335)]);
    assert.equal(picked.audits['total-blocking-time'].numericValue, 335);
    assert.equal(medianRun([reading(0.91, 343.036)]).audits['total-blocking-time'].numericValue, 343.036);
});

test('one cold run over budget passes the CLI, two runs over budget fail it', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'lh-budget-'));
    try {
        const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'lighthouse-budget.mjs');
        const write = (name, report) => {
            const file = path.join(dir, name);
            writeFileSync(file, JSON.stringify(report));
            return file;
        };
        const cold = write('cold.json', reading(0.81, 690.9));
        const warm = write('warm.json', reading(1, 0));
        const regressed = write('regressed.json', reading(0.55, 1528));
        assert.equal(spawnSync(process.execPath, [script, cold, warm, warm]).status, 0);
        assert.equal(spawnSync(process.execPath, [script, cold, regressed, warm]).status, 1);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
