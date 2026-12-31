#!/usr/bin/env node
/**
 * Records the README phone demo (JOVI-116, flow of JOVI-117): camera -> apply the
 * suggested Aura Light -> capture x3 -> gallery -> share -> photo -> tag. Frames come from
 * headless Chrome emulating a phone; ffmpeg turns them into assets/readme/jovi-flow-demo.gif.
 * Usage: node scripts/record-readme-gif.mjs   (needs ffmpeg on PATH)
 */
import puppeteer from 'puppeteer';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'assets/readme/jovi-flow-demo.gif');
const frames = mkdtempSync(path.join(tmpdir(), 'jovi-frames-'));

let browser;
let server;
let n = 0;
try {
    mkdirSync(path.dirname(out), { recursive: true });
    browser = await puppeteer.launch({
        headless: 'new',
        args: ['--no-sandbox', '--allow-file-access-from-files', '--disable-gpu']
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    // Served over http so the app skips its file:// "open via http server" toast.
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
    server = http.createServer(async (req, res) => {
        const rel = req.url.split('?')[0] === '/' ? '/index.html' : req.url.split('?')[0];
        try {
            const file = path.join(root, 'src/poc', path.normalize(rel));
            res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
            res.end(await readFile(file));
        } catch { res.statusCode = 404; res.end(); }
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    // Headless Chrome has no share sheet to record and must not open a tab, so the app takes
    // the path of a browser without the Web Share API.
    await page.evaluateOnNewDocument(() => {
        Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
        window.open = () => null;
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'load' });

    const snap = async (count = 1) => {
        for (let i = 0; i < count; i++) {
            await page.screenshot({ path: path.join(frames, `f${String(n++).padStart(4, '0')}.png`) });
            await new Promise(r => setTimeout(r, 100));
        }
    };
    const wait = ms => new Promise(r => setTimeout(r, ms));

    await snap(3);                                   // opening brand
    await wait(1200);
    await snap(6);                                   // camera (demo feed) with its suggestion
    await page.click('#btn-apply-suggestion');
    await snap(6);                                   // Aura Light set in one touch
    for (let i = 0; i < 3; i++) {
        await page.click('#btn-capture');
        await snap(5);
        if (i < 2) {
            await page.click('#btn-switch-camera');  // next demo scene
            await snap(3);
        }
    }
    await page.click('#btn-gallery-thumb');
    await wait(600);
    await snap(10);                                  // gallery
    await page.click('#gallery-dock [data-platform="whatsapp"]');
    await snap(8);                                   // third touch: share
    await wait(2400);                                // its notice lasts 3 s and would follow into the photo
    await page.click('.gallery-item[data-id]');
    await wait(600);
    await snap(8);                                   // photo
    await page.click('#btn-add-tag');
    await wait(500);
    await snap(5);
    await page.click('.btn-tag-preset[data-tag="Retrato"]');
    await wait(300);
    await snap(10);

    execFileSync('ffmpeg', [
        '-y', '-v', 'error', '-framerate', '8', '-i', path.join(frames, 'f%04d.png'),
        '-vf', 'scale=270:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
        '-loop', '0', out
    ]);
    console.log(`Wrote ${out} (${n} frames)`);
} finally {
    try {
        await browser?.close();
    } finally {
        server?.close();
        rmSync(frames, { recursive: true, force: true });
    }
}
