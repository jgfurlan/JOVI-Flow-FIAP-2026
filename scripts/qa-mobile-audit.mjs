#!/usr/bin/env node

/**
 * JOVI Flow — mobile audit (JOVI-114, extended by JOVI-117)
 *
 * Headless Chrome opens the shipped page from file:// and each assertion checks what a person
 * on a phone gets. Every assertion names the intent it protects:
 *   [JOVI-114]   the mobile-first gates of docs/specs/JOVI-114-mobile-first-qa-audit
 *                (viewport meta, no overflow, 48 px targets, reduced motion, capture budget,
 *                offline).
 *   [P1]..[P17]  the numbered invariants of docs/specs/JOVI-117-redesenho-aura/product.md.
 *
 * Usage:  npm test                       every section
 *         npm test -- --only undo,flow   chosen sections (names are the keys of SECTIONS)
 * Env:    JOVI_AUDIT_APP=<dir>           audit another copy of src/poc
 *         JOVI_AUDIT_JSON=<file>         also write every assertion's result as JSON
 */

import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const APP_DIR = path.resolve(process.env.JOVI_AUDIT_APP || path.join(__dirname, '../src/poc'));
const APP_URL = pathToFileURL(path.join(APP_DIR, 'index.html')).href;
const AXE_PATH = require.resolve('axe-core/axe.min.js');

const VIEWPORTS = [
    { name: 'Android compacto', width: 360, height: 640 },
    { name: 'iPhone 12/13/14', width: 390, height: 844 },
    { name: 'iPhone Pro Max', width: 428, height: 926 }
];
const PHONE = VIEWPORTS[1];
const MIN_TARGET = 48;

// The software renderer keeps a developer machine's pixels and timing close to the CI runner's.
const CHROME_ARGS = ['--no-sandbox', '--disable-setuid-sandbox', '--allow-file-access-from-files', '--disable-gpu'];
// Chrome's own fake camera: getUserMedia really resolves, with no device and no prompt.
const FAKE_CAMERA_ARGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice', 'experimental'];
const THEME = {
    dark: { canvas: 'rgb(7, 9, 15)', surface: 'rgb(18, 21, 30)', focus: 'rgb(255, 214, 0)' },
    light: { canvas: 'rgb(243, 245, 250)', surface: 'rgb(255, 255, 255)', focus: 'rgb(10, 61, 255)' }
};

const results = [];
const consoleErrors = [];
const externalRequests = [];
let currentSection = '';

function check(intent, condition, message, details = '') {
    const passed = Boolean(condition);
    results.push({ section: currentSection, intent, message, passed, details: String(details) });
    if (passed) {
        console.log(`  ✓ [${intent}] ${message}`);
    } else {
        console.error(`  ✗ FALHA [${intent}] ${message}${details ? ` (${details})` : ''}`);
    }
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/* ---- Stand-ins --------------------------------------------------------------
 * Sharing, downloading, copying and opening a tab leave the page, so the page gets
 * recorders in their place. Assertions read what the app handed to them. */
function installRecorders() {
    const audit = {
        shares: [], opened: [], downloads: [], clipboard: [],
        touches: 0, sheetsClosed: 0, shareAvailable: true, cameraAsked: null, focusQueue: null
    };
    window.__audit = audit;

    const share = async data => {
        audit.shares.push({ text: data.text, files: (data.files || []).map(file => ({ name: file.name, type: file.type, size: file.size })) });
    };
    Object.defineProperty(navigator, 'share', { configurable: true, get: () => (audit.shareAvailable ? share : undefined) });
    Object.defineProperty(navigator, 'canShare', { configurable: true, get: () => (audit.shareAvailable ? data => Array.isArray(data?.files) : undefined) });

    window.open = url => {
        audit.opened.push(String(url));
        return null;
    };
    HTMLAnchorElement.prototype.click = function () {
        if (this.download) audit.downloads.push(this.download);
    };
    if (navigator.clipboard) {
        navigator.clipboard.write = async items => {
            for (const item of items) {
                const blob = await item.getType(item.types[0]);
                const bitmap = await createImageBitmap(blob);
                audit.clipboard.push({ types: [...item.types], width: bitmap.width, height: bitmap.height });
            }
        };
    }

    const media = navigator.mediaDevices;
    if (media && media.getUserMedia) {
        const real = media.getUserMedia.bind(media);
        // Read at the request itself: a clock would tell a slow machine from a late request
        // only by a margin, and the brand has two ways out (its animation, a timer).
        media.getUserMedia = constraints => {
            if (audit.cameraAsked === null) {
                audit.cameraAsked = {
                    at: Math.round(performance.now()),
                    pageState: document.readyState,
                    brandDisplay: getComputedStyle(document.getElementById('splash')).display
                };
            }
            return real(constraints);
        };
    }

    // Simulated focus draws from Math.random; a queue makes the draw the test's input.
    const random = Math.random;
    Math.random = () => (audit.focusQueue && audit.focusQueue.length ? audit.focusQueue.shift() : random());

    document.addEventListener('click', event => {
        if (event.isTrusted) audit.touches++;
    }, true);
    document.addEventListener('close', () => {
        audit.sheetsClosed++;
    }, true);
}

/* ---- Page helpers ------------------------------------------------------------ */

async function openApp(browser, { viewport = PHONE, media = [] } = {}) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    page.on('console', message => {
        if (message.type() === 'error') consoleErrors.push(`${currentSection}: ${message.text()}`);
    });
    page.on('pageerror', error => consoleErrors.push(`${currentSection}: ${error.message}`));
    page.on('request', request => {
        const url = request.url();
        if (!url.startsWith('file://') && !url.startsWith('data:')) externalRequests.push(url);
    });
    page.setDefaultTimeout(10000);
    await page.evaluateOnNewDocument(installRecorders);
    if (media.length) await page.emulateMediaFeatures(media);
    await page.setViewport({ width: viewport.width, height: viewport.height });
    await page.goto(APP_URL, { waitUntil: 'load' });
    await page.waitForFunction(() => document.getElementById('splash').classList.contains('d-none'), { timeout: 5000 });
    return page;
}

const text = (page, selector) => page.$eval(selector, element => element.textContent.trim());
const audit = page => page.evaluate(() => JSON.parse(JSON.stringify(window.__audit)));
const settled = page => page.waitForFunction(() => !document.documentElement.classList.contains('view-transitioning'));

// Whether the page gets there within 3 s. An assertion reports the answer, where a plain
// wait would end the whole section on the first behaviour that is missing.
const reached = (page, condition, ...args) => page.waitForFunction(condition, { timeout: 3000 }, ...args).then(() => true, () => false);

// Whether the open sheet closes after `action`. The dialog's `close` event comes a task after
// the sheet leaves the screen, and the app finishes its part (focus, history) in that event,
// so this waits for the event and not only for the sheet to be gone.
async function sheetCloses(page, action) {
    const before = await page.evaluate(() => window.__audit.sheetsClosed);
    await action();
    return reached(page, count => window.__audit.sheetsClosed > count && !document.querySelector('dialog[open]'), before);
}
const focusDraws = (page, draws) => page.evaluate(queue => {
    window.__audit.focusQueue = queue;
}, draws);

async function showsScreen(page, name) {
    await page.waitForFunction(id => document.getElementById(id).classList.contains('active'), {}, `screen-${name}`);
    await settled(page);
}

// One shutter press, waited until the photo is listed. Returns the time the app reported.
async function capture(page) {
    const before = await page.$eval('#gallery-thumb-count', element => Number(element.textContent));
    await page.click('#btn-capture');
    await page.waitForFunction(count => Number(document.getElementById('gallery-thumb-count').textContent) === count + 1, {}, before);
    const status = await text(page, '#status');
    await wait(450);
    return { status, ms: Number((status.match(/^Foto salva em (\d+) ms$/) || [])[1]) };
}

async function openGallery(page) {
    await page.click('#btn-gallery-thumb');
    await showsScreen(page, 'gallery');
}

async function openPhoto(page, photoId) {
    await page.click(photoId ? `.gallery-item[data-id="${photoId}"]` : '.gallery-item[data-id]');
    await showsScreen(page, 'detail');
}

async function backToGallery(page) {
    await page.click('#btn-back-gallery');
    await showsScreen(page, 'gallery');
}

async function backToCamera(page) {
    await page.click('#btn-back-camera');
    await showsScreen(page, 'camera');
}

async function openSheet(page, opener, sheet) {
    await page.click(opener);
    await page.waitForSelector(`${sheet}[open]`);
    // The sheet slides up; what a person reads and what axe measures is the sheet at rest.
    await page.waitForFunction(selector => document.querySelector(selector).getAnimations({ subtree: true }).every(animation => animation.playState === 'finished'), {}, sheet);
}

async function closeSheet(page, sheet) {
    if (!(await sheetCloses(page, () => page.keyboard.press('Escape')))) throw new Error(`${sheet} did not close on Esc`);
}

async function setAura(page, kelvin) {
    await page.$eval('#aura-range', (range, value) => {
        range.value = String(value);
        range.dispatchEvent(new Event('input', { bubbles: true }));
    }, kelvin);
}

// What IndexedDB really holds, newest photo first.
function readDb(page) {
    return page.evaluate(() => new Promise((resolve, reject) => {
        const request = indexedDB.open('JOVIFlowDB');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const db = request.result;
            const stores = [...db.objectStoreNames].sort();
            const tx = db.transaction(stores, 'readonly');
            const all = Object.fromEntries(stores.map(name => [name, tx.objectStore(name).getAll()]));
            const index = tx.objectStore('metadados').index('midia_id');
            const indexInfo = { keyPath: index.keyPath, unique: index.unique };
            tx.oncomplete = () => {
                const meta = new Map(all.metadados.result.map(row => [row.midia_id, row]));
                const photos = all.midia.result.map(row => ({
                    id: row.id,
                    mime: row.data.slice(5, row.data.indexOf(';')),
                    bytes: atob(row.data.split(',')[1]).length,
                    data: row.data,
                    meta: meta.get(row.id) || null
                })).sort((a, b) => b.id - a.id);
                db.close();
                resolve({
                    version: db.version,
                    stores,
                    index: indexInfo,
                    photos,
                    metaIds: all.metadados.result.map(row => row.midia_id).sort(),
                    legacyIds: all['jovi-flow-media'].result.map(row => row.id).sort()
                });
            };
        };
    }));
}

const percent = score => `${Math.round(score * 100)}%`;

// The page-level check JOVI-114 had, plus every visible box of the view against the
// viewport's sides (a clipped box does not widen the document). Chip rows scroll on purpose.
function overflowReport(page) {
    return page.evaluate(() => {
        const viewport = window.innerWidth;
        const offenders = [];
        const host = document.querySelector('dialog[open]') || document.getElementById('app');
        host.querySelectorAll('*').forEach(element => {
            if (element.closest('.chips') || element.closest('.visually-hidden') || element.closest('svg')) return;
            const style = getComputedStyle(element);
            const box = element.getBoundingClientRect();
            if (box.width === 0 || box.height === 0 || style.visibility === 'hidden') return;
            if (box.left < -0.5 || box.right > viewport + 0.5) offenders.push(element.id || element.className);
        });
        return {
            documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
            viewport,
            offenders: [...new Set(offenders)].slice(0, 5)
        };
    });
}

function smallTargets(page) {
    return page.evaluate(min => {
        const host = document.querySelector('dialog[open]') || document.querySelector('.screen.active');
        const small = [];
        let total = 0;
        host.querySelectorAll('button, input, a[href], select, textarea, [role="button"]').forEach(element => {
            const style = getComputedStyle(element);
            const box = element.getBoundingClientRect();
            if (box.width === 0 || box.height === 0 || style.visibility === 'hidden') return;
            total++;
            if (box.width < min || box.height < min) small.push(`${element.id || element.className}: ${Math.round(box.width)}x${Math.round(box.height)}`);
        });
        return { small, total };
    }, MIN_TARGET);
}

// Controls of the current view that the visible notice overlaps (its own button excepted).
function controlsUnderStatus(page) {
    return page.evaluate(() => {
        const status = document.getElementById('status');
        const box = status.getBoundingClientRect();
        if (box.width === 0) return ['a status is not visible'];
        const host = document.querySelector('dialog[open]') || document.querySelector('.screen.active');
        return [...host.querySelectorAll('button, input')].filter(control => {
            if (status.contains(control)) return false;
            const other = control.getBoundingClientRect();
            if (other.width === 0 || getComputedStyle(control).visibility === 'hidden') return false;
            return other.left < box.right && other.right > box.left && other.top < box.bottom && other.bottom > box.top;
        }).map(control => control.id || control.className);
    });
}

async function axeViolations(page) {
    if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ path: AXE_PATH });
    const report = await page.evaluate(tags => window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] }), AXE_TAGS);
    return report.violations.map(violation => `${violation.id}: ${violation.nodes.map(node => node.target.join(' ')).join(', ')}`);
}

// Capture two photos (the first under Luz Quente, the second under Luz Fria) and tag the
// newest one "Favorita" through the interface. Ends on the camera.
async function seedPhotos(page) {
    await setAura(page, 3000);
    await capture(page);
    await setAura(page, 6500);
    const last = await capture(page);
    await openGallery(page);
    const newestId = (await readDb(page)).photos[0].id;
    await openPhoto(page, newestId);
    await openSheet(page, '#btn-add-tag', '#sheet-tag');
    await page.click('.btn-tag-preset[data-tag="Favorita"]');
    await page.waitForSelector('#detail-tags .tag-chip');
    await closeSheet(page, '#sheet-tag');
    await backToGallery(page);
    await backToCamera(page);
    return { newestId, lastMs: last.ms };
}

/* ---- Sections ------------------------------------------------------------------ */

const SECTIONS = {
    async viewport(browser) {
        const page = await openApp(browser, { viewport: VIEWPORTS[0] });
        const head = await page.evaluate(() => ({
            viewport: document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? null,
            description: document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '',
            unsized: [...document.images].filter(image => !image.getAttribute('width') || !image.getAttribute('height')).map(image => image.id)
        }));

        check('JOVI-114', head.viewport !== null, 'Tag meta viewport está presente no <head>');
        check('JOVI-114', (head.viewport || '').includes('width=device-width'), 'Meta viewport define width=device-width');
        check('JOVI-114', !(head.viewport || 'user-scalable=no').includes('user-scalable=no'), 'Meta viewport não bloqueia zoom (sem user-scalable=no)');
        check('JOVI-114', !(head.viewport || 'maximum-scale').includes('maximum-scale'), 'Meta viewport não limita a escala máxima (sem maximum-scale)');
        check('P17', head.description.length >= 50 && head.description.length <= 160, 'Meta description entre 50 e 160 caracteres', `${head.description.length} caracteres`);
        check('P17', head.unsized.length === 0, 'Toda imagem da página declara largura e altura', head.unsized.join(', '));
    },

    async layout(browser) {
        const page = await openApp(browser, { viewport: VIEWPORTS[0] });
        const seed = await seedPhotos(page);

        const VIEWS = [
            {
                id: 'abertura', legacy: true, targets: false,
                enter: () => page.$eval('#splash', splash => splash.classList.remove('d-none')),
                leave: () => page.$eval('#splash', splash => splash.classList.add('d-none'))
            },
            { id: 'câmera', legacy: true, targets: true, enter: async () => {}, leave: async () => {} },
            { id: 'galeria', legacy: true, targets: true, enter: () => openGallery(page), leave: async () => {} },
            { id: 'foto', legacy: true, targets: true, enter: () => openPhoto(page, seed.newestId), leave: async () => {} },
            {
                id: 'compartilhar', legacy: true, targets: true,
                enter: () => openSheet(page, '#btn-share-photo', '#sheet-share'),
                leave: () => closeSheet(page, '#sheet-share')
            },
            {
                id: 'tags', legacy: false, targets: true,
                enter: () => openSheet(page, '#btn-add-tag', '#sheet-tag'),
                leave: async () => {
                    await closeSheet(page, '#sheet-tag');
                    await backToGallery(page);
                    await backToCamera(page);
                }
            }
        ];

        for (const viewport of VIEWPORTS) {
            console.log(`\n  --- ${viewport.name} (${viewport.width}x${viewport.height}) ---`);
            await page.setViewport({ width: viewport.width, height: viewport.height });
            await wait(150);

            for (const view of VIEWS) {
                await view.enter();
                const overflow = await overflowReport(page);
                check(
                    view.legacy ? 'JOVI-114' : 'P10',
                    overflow.documentWidth <= overflow.viewport && overflow.offenders.length === 0,
                    `Tela [${view.id}] sem overflow horizontal em ${viewport.width}px`,
                    `documento ${overflow.documentWidth}px, viewport ${overflow.viewport}px, cortados: ${overflow.offenders.join(', ') || 'nenhum'}`
                );
                if (view.targets) {
                    const targets = await smallTargets(page);
                    check(
                        view.id === 'câmera' ? 'JOVI-114' : 'P14',
                        targets.total > 0 && targets.small.length === 0,
                        `Tela [${view.id}]: alvos de toque com 48x48 px ou mais em ${viewport.width}px`,
                        targets.small.join(', ') || `${targets.total} alvos`
                    );
                }
                await view.leave();
            }
        }
    },

    async motion(browser) {
        const page = await openApp(browser);

        // The opening is over by now, so a copy of it replays the animation, stopped at 80%.
        const openingOpacityAt = () => page.evaluate(() => {
            const copy = document.getElementById('splash').cloneNode(true);
            copy.removeAttribute('id');
            copy.classList.remove('d-none');
            document.getElementById('app').appendChild(copy);
            const animation = copy.getAnimations()[0];
            animation.pause();
            animation.currentTime = 320;
            const opacity = Number(getComputedStyle(copy).opacity);
            copy.remove();
            return opacity;
        });

        const animationOf = selector => page.$eval(selector, element => getComputedStyle(element).animationName);
        const fading = await openingOpacityAt();
        const sparkMoving = await animationOf('#mode-spark');
        await page.click('#btn-flash');
        const noticeMoving = await animationOf('#status');

        await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
        const stepped = await openingOpacityAt();
        check('JOVI-114', fading < 1 && stepped === 1, 'Abertura sai em um passo, sem esmaecer, sob prefers-reduced-motion', `opacidade a 320 ms: ${fading} normal, ${stepped} reduzido`);

        const sparkStill = await animationOf('#mode-spark');
        check('JOVI-114', sparkMoving === 'spark-pulse' && sparkStill === 'none', 'Animação de pulso da spark desativada sob prefers-reduced-motion', `${sparkMoving} -> ${sparkStill}`);

        await page.click('#btn-flash');
        const noticeStill = await animationOf('#status');
        check('P14', noticeMoving === 'toast-in' && noticeStill === 'none', 'Aviso aparece sem animação sob prefers-reduced-motion', `${noticeMoving} -> ${noticeStill}`);

        await page.close();
        const still = await openApp(browser, { media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
        const frame = () => still.$eval('#demo-feed', canvas => canvas.toDataURL().length + canvas.toDataURL().slice(-64));
        const first = await frame();
        await wait(1300);
        const second = await frame();
        const label = await text(still, '#mode-label');
        check('P14', first === second && label === 'Demo', 'Cena demo fica parada, sem contador de fps, sob prefers-reduced-motion', `rótulo "${label}"`);
    },

    async capture(browser) {
        const page = await openApp(browser);
        const shot = await capture(page);
        console.log(`  ℹ Aviso de captura: "${shot.status}"`);

        check('JOVI-114', shot.ms < 200, 'Latência de processamento e gravação em IndexedDB < 200ms', `${shot.ms} ms`);
        check('JOVI-114', shot.ms < 100, 'Latência atende ao alvo de alto desempenho Zero-Lag (< 100ms)', `${shot.ms} ms`);

        const db = await readDb(page);
        check('JOVI-114', db.photos.length === 1 && db.photos[0].mime === 'image/jpeg' && db.photos[0].bytes > 0, 'Foto foi gravada com sucesso no IndexedDB local (MER: midia / metadados)', `${db.photos.length} em midia`);

        check('P5', /^Foto salva em \d+ ms$/.test(shot.status), 'Aviso de captura lê "Foto salva em N ms"', shot.status);
        const placement = await page.evaluate(() => ({
            status: document.getElementById('status').getBoundingClientRect().bottom,
            deck: document.querySelector('.deck').getBoundingClientRect().top
        }));
        check('P5', placement.status <= placement.deck + 1, 'Aviso de captura fica acima do deck', `aviso termina em ${placement.status}px, deck começa em ${placement.deck}px`);
        const covered = await controlsUnderStatus(page);
        check('P11', covered.length === 0, 'Aviso na câmera não cobre nenhum controle', covered.join(', '));

        const meta = db.photos[0].meta || {};
        check('P16', db.version === 2 && db.stores.join() === 'jovi-flow-media,metadados,midia', 'JOVIFlowDB segue na versão 2 com as três stores', `v${db.version}: ${db.stores.join()}`);
        check('P16', db.index.keyPath === 'midia_id' && db.index.unique === true, 'Índice único midia_id em metadados mantido', JSON.stringify(db.index));
        check(
            'P16',
            Object.keys(meta).sort().join() === 'aura_light_sim,category,id,midia_id,orientation,sharpness_score,tags',
            'Registro de metadados mantém os mesmos campos',
            Object.keys(meta).sort().join()
        );
        check('P16', db.legacyIds.join() === String(db.photos[0].id) && db.metaIds.join() === String(db.photos[0].id), 'Captura grava a mesma foto em midia, metadados e na store legada', `legado ${db.legacyIds.join()}, metadados ${db.metaIds.join()}`);
    },

    async opening(browser) {
        const page = await openApp(browser);
        const { cameraAsked } = await audit(page);

        check(
            'P1',
            cameraAsked !== null && cameraAsked.pageState !== 'complete' && cameraAsked.brandDisplay !== 'none',
            'Câmera é pedida com a página, enquanto a marca ainda está na tela',
            cameraAsked ? `pedida em ${cameraAsked.at} ms, página ${cameraAsked.pageState}, marca com display ${cameraAsked.brandDisplay}` : 'câmera nunca pedida'
        );
        const leftover = await page.$eval('#splash', splash => getComputedStyle(splash).display);
        check('P1', leftover === 'none', 'Marca some da tela depois da abertura', `display: ${leftover}`);

        // The brand's own timeline is read, not a stopwatch: showing it again restarts its
        // animation, and finishing that puts it where 400 ms of a free machine would.
        const brand = await page.$eval('#splash', splash => {
            splash.classList.remove('d-none');
            const [animation] = splash.getAnimations();
            if (!animation) return null;
            const endsAt = animation.effect.getComputedTiming().endTime;
            animation.finish();
            return { endsAt, opacity: getComputedStyle(splash).opacity };
        });
        check(
            'P1',
            brand !== null && brand.endsAt <= 400 && brand.opacity === '0',
            'Marca da abertura dura no máximo 400 ms',
            brand ? `termina em ${brand.endsAt} ms com opacidade ${brand.opacity}` : 'marca sem animação'
        );
    },

    async camera(browser) {
        const page = await openApp(browser);

        const surfaces = await page.evaluate(() => ({
            demo: getComputedStyle(document.getElementById('demo-feed')).display,
            video: getComputedStyle(document.getElementById('camera-preview')).display
        }));
        check('P15', surfaces.demo !== 'none' && surfaces.video === 'none', 'Sem câmera e por file://, o modo demo começa sozinho', JSON.stringify(surfaces));

        await page.waitForFunction(() => /fps/.test(document.getElementById('mode-label').textContent), { timeout: 5000 });
        const label = await text(page, '#mode-label');
        const spark = await page.$eval('#mode-spark', dot => dot.getBoundingClientRect().width);
        check('P2', /^Demo · [1-9]\d* fps$/.test(label) && spark > 0, 'Botão de estado mostra "Demo · N fps" com o ponto ao lado', label);

        check('P3', (await text(page, '#camera-suggestion-text')) === 'Pouca luz · usar Luz Quente', 'Cena escura sugere Luz Quente com o motivo', await text(page, '#camera-suggestion-text'));
        const applyName = await page.$eval('#btn-apply-suggestion', button => (button.classList.contains('d-none') ? '' : button.textContent.replace(/\s+/g, ' ').trim()));
        check('P3', applyName === 'Aplicar Luz Quente', 'Botão Aplicar visível e nomeado com a luz sugerida', applyName);

        const before = await page.$eval('#btn-capture', button => getComputedStyle(button).borderTopColor);
        await page.click('#btn-apply-suggestion');
        const applied = await page.evaluate(() => ({
            range: document.getElementById('aura-range').value,
            readout: document.getElementById('aura-readout').textContent,
            suggestion: document.getElementById('camera-suggestion-text').textContent,
            applyHidden: document.getElementById('btn-apply-suggestion').classList.contains('d-none'),
            ring: getComputedStyle(document.getElementById('btn-capture')).borderTopColor
        }));
        check(
            'P3',
            applied.range === '3000' && applied.readout === '3000 K · Quente' && applied.suggestion === 'Luz Quente aplicada' && applied.applyHidden,
            'Aplicar ajusta a régua para 3000 K num toque e a sugestão passa a "aplicada"',
            JSON.stringify(applied)
        );
        // 3000 K: r 255, g 140 + 115/3 = 178, b 255/3 = 85.
        check('P4', before === 'rgb(255, 255, 255)' && applied.ring === 'rgb(255, 178, 85)', 'Anel do disparador assume a cor da Aura Light', `${before} -> ${applied.ring}`);

        const range = await page.$eval('#aura-range', input => ({ type: input.type, min: input.min, max: input.max, step: input.step, label: input.labels[0]?.textContent }));
        check('P4', JSON.stringify(range) === JSON.stringify({ type: 'range', min: '2000', max: '10000', step: '100', label: 'Aura Light' }), 'Régua da Aura Light vai de 2000 a 10000 K em passos de 100', JSON.stringify(range));

        await page.focus('#aura-range');
        await page.keyboard.press('ArrowRight');
        const stepped = await page.evaluate(() => `${document.getElementById('aura-readout').textContent} | ${document.getElementById('aura-range').getAttribute('aria-valuetext')}`);
        check('P4', stepped === '3100 K · Quente | 3100 kelvin, Quente', 'Seta para a direita sobe 100 K e atualiza o valor lido', stepped);

        const bands = [];
        for (const kelvin of [3400, 3500, 5500, 5600]) {
            await setAura(page, kelvin);
            bands.push(await page.evaluate(() => {
                const pressed = [...document.querySelectorAll('.aura-preset[aria-pressed="true"]')].map(button => button.textContent);
                return `${document.getElementById('aura-readout').textContent} [${pressed.join()}]`;
            }));
        }
        check(
            'P4',
            bands.join(' | ') === '3400 K · Quente [Quente] | 3500 K · Natural [Natural] | 5500 K · Natural [Natural] | 5600 K · Fria [Fria]',
            'Faixas: Quente abaixo de 3500 K, Natural até 5500 K, Fria acima, com o atalho da faixa pressionado',
            bands.join(' | ')
        );

        const presets = [];
        for (const place of [1, 2, 3]) {
            await setAura(page, 8000);
            await page.click(`.aura-preset:nth-child(${place})`);
            presets.push(`${await text(page, `.aura-preset:nth-child(${place})`)} ${await text(page, '#aura-readout')}`);
        }
        check('P4', presets.join(' | ') === 'Quente 3000 K · Quente | Natural 5000 K · Natural | Fria 6500 K · Fria', 'Atalhos Quente, Natural e Fria levam a 3000, 5000 e 6500 K', presets.join(' | '));

        const shutter = await (await page.$('#btn-capture')).boundingBox();
        const photosBefore = await text(page, '#gallery-thumb-count');
        await page.mouse.move(shutter.x + shutter.width / 2, shutter.y + shutter.height / 2);
        await page.mouse.down();
        await page.mouse.move(shutter.x + shutter.width / 2 + 120, shutter.y + shutter.height / 2, { steps: 6 });
        await page.mouse.up();
        await wait(300);
        check('P4', (await text(page, '#aura-readout')) === '6500 K · Fria' && (await text(page, '#gallery-thumb-count')) === photosBefore, 'Arrastar o disparador não muda a temperatura nem captura', await text(page, '#aura-readout'));

        // Another notice first, so the reason read below can only come from the state button.
        await page.click('#btn-flash');
        await page.click('#btn-mode');
        await reached(page, () => document.getElementById('status').textContent.startsWith('Modo demo:'));
        const refused = `${await text(page, '#mode-label')} | ${await text(page, '#status')}`;
        check('P2', /^Demo( · \d+ fps)? \| Modo demo: abra via servidor http para câmera real$/.test(refused), 'Sem câmera, o botão de estado volta ao demo e diz o motivo', refused);

        await page.click('.aura-preset:nth-child(2)');
        const scenes = [];
        const suggestions = [];
        for (let i = 0; i < 3; i++) {
            await page.click('#btn-switch-camera');
            scenes.push(await text(page, '#status'));
            suggestions.push(await text(page, '#camera-suggestion-text'));
        }
        check('P15', scenes.join(' | ') === 'Cena demo: Montanhas | Cena demo: Pôr do sol | Cena demo: Cidade à noite', 'Trocar câmera percorre as três cenas do demo', scenes.join(' | '));
        check(
            'P3',
            suggestions.join(' | ') === 'Luz forte · usar Luz Fria | Luz Natural aplicada | Pouca luz · usar Luz Quente',
            'Sugestão acompanha a luz medida em cada cena',
            suggestions.join(' | ')
        );

        // Mountains: the patch the sharpness is measured on holds no moving element.
        await page.click('#btn-switch-camera');
        await page.evaluate(() => {
            window.__audit.focusQueue = [0, 0.5, 1];
        });
        for (let i = 0; i < 3; i++) await capture(page);
        const scores = (await readDb(page)).photos.map(photo => photo.meta.sharpness_score).reverse();
        check('P15', scores[0] > scores[1] && scores[1] > scores[2], 'Foco simulado mais suave rende nitidez medida menor', scores.join(' > '));
    },

    async live(browser, launch) {
        const withCamera = await launch(FAKE_CAMERA_ARGS);
        try {
            const page = await openApp(withCamera);
            await reached(page, () => /fps/.test(document.getElementById('mode-label').textContent));
            const start = await page.evaluate(() => ({
                label: document.getElementById('mode-label').textContent,
                video: getComputedStyle(document.getElementById('camera-preview')).display,
                demo: getComputedStyle(document.getElementById('demo-feed')).display,
                width: document.getElementById('camera-preview').videoWidth,
                height: document.getElementById('camera-preview').videoHeight
            }));
            check('P2', /^Ao vivo · [1-9]\d* fps$/.test(start.label) && start.video !== 'none' && start.demo === 'none', 'Com câmera, o botão de estado mostra "Ao vivo · N fps"', JSON.stringify(start));

            await capture(page);
            const size = await page.evaluate(data => new Promise(resolve => {
                const image = new Image();
                image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
                image.src = data;
            }), (await readDb(page)).photos[0].data);
            check('P16', start.width > 0 && size.width === start.width && size.height === start.height, 'Captura da câmera real guarda o quadro no tamanho do vídeo', `${size.width}x${size.height} de ${start.width}x${start.height}`);

            await page.click('#btn-mode');
            await reached(page, () => document.getElementById('status').textContent === 'Modo demo: ativado manualmente');
            const demo = await page.evaluate(() => ({
                status: document.getElementById('status').textContent,
                video: getComputedStyle(document.getElementById('camera-preview')).display,
                demo: getComputedStyle(document.getElementById('demo-feed')).display
            }));
            check('P2', demo.status === 'Modo demo: ativado manualmente' && demo.video === 'none' && demo.demo !== 'none', 'Botão de estado troca a câmera pelo modo demo', JSON.stringify(demo));

            await page.click('#btn-mode');
            await reached(page, () => /^Ao vivo · [1-9]/.test(document.getElementById('mode-label').textContent));
            const back = await page.evaluate(() => ({
                label: document.getElementById('mode-label').textContent,
                video: getComputedStyle(document.getElementById('camera-preview')).display,
                demo: getComputedStyle(document.getElementById('demo-feed')).display
            }));
            check('P2', /^Ao vivo · [1-9]\d* fps$/.test(back.label) && back.video !== 'none' && back.demo === 'none', 'Botão de estado volta do demo para a câmera', JSON.stringify(back));
        } finally {
            await withCamera.close();
        }
    },

    async flow(browser) {
        const page = await openApp(browser);

        // An older photo, under another light, so "the newest photo" has something to differ from.
        await setAura(page, 3000);
        await capture(page);
        await setAura(page, 6500);
        await page.evaluate(() => {
            window.__audit.touches = 0;
        });

        await page.click('#btn-capture');
        await page.waitForFunction(() => document.getElementById('gallery-thumb-count').textContent === '2');
        await page.click('#btn-gallery-thumb');
        await showsScreen(page, 'gallery');
        await page.click('#gallery-dock [data-platform="whatsapp"]');
        await reached(page, () => window.__audit.shares.length === 1);

        const state = await audit(page);
        const [newest, older] = (await readDb(page)).photos;
        const shared = state.shares[0]?.files ?? [];
        check('P6', state.touches === 3 && state.shares.length === 1, 'Disparador, miniatura e WhatsApp: a foto é compartilhada no terceiro toque', `${state.touches} toques, ${state.shares.length} compartilhamento(s)`);
        check(
            'P6',
            shared.length === 1 && shared[0].type === 'image/jpeg' && shared[0].size === newest.bytes && newest.bytes !== older.bytes,
            'O terceiro toque entrega a foto mais recente, inteira, ao compartilhamento do aparelho',
            `${shared.length} arquivo(s) ${shared[0]?.type}, ${shared[0]?.size} bytes; a mais recente tem ${newest.bytes}, a anterior ${older.bytes}`
        );
        check('P11', (await text(page, '#status')) === 'Foto compartilhada' && (await controlsUnderStatus(page)).length === 0, 'Aviso na galeria confirma o envio sem cobrir controles', await text(page, '#status'));

        const sharesBefore = (await audit(page)).shares.length;
        await page.click('#gallery-dock [data-platform="instagram"]');
        await reached(page, count => window.__audit.shares.length === count + 1, sharesBefore);
        const instagram = (await audit(page)).shares[sharesBefore]?.files ?? [];
        check('P16', instagram.length === 1 && instagram[0].size === newest.bytes, 'Instagram entrega a foto ao compartilhamento do aparelho', `${instagram.length} arquivo(s)`);

        await page.click('#gallery-dock [data-platform="download"]');
        await reached(page, () => window.__audit.downloads.length === 1);
        const downloaded = (await audit(page)).downloads.join();
        check('P16', downloaded === `jovi-flow-${newest.id}.jpg`, 'Baixar salva a foto como arquivo .jpg', downloaded);

        await page.click('#gallery-dock [data-platform="copy"]');
        await reached(page, () => window.__audit.clipboard.length === 1);
        const copied = (await audit(page)).clipboard[0];
        const natural = await page.$eval(`.gallery-item[data-id="${newest.id}"] img`, image => ({ width: image.naturalWidth, height: image.naturalHeight }));
        check('P16', copied?.types.join() === 'image/png' && copied.width === natural.width && copied.height === natural.height, 'Copiar põe a foto como PNG na área de transferência', JSON.stringify(copied));

        await page.evaluate(() => {
            window.__audit.shareAvailable = false;
            window.__audit.downloads = [];
        });
        await page.click('#gallery-dock [data-platform="whatsapp"]');
        await reached(page, () => window.__audit.opened.length === 1);
        const opened = (await audit(page)).opened.join();
        check('P16', opened.startsWith('https://wa.me/?text='), 'Sem compartilhamento nativo, WhatsApp abre o link wa.me', opened);

        await page.click('#gallery-dock [data-platform="instagram"]');
        await reached(page, () => window.__audit.downloads.length === 1);
        const fallback = (await audit(page)).downloads.join();
        check('P16', fallback === `jovi-flow-instagram-${newest.id}.jpg`, 'Sem compartilhamento nativo, Instagram baixa a foto', fallback);
    },

    async gallery(browser) {
        const page = await openApp(browser);
        // The second of three captures gets the sharpest focus: neither the newest nor the oldest.
        await focusDraws(page, [0.5, 0, 1]);
        await capture(page);
        const seed = await seedPhotos(page);
        const db = await readDb(page);
        const ids = db.photos.map(photo => photo.id);
        const best = db.photos[1];
        const scores = db.photos.map(photo => photo.meta.sharpness_score);
        check('P15', scores[1] > scores[2] && scores[2] > scores[0], 'As três fotos do teste têm nitidez diferente, a do meio a maior', scores.join(' '));
        const average = db.photos.reduce((sum, photo) => sum + photo.meta.sharpness_score, 0) / db.photos.length;

        const thumb = await page.$eval('#btn-gallery-thumb', button => `${button.getAttribute('aria-label')} | ${button.textContent.trim()}`);
        check('P7', thumb === 'Abrir a galeria, 3 fotos | 3', 'Miniatura da câmera conta as fotos', thumb);

        await openGallery(page);
        check('P7', (await text(page, '#gallery-count')) === '3 fotos neste aparelho', 'Galeria mostra "N fotos neste aparelho"', await text(page, '#gallery-count'));

        const bestCard = (await text(page, '#gallery-best')).replace(/\s+/g, ' ');
        check('P7', bestCard === `Melhor foto nitidez ${percent(best.meta.sharpness_score)} Ver`, 'Cartão Melhor foto traz a maior nitidez medida', bestCard);

        const tiles = await page.$$eval('#gallery-grid > .gallery-item', items => items.map(item => ({
            id: item.dataset.id || null,
            featured: item.classList.contains('featured'),
            badge: item.querySelector('.sharpness-badge')?.textContent ?? null,
            text: item.textContent
        })));
        const photoTiles = tiles.filter(tile => tile.id);
        check(
            'P7',
            tiles[0].featured && tiles[0].id === String(best.id) && tiles[0].badge === `Mais nítida · ${percent(best.meta.sharpness_score)}` && photoTiles.filter(tile => tile.featured).length === 1,
            'Grade bento abre com a foto mais nítida em destaque',
            JSON.stringify(tiles[0])
        );
        const expectedBadges = db.photos.filter(photo => photo.id !== best.id).map(photo => `${photo.id}=Nitidez ${percent(photo.meta.sharpness_score)}`);
        const shownBadges = photoTiles.filter(tile => !tile.featured).map(tile => `${tile.id}=${tile.badge}`);
        check('P7', shownBadges.join() === expectedBadges.join(), 'Cada foto traz o selo com a nitidez gravada, da mais nova para a mais antiga', shownBadges.join());

        const stat = tiles.find(tile => !tile.id)?.text;
        check('P7', stat === `Nitidez média${percent(average)}Última captura${seed.lastMs} ms`, 'Ladrilho mostra nitidez média e tempo da última captura, medidos', stat);
        check('P7', !(await page.evaluate(() => document.body.textContent)).includes('Bateria'), 'Nenhuma estimativa de bateria na tela');

        const dock = await page.evaluate(() => ({
            target: document.getElementById('dock-target').textContent,
            labels: [...document.querySelectorAll('#gallery-dock .btn-share-option')].map(button => button.textContent.trim()).join()
        }));
        check('P7', dock.target === 'Foto mais recente' && dock.labels === 'WhatsApp,Instagram,Copiar,Baixar', 'Dock de compartilhar traz os quatro destinos com rótulo', JSON.stringify(dock));

        const chips = () => page.$$eval('#gallery-filters button', buttons => buttons.map(button => `${button.textContent}${button.getAttribute('aria-pressed') === 'true' ? '*' : ''}`).join());
        const shownIds = () => page.$$eval('.gallery-item[data-id]', items => items.map(item => item.dataset.id).join());
        const chipsBefore = await chips();
        await page.click('#gallery-filters button[data-filter="Favorita"]');
        const filtered = `${await chips()} -> ${await shownIds()}`;
        await page.click('#gallery-filters button[data-filter=""]');
        check(
            'P7',
            chipsBefore === 'Todas*,Favorita' && filtered === `Todas,Favorita* -> ${seed.newestId}` && (await shownIds()).split(',').length === 3,
            'Filtro por tag mostra só as fotos com a tag e Todas desfaz',
            `${chipsBefore} | ${filtered}`
        );

        await page.click('#gallery-best');
        await showsScreen(page, 'detail');
        check('P7', (await text(page, '#detail-sharpness')) === percent(best.meta.sharpness_score), 'Cartão Melhor foto abre a foto mais nítida', await text(page, '#detail-sharpness'));
        await backToGallery(page);

        await page.click('#btn-select');
        const idle = await page.evaluate(() => ({
            button: document.getElementById('btn-select').textContent,
            target: document.getElementById('dock-target').textContent,
            disabled: [...document.querySelectorAll('#gallery-dock .btn-share-option')].every(button => button.disabled)
        }));
        check('P8', idle.button === 'Concluir' && idle.target === 'Toque nas fotos' && idle.disabled, 'Seleção vazia pede o toque nas fotos e trava os destinos', JSON.stringify(idle));

        const picked = [ids[0], ids[2]];
        for (const id of picked) await page.click(`.gallery-item[data-id="${id}"]`);
        const pressed = await page.$$eval('.gallery-item[aria-pressed="true"]', items => items.map(item => item.dataset.id).sort().join());
        check('P8', (await text(page, '#dock-target')) === '2 selecionadas' && pressed === picked.map(String).sort().join(), 'Fotos tocadas ficam marcadas e o dock conta a seleção', `${await text(page, '#dock-target')}: ${pressed}`);

        const pickedBytes = db.photos.filter(photo => picked.includes(photo.id)).map(photo => photo.bytes).sort().join();
        await page.click('#gallery-dock [data-platform="whatsapp"]');
        await reached(page, () => window.__audit.shares.length === 1);
        const sent = ((await audit(page)).shares[0]?.files ?? []).map(file => file.size).sort().join();
        check('P8', sent === pickedBytes, 'Compartilhar envia todas as fotos selecionadas', `${sent} de ${pickedBytes}`);

        await page.click('#gallery-dock [data-platform="download"]');
        await reached(page, () => window.__audit.downloads.length === 2);
        const saved = (await audit(page)).downloads.sort().join();
        check('P8', saved === picked.map(id => `jovi-flow-${id}.jpg`).sort().join(), 'Baixar salva todas as fotos selecionadas', saved);

        await page.click('#gallery-dock [data-platform="copy"]');
        await reached(page, () => window.__audit.clipboard.length === 1);
        const sheet = (await audit(page)).clipboard[0];
        check('P8', sheet?.types.join() === 'image/png' && sheet.width === 2 * sheet.height, 'Copiar junta as duas selecionadas lado a lado em uma imagem', JSON.stringify(sheet));

        await page.click('#btn-select');
        const done = await page.evaluate(() => ({
            button: document.getElementById('btn-select').textContent,
            target: document.getElementById('dock-target').textContent,
            selected: document.querySelectorAll('.gallery-item.selected').length
        }));
        check('P8', done.button === 'Selecionar' && done.target === 'Foto mais recente' && done.selected === 0, 'Concluir encerra a seleção', JSON.stringify(done));
    },

    async photo(browser) {
        const page = await openApp(browser);
        // Soft focus on both, so neither sharpness reads 100% and the meter has a width to show.
        await focusDraws(page, [0.4, 0.9]);
        await setAura(page, 3000);
        await capture(page);
        await setAura(page, 6500);
        await capture(page);
        const db = await readDb(page);
        const [newest, oldest] = db.photos;

        await openGallery(page);
        await openPhoto(page, newest.id);
        const head = await page.evaluate(() => ({
            date: document.getElementById('detail-date').textContent,
            position: document.getElementById('detail-position').textContent,
            remove: document.getElementById('btn-delete').getAttribute('aria-label'),
            share: document.getElementById('btn-share-photo').textContent.trim()
        }));
        check(
            'P9',
            /^\d{2} de \S+,? \d{2}:\d{2}$/.test(head.date) && head.position === 'Foto 1 de 2' && head.remove === 'Excluir foto' && head.share === 'Compartilhar',
            'Foto mostra data, posição, excluir e Compartilhar',
            JSON.stringify(head)
        );

        const meter = await page.evaluate(() => ({
            text: document.getElementById('detail-sharpness').textContent,
            fill: document.getElementById('detail-sharpness-bar').getBoundingClientRect().width / document.querySelector('.meter').getBoundingClientRect().width
        }));
        check(
            'P9',
            newest.meta.sharpness_score < 0.95 && meter.text === percent(newest.meta.sharpness_score) && Math.abs(meter.fill - newest.meta.sharpness_score) < 0.02,
            'Medidor de nitidez mostra o valor gravado da foto',
            `${JSON.stringify(meter)} para ${newest.meta.sharpness_score}`
        );

        const auraNewest = await text(page, '#detail-aura');
        await backToGallery(page);
        await openPhoto(page, oldest.id);
        const auraOldest = await text(page, '#detail-aura');
        check('P9', auraNewest === '6500 K · Fria' && auraOldest === '3000 K · Quente', 'Foto mostra a Aura Light usada na captura', `${auraNewest} | ${auraOldest}`);
        await backToGallery(page);
        await openPhoto(page, newest.id);

        await openSheet(page, '#btn-add-tag', '#sheet-tag');
        const opened = await page.evaluate(() => {
            const sheet = document.getElementById('sheet-tag');
            return { modal: sheet.matches(':modal'), focusInside: sheet.contains(document.activeElement), title: sheet.getAttribute('aria-labelledby') };
        });
        check('P10', opened.modal && opened.focusInside && opened.title === 'sheet-tag-title', 'Adicionar tag abre em folha modal, nomeada, com o foco dentro', JSON.stringify(opened));

        const escaped = [];
        for (let i = 0; i < 12; i++) {
            await page.keyboard.press('Tab');
            const outside = await page.evaluate(() => {
                const active = document.activeElement;
                return active && active !== document.body && !document.getElementById('sheet-tag').contains(active) ? active.id || active.tagName : null;
            });
            if (outside) escaped.push(outside);
        }
        check('P10', escaped.length === 0, 'Tab não leva o foco para fora da folha', escaped.join(', '));

        await page.click('.btn-tag-preset[data-tag="Favorita"]');
        await reached(page, () => document.querySelector('#detail-tags .tag-chip'));
        const tagged = await page.evaluate(() => ({
            chip: document.querySelector('#detail-tags .tag-chip')?.textContent,
            remove: document.querySelector('#detail-tags .btn-remove-tag')?.getAttribute('aria-label'),
            pressed: document.querySelector('.btn-tag-preset[data-tag="Favorita"]').getAttribute('aria-pressed'),
            status: document.getElementById('status').textContent,
            statusInSheet: document.getElementById('sheet-tag').contains(document.getElementById('status'))
        }));
        const tagsAfterAdd = (await readDb(page)).photos[0].meta.tags.join();
        check(
            'P9',
            tagged.chip === 'Favorita' && tagged.remove === 'Remover a tag Favorita' && tagged.pressed === 'true' && tagsAfterAdd === 'Favorita',
            'Tag sugerida entra na foto e no banco, com botão de remover',
            `${JSON.stringify(tagged)} banco: ${tagsAfterAdd}`
        );
        check('P11', tagged.status === 'Tag "Favorita" adicionada' && tagged.statusInSheet && (await controlsUnderStatus(page)).length === 0, 'Aviso aparece dentro da folha aberta, sem cobrir controles', tagged.status);

        await page.type('#input-custom-tag', 'Viagem');
        await page.keyboard.press('Enter');
        await reached(page, () => document.querySelectorAll('#detail-tags .tag-chip').length === 2);
        check('P9', (await readDb(page)).photos[0].meta.tags.join() === 'Favorita,Viagem', 'Tag digitada entra na foto e no banco', (await readDb(page)).photos[0].meta.tags.join());

        const escClosed = await sheetCloses(page, () => page.keyboard.press('Escape'));
        const focusAfterTagEsc = await page.evaluate(() => document.activeElement.id);
        check('P10', escClosed && focusAfterTagEsc === 'btn-add-tag', 'Esc fecha a folha e devolve o foco ao botão de origem', `fechou: ${escClosed}, foco em ${focusAfterTagEsc}`);

        await openSheet(page, '#btn-add-tag', '#sheet-tag');
        const backClosed = await sheetCloses(page, () => page.goBack());
        const afterBack = await page.evaluate(() => ({
            screen: document.querySelector('.screen.active').id,
            focus: document.activeElement.id,
            url: location.href
        }));
        check(
            'P10',
            backClosed && afterBack.screen === 'screen-detail' && afterBack.focus === 'btn-add-tag' && afterBack.url === APP_URL,
            'Voltar do navegador fecha a folha sem sair da foto',
            `fechou: ${backClosed}, ${JSON.stringify(afterBack)}`
        );
        if (!backClosed) await closeSheet(page, '#sheet-tag');

        await page.click('#detail-tags .btn-remove-tag[data-tag="Favorita"]');
        await reached(page, () => document.querySelectorAll('#detail-tags .tag-chip').length === 1);
        const removed = await page.evaluate(() => ({ chips: document.getElementById('detail-tags').textContent, focus: document.activeElement.id }));
        check('P9', removed.chips === 'Viagem' && (await readDb(page)).photos[0].meta.tags.join() === 'Viagem', 'Remover tira a tag da foto e do banco', JSON.stringify(removed));
        check('P11', (await controlsUnderStatus(page)).length === 0 && removed.focus === 'btn-add-tag', 'Aviso na foto não cobre controles e o foco segue para "+ Tag"', `${await text(page, '#status')}, foco em ${removed.focus}`);

        await openSheet(page, '#btn-share-photo', '#sheet-share');
        const shareSheet = await page.evaluate(() => {
            const sheet = document.getElementById('sheet-share');
            return {
                modal: sheet.matches(':modal'),
                focusInside: sheet.contains(document.activeElement),
                count: document.getElementById('share-count').textContent,
                labels: [...sheet.querySelectorAll('.btn-share-option')].map(button => button.textContent.trim()).join()
            };
        });
        check(
            'P10',
            shareSheet.modal && shareSheet.focusInside && shareSheet.count === '1 foto' && shareSheet.labels === 'WhatsApp,Instagram,Copiar,Baixar',
            'Compartilhar abre em folha modal com os quatro destinos',
            JSON.stringify(shareSheet)
        );
        await closeSheet(page, '#sheet-share');
        const focusAfterEsc = await page.evaluate(() => document.activeElement.id);
        await openSheet(page, '#btn-share-photo', '#sheet-share');
        const shareBackClosed = await sheetCloses(page, () => page.goBack());
        const focusAfterBack = await page.evaluate(() => `${document.activeElement.id} em ${document.querySelector('.screen.active').id}`);
        check(
            'P10',
            shareBackClosed && focusAfterEsc === 'btn-share-photo' && focusAfterBack === 'btn-share-photo em screen-detail',
            'Esc e Voltar fecham a folha de compartilhar e devolvem o foco',
            `fechou: ${shareBackClosed}, ${focusAfterEsc} | ${focusAfterBack}`
        );
        if (!shareBackClosed) await closeSheet(page, '#sheet-share');

        // The older photo is open now, so "the open photo" is not also the newest one.
        await backToGallery(page);
        await openPhoto(page, oldest.id);
        await openSheet(page, '#btn-share-photo', '#sheet-share');
        const sheetClosed = await sheetCloses(page, () => page.click('#sheet-share [data-platform="whatsapp"]'));
        const sharedSize = ((await audit(page)).shares[0]?.files ?? []).map(file => file.size).join();
        check(
            'P10',
            sheetClosed && sharedSize === String(oldest.bytes) && oldest.bytes !== newest.bytes && (await text(page, '#status')) === 'Foto compartilhada',
            'Destino na folha compartilha a foto aberta e fecha a folha',
            `fechou: ${sheetClosed}, ${sharedSize} bytes; a foto aberta tem ${oldest.bytes}, a outra ${newest.bytes}`
        );
    },

    async undo(browser) {
        const page = await openApp(browser);
        await capture(page);
        await capture(page);
        const [newest, oldest] = (await readDb(page)).photos;

        await openGallery(page);
        await openPhoto(page, newest.id);
        await page.click('#btn-delete');
        await showsScreen(page, 'gallery');
        const deleted = await page.evaluate(() => ({
            notice: document.getElementById('status').firstChild.textContent,
            action: document.querySelector('#status button')?.textContent ?? null,
            count: document.getElementById('gallery-count').textContent,
            tiles: [...document.querySelectorAll('.gallery-item[data-id]')].map(item => item.dataset.id).join(),
            regions: document.querySelectorAll('[role="status"]').length,
            regionTag: document.querySelector('[role="status"]').tagName
        }));
        const dbAtOnce = (await readDb(page)).photos.length;
        check('P11', deleted.notice === 'Foto excluída' && deleted.action === 'Desfazer', 'Excluir mostra o aviso com Desfazer', JSON.stringify(deleted));
        check('P11', deleted.count === '1 foto neste aparelho' && deleted.tiles === String(oldest.id) && dbAtOnce === 2, 'Foto excluída sai da galeria na hora e segue no banco', `${deleted.count}, banco com ${dbAtOnce}`);
        check('P11', deleted.regions === 1 && deleted.regionTag === 'DIV', 'Uma só região de status, que não é um botão', `${deleted.regions} em <${deleted.regionTag}>`);
        check('P11', (await controlsUnderStatus(page)).length === 0, 'Aviso com Desfazer não cobre nenhum controle', (await controlsUnderStatus(page)).join(', '));

        await page.click('#status button');
        const restored = await page.evaluate(() => ({
            status: document.getElementById('status').textContent,
            count: document.getElementById('gallery-count').textContent,
            focus: document.activeElement.dataset.id ?? null
        }));
        check(
            'P11',
            restored.status === 'Foto restaurada' && restored.count === '2 fotos neste aparelho' && restored.focus === String(newest.id) && (await readDb(page)).photos.length === 2,
            'Desfazer devolve a foto à galeria, com o foco nela',
            JSON.stringify(restored)
        );

        await openPhoto(page, newest.id);
        await page.click('#btn-delete');
        const clickedAt = Date.now();
        await wait(4000);
        const dbBeforeDeadline = (await readDb(page)).photos.length;
        let goneAfter = null;
        while (goneAfter === null && Date.now() - clickedAt < 9000) {
            if ((await readDb(page)).photos.length === 1) goneAfter = Date.now() - clickedAt;
            else await wait(100);
        }
        const left = await readDb(page);
        check('P11', dbBeforeDeadline === 2 && goneAfter !== null && goneAfter >= 5000, 'Sem Desfazer, a foto só sai do banco depois de 5 s', `ainda no banco aos 4 s: ${dbBeforeDeadline === 2}; saiu aos ${goneAfter} ms`);
        check(
            'P11',
            left.photos.map(photo => photo.id).join() === String(oldest.id) && left.metaIds.join() === String(oldest.id) && left.legacyIds.join() === String(oldest.id),
            'Exclusão leva junto metadados e cópia legada (cascata)',
            `midia ${left.photos.map(photo => photo.id).join()}, metadados ${left.metaIds.join()}, legado ${left.legacyIds.join()}`
        );
    },

    async themes(browser) {
        const page = await openApp(browser, { media: [{ name: 'prefers-color-scheme', value: 'dark' }] });
        await capture(page);
        const cdp = await page.createCDPSession();

        const glass = () => page.$eval('.deck', deck => {
            const style = getComputedStyle(deck);
            return { blur: style.backdropFilter, background: style.backgroundColor };
        });
        const clear = await glass();
        await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
        const opaque = await glass();
        await cdp.send('Emulation.setEmulatedMedia', { features: [] });
        check('P14', clear.blur.includes('blur(14px)') && clear.background === 'rgba(10, 13, 22, 0.68)', 'Vidro padrão: fundo rgba(10,13,22,0.68) com desfoque de 14 px', JSON.stringify(clear));
        check('P14', opaque.blur === 'none' && opaque.background === 'rgb(10, 13, 22)', 'Vidro fica opaco sob prefers-reduced-transparency', JSON.stringify(opaque));

        const camera = () => page.evaluate(() => ({
            screen: getComputedStyle(document.getElementById('screen-camera')).backgroundColor,
            deckText: getComputedStyle(document.querySelector('.deck')).color,
            notice: getComputedStyle(document.getElementById('status')).backgroundColor
        }));
        const cameraDark = await camera();

        await openGallery(page);
        const seen = {};
        for (const theme of ['dark', 'light']) {
            await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
            await openPhoto(page);
            await openSheet(page, '#btn-add-tag', '#sheet-tag');
            seen[theme] = await page.evaluate(() => ({
                photo: getComputedStyle(document.getElementById('screen-detail')).backgroundColor,
                sheet: getComputedStyle(document.getElementById('sheet-tag')).backgroundColor
            }));
            await closeSheet(page, '#sheet-tag');
            await backToGallery(page);
            seen[theme].gallery = await page.$eval('#screen-gallery', screen => getComputedStyle(screen).backgroundColor);
            await page.keyboard.press('Tab');
            seen[theme].ring = await page.evaluate(() => {
                const style = getComputedStyle(document.activeElement);
                return `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`;
            });
        }
        for (const theme of ['dark', 'light']) {
            const expected = THEME[theme];
            check(
                'P13',
                seen[theme].gallery === expected.canvas && seen[theme].photo === expected.canvas && seen[theme].sheet === expected.surface,
                `Galeria, foto e folha seguem o tema ${theme === 'dark' ? 'escuro' : 'claro'} do aparelho`,
                JSON.stringify(seen[theme])
            );
            check('P14', seen[theme].ring === `solid 2px ${expected.focus}`, `Anel de foco visível no tema ${theme === 'dark' ? 'escuro' : 'claro'}`, seen[theme].ring);
        }

        await backToCamera(page);
        await page.click('#btn-flash');
        const cameraLight = await camera();
        const darkCamera = { screen: 'rgb(0, 0, 0)', deckText: 'rgb(255, 255, 255)', notice: 'rgb(18, 21, 30)' };
        check(
            'P13',
            JSON.stringify(cameraDark) === JSON.stringify(darkCamera) && JSON.stringify(cameraLight) === JSON.stringify(darkCamera),
            'Câmera e aviso ficam escuros nos dois temas',
            `escuro ${JSON.stringify(cameraDark)}, claro ${JSON.stringify(cameraLight)}`
        );
    },

    async a11y(browser) {
        for (const theme of ['dark', 'light']) {
            const name = theme === 'dark' ? 'escuro' : 'claro';
            const page = await openApp(browser, { media: [{ name: 'prefers-color-scheme', value: theme }] });
            const seed = await seedPhotos(page);
            const emoji = [];
            const noteEmoji = async view => {
                const found = await page.evaluate(() => {
                    const labels = [...document.querySelectorAll('[aria-label], [title], [placeholder], [alt]')]
                        .map(element => `${element.getAttribute('aria-label') || ''}${element.title || ''}${element.getAttribute('placeholder') || ''}${element.getAttribute('alt') || ''}`);
                    return (`${document.body.textContent}${labels.join('')}`.match(/\p{Extended_Pictographic}/gu) || []).join('');
                });
                if (found) emoji.push(`${view}: ${found}`);
            };
            const scan = async view => {
                const violations = await axeViolations(page);
                check('P14', violations.length === 0, `axe-core sem violação: ${view}, tema ${name}`, violations.join(' | '));
                await noteEmoji(view);
            };

            await scan('câmera');
            await openGallery(page);
            await scan('galeria');
            await openPhoto(page, seed.newestId);
            await scan('foto');
            await openSheet(page, '#btn-add-tag', '#sheet-tag');
            await scan('folha de tags');
            await closeSheet(page, '#sheet-tag');
            await openSheet(page, '#btn-share-photo', '#sheet-share');
            await scan('folha de compartilhar');
            await closeSheet(page, '#sheet-share');

            if (theme === 'light') continue;

            check('P12', emoji.length === 0, 'Nenhum emoji no texto ou nos nomes acessíveis das cinco telas', emoji.join(' | '));
            const icons = await page.evaluate(() => {
                const uses = [...document.querySelectorAll('svg use')];
                return { total: uses.length, broken: uses.filter(use => !document.querySelector(`symbol${use.getAttribute('href')}`)).length };
            });
            check('P12', icons.total >= 20 && icons.broken === 0, 'Ícones são SVG embutidos e todos apontam para um símbolo da página', JSON.stringify(icons));

            const regions = await page.evaluate(() => {
                const named = element => (document.getElementById(element.getAttribute('aria-labelledby'))?.textContent.trim() ? 1 : 0);
                const screens = [...document.querySelectorAll('section.screen')];
                const sheets = [...document.querySelectorAll('dialog')];
                return {
                    main: document.querySelectorAll('main').length,
                    screens: `${screens.reduce((sum, screen) => sum + named(screen), 0)}/${screens.length}`,
                    titles: screens.map(screen => screen.querySelectorAll('h1').length).join(),
                    sheets: `${sheets.reduce((sum, sheet) => sum + named(sheet), 0)}/${sheets.length}`,
                    statusOnButton: document.querySelectorAll('button[role="status"]').length
                };
            });
            check(
                'P14',
                JSON.stringify(regions) === JSON.stringify({ main: 1, screens: '3/3', titles: '1,1,1', sheets: '2/2', statusOnButton: 0 }),
                'Um <main>, três telas nomeadas com um título de nível 1 cada, duas folhas nomeadas; nenhum botão com role=status',
                JSON.stringify(regions)
            );
        }
    },

    async integrity() {
        check('JOVI-114', consoleErrors.length === 0, 'Zero erros de console detectados durante os testes', consoleErrors.join(' | '));
        check('JOVI-114', externalRequests.length === 0, 'Zero requisições de rede externas (100% autônomo e offline)', externalRequests.join(' | '));
    }
};

/* ---- Runner -------------------------------------------------------------------- */

async function runAudit() {
    const only = process.argv.includes('--only') ? String(process.argv[process.argv.indexOf('--only') + 1]).split(',') : null;
    const unknown = (only || []).filter(name => !SECTIONS[name]);
    if (unknown.length) {
        console.error(`Seção desconhecida: ${unknown.join(', ')}. Seções: ${Object.keys(SECTIONS).join(', ')}`);
        process.exit(2);
    }

    console.log('===========================================================');
    console.log('JOVI Flow — Auditoria e QA Mobile-First (JOVI-114, JOVI-117)');
    console.log('===========================================================');

    const launch = (extraArgs = []) => puppeteer.launch({ headless: 'new', args: [...CHROME_ARGS, ...extraArgs] });
    const browser = await launch();

    try {
        for (const [name, section] of Object.entries(SECTIONS)) {
            if (only && !only.includes(name) && name !== 'integrity') continue;
            currentSection = name;
            console.log(`\n[${name}]`);
            try {
                await section(browser, launch);
            } catch (error) {
                check('runner', false, `Seção [${name}] rodou até o fim`, error.message.split('\n')[0]);
            }
        }
    } finally {
        await browser.close();
    }

    const failures = results.filter(result => !result.passed);
    if (process.env.JOVI_AUDIT_JSON) fs.writeFileSync(process.env.JOVI_AUDIT_JSON, JSON.stringify(results, null, 2));

    console.log('\n===========================================================');
    console.log(`RESULTADO DA AUDITORIA: ${results.length - failures.length}/${results.length} asserções passaram`);
    console.log('===========================================================');

    if (failures.length > 0) {
        console.error(`\n${failures.length} falhas detectadas:`);
        failures.forEach((failure, index) => {
            console.error(`  ${index + 1}. [${failure.section}] [${failure.intent}] ${failure.message}${failure.details ? ` (${failure.details})` : ''}`);
        });
        process.exit(1);
    }
    console.log('\nTodos os testes passaram.\n');
}

runAudit().catch(error => {
    console.error('Erro fatal durante a auditoria:', error);
    process.exit(1);
});
