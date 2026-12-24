// Intent: the CI budget gate (JOVI-116 task) must fail on each regression on
// its own. Baseline numbers are a real Lighthouse 12 mobile run of src/poc.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from './lighthouse-budget.mjs';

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

test('transfer above the 150 KB architecture ceiling fails alone', () => {
    const r = baseline();
    r.audits['total-byte-weight'].numericValue = 160 * 1024;
    assert.deepEqual(evaluate(r).failures, ['total-byte-weight']);
});

test('a missing audit counts as a failure, not a pass', () => {
    const r = baseline();
    delete r.audits['total-blocking-time'];
    assert.deepEqual(evaluate(r).failures, ['total-blocking-time']);
});
