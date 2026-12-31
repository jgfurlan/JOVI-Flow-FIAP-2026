/**
 * JOVI Flow – 3 Touch Camera Experience
 * Core Application
 */

const JOVIFlow = (() => {
    const SCREENS = { CAMERA: 'camera', GALLERY: 'gallery', DETAIL: 'detail' };
    const CAMERA_MODE = { LIVE: 'live', DEMO: 'demo' };
    const PLATFORM = { WHATSAPP: 'whatsapp', INSTAGRAM: 'instagram', COPY: 'copy', DOWNLOAD: 'download' };
    const SHARE_OUTCOME = { SHARED: 'shared', ABORTED: 'aborted', UNAVAILABLE: 'unavailable' };

    const DB = {
        NAME: 'JOVIFlowDB',
        VERSION: 2,
        MIDIA: 'midia',
        METADADOS: 'metadados',
        LEGACY: 'jovi-flow-media',
        META_INDEX: 'midia_id'
    };
    const LAST_CAPTURE_KEY = 'jovi-flow-last-capture-ms';

    const CLS = {
        ACTIVE: 'active',
        HIDDEN: 'd-none',
        LIVE: 'live',
        CAPTURING: 'capturing',
        TRANSITIONING: 'view-transitioning',
        TRANSITION_PHOTO: 'transition-active',
        ICON: 'ic',
        ICON_SMALL: 'ic ic-sm',
        HIT: 'hit',
        CHIP_FACE: 'chip-face',
        TILE: 'gallery-item',
        TILE_FEATURED: 'featured',
        TILE_TALL: 'tall',
        TILE_SELECTED: 'selected',
        TILE_STAT: 'stat-card',
        TILE_CHECK: 'gallery-item-checkbox',
        BADGE_SHARPNESS: 'badge sharpness-badge',
        BADGE_TAGS: 'badge tags-badge',
        STAT_TITLE: 'stat-title',
        STAT_VALUE: 'stat-value',
        TAG_CHIP: 'tag-chip',
        TAG_REMOVE: 'btn-remove-tag',
        STATUS_ACTION: 'status-action',
        SR_ONLY: 'visually-hidden'
    };

    const DOM_IDS = {
        splash: 'splash',
        screenCamera: 'screen-camera',
        video: 'camera-preview',
        captureCanvas: 'camera-canvas',
        demoFeed: 'demo-feed',
        overlay: 'camera-overlay',
        flash: 'screen-flash',
        btnMode: 'btn-mode',
        modeSpark: 'mode-spark',
        modeLabel: 'mode-label',
        modeHint: 'mode-hint',
        btnFlash: 'btn-flash',
        suggestionText: 'camera-suggestion-text',
        btnApply: 'btn-apply-suggestion',
        applyTarget: 'apply-target',
        status: 'status',
        range: 'aura-range',
        readout: 'aura-readout',
        btnThumb: 'btn-gallery-thumb',
        thumbImage: 'gallery-thumb-image',
        thumbCount: 'gallery-thumb-count',
        btnCapture: 'btn-capture',
        btnSwitch: 'btn-switch-camera',
        btnBackCamera: 'btn-back-camera',
        galleryCount: 'gallery-count',
        btnSelect: 'btn-select',
        filters: 'gallery-filters',
        best: 'gallery-best',
        bestScore: 'gallery-best-score',
        grid: 'gallery-grid',
        empty: 'gallery-empty',
        btnGotoCamera: 'btn-goto-camera',
        dock: 'gallery-dock',
        dockThumb: 'dock-thumb',
        dockTarget: 'dock-target',
        btnBackGallery: 'btn-back-gallery',
        detailDate: 'detail-date',
        detailPosition: 'detail-position',
        btnDelete: 'btn-delete',
        detailImage: 'detail-image',
        detailSharpness: 'detail-sharpness',
        detailSharpnessBar: 'detail-sharpness-bar',
        detailAura: 'detail-aura',
        detailTags: 'detail-tags',
        btnAddTag: 'btn-add-tag',
        btnSharePhoto: 'btn-share-photo',
        sheetShare: 'sheet-share',
        sharePreview: 'share-preview-image',
        shareWhen: 'share-when',
        sheetTag: 'sheet-tag',
        tagPresets: 'tag-presets',
        tagForm: 'tag-form',
        tagInput: 'input-custom-tag'
    };
    const SELECTOR = {
        SCREEN: '.screen',
        STATUS_SLOT: '[data-status-slot]',
        OPEN_SHEET: 'dialog[open]',
        SHEET_CLOSE: '[data-sheet-close]',
        HEADING: '[tabindex="-1"]',
        PRESET: '.aura-preset',
        SHARE_OPTION: '.btn-share-option',
        TAG_PRESET: '.btn-tag-preset'
    };

    const AURA = { MIN: 2000, MAX: 10000, STEP: 100, HAPTIC_STEP: 500, WARM_BELOW: 3500, NATURAL_UP_TO: 5500 };
    const BAND = {
        WARM: { name: 'Quente', kelvin: 3000, reason: 'Pouca luz' },
        NATURAL: { name: 'Natural', kelvin: 5000, reason: 'Luz equilibrada' },
        COOL: { name: 'Fria', kelvin: 6500, reason: 'Luz forte' }
    };

    // Mean scene luminance (0-255) that separates the suggestions; MARGIN keeps a scene that
    // sits on an edge from flipping the suggestion every second.
    const LUMA = { LOW: 70, HIGH: 140, MARGIN: 10, SAMPLE: 8 };

    const DEMO_REASON = {
        FILE: 'abra via servidor http para câmera real',
        UNSUPPORTED: 'sem suporte a câmera',
        DENIED: 'permissão de câmera negada',
        NOT_FOUND: 'nenhuma câmera encontrada',
        BUSY: 'câmera em uso por outro app',
        UNAVAILABLE: 'câmera indisponível',
        MANUAL: 'ativado manualmente'
    };

    // The simulated feed renders at a fixed width so a capture, and the 64 px patch its
    // sharpness is measured on, covers the same part of the scene on every screen density.
    const DEMO_WIDTH = 720;

    // A demo capture mixes in up to this share of a soft copy of the frame (the frame at
    // DEMO_SOFT_SCALE of its size), which stands in for a focus that varies between shots.
    const DEMO_SOFT_MAX = 0.1;
    const DEMO_SOFT_SCALE = 0.25;
    const DEMO_SCENES = [
        { name: 'Cidade à noite', draw: jovi_demo_drawCity },
        { name: 'Montanhas', draw: jovi_demo_drawMountains },
        { name: 'Pôr do sol', draw: jovi_demo_drawSunset }
    ];

    // Near skyline: [from, to, top] as fractions of the frame.
    const CITY_BLOCKS = [[0, 0.17, 0.5], [0.17, 0.36, 0.44], [0.36, 0.64, 0.39], [0.64, 0.8, 0.47], [0.8, 1, 0.42]];

    const SPLASH_MS = 400;
    const STATUS_MS = 3000;
    const UNDO_MS = 5000;
    const CAPTURE_DEBOUNCE_MS = 400;
    const FLASH_MS = 250;
    const CONTACT_SHEET_CELL = 480;
    const SHARE_TITLE = 'JOVI Flow';
    const SHARE_TEXT = 'Capturado com o JOVI Flow';
    const WHATSAPP_URL = `https://wa.me/?text=${encodeURIComponent('Compartilhado via JOVI Flow')}`;
    const SVG_NS = 'http://www.w3.org/2000/svg';

    const dom = {};
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    let currentScreen = SCREENS.CAMERA;
    let transitionsRunning = 0;
    let statusTimer = null;

    // Camera state
    let mediaStream = null;
    let cameraMode = CAMERA_MODE.LIVE;
    let cameraRafId = null;
    let intendedFacing = 'environment';
    let flashEnabled = false;
    let demoScene = 0;
    const demoStills = new Map();
    let lumaContext = null;
    let sceneLuma = null;
    let suggestedBand = BAND.NATURAL;
    let currentTemperature = BAND.NATURAL.kelvin;
    let lastCaptureTime = 0;

    // Gallery and photo state
    let currentLoadedPhotos = [];
    let galleryFilter = null;
    let isSelectMode = false;
    const selectedPhotoIds = new Set();
    const deletedPhotoIds = new Set();
    let pendingDelete = null;
    let currentPhotoId = null;

    // Sheet state
    let sheetOpener = null;
    let sheetBackPending = false;

    function init() {
        Object.entries(DOM_IDS).forEach(([key, id]) => {
            dom[key] = document.getElementById(id);
        });
        dom.presets = [...document.querySelectorAll(SELECTOR.PRESET)];
        dom.sheets = [dom.sheetShare, dom.sheetTag];

        const lumaCanvas = document.createElement('canvas');
        lumaCanvas.width = LUMA.SAMPLE;
        lumaCanvas.height = LUMA.SAMPLE;
        lumaContext = lumaCanvas.getContext('2d', { willReadFrequently: true });

        bindEvents();
        jovi_aura_set(currentTemperature, false);

        // The brand leaves on its own after its CSS animation; the timer covers a browser
        // that runs no animation at all.
        dom.splash.addEventListener('animationend', jovi_splash_dismiss);
        setTimeout(jovi_splash_dismiss, SPLASH_MS + 100);

        loadGallery();
        jovi_camera_acquire();
    }

    function jovi_splash_dismiss() {
        dom.splash.classList.add(CLS.HIDDEN);
    }

    function bindEvents() {
        dom.btnCapture.addEventListener('click', jovi_camera_onShutter);
        dom.btnMode.addEventListener('click', jovi_camera_toggleMode);
        dom.btnFlash.addEventListener('click', toggleFlash);
        dom.btnSwitch.addEventListener('click', switchCamera);
        dom.btnApply.addEventListener('click', jovi_suggestion_apply);
        dom.range.addEventListener('input', () => jovi_aura_set(Number(dom.range.value), true));
        dom.presets.forEach(button => {
            button.addEventListener('click', () => jovi_aura_set(Number(button.dataset.kelvin), true));
        });

        dom.btnThumb.addEventListener('click', () => {
            jovi_gallery_render();
            showScreen(SCREENS.GALLERY);
        });
        dom.btnBackCamera.addEventListener('click', jovi_camera_show);
        dom.btnGotoCamera.addEventListener('click', jovi_camera_show);
        dom.btnSelect.addEventListener('click', () => jovi_gallery_setSelectMode(!isSelectMode));
        dom.filters.addEventListener('click', jovi_gallery_onFilterClick);
        dom.best.addEventListener('click', () => jovi_photo_open(Number(dom.best.dataset.id)));
        dom.grid.addEventListener('click', jovi_gallery_onTileClick);
        document.querySelectorAll(SELECTOR.SHARE_OPTION).forEach(button => {
            button.addEventListener('click', () => shareTo(button.dataset.platform));
        });

        dom.btnBackGallery.addEventListener('click', jovi_photo_close);
        dom.btnDelete.addEventListener('click', jovi_delete_request);
        dom.btnSharePhoto.addEventListener('click', jovi_share_openSheet);
        dom.btnAddTag.addEventListener('click', jovi_tag_openSheet);
        dom.detailTags.addEventListener('click', jovi_tag_onRemoveClick);
        dom.tagPresets.addEventListener('click', jovi_tag_onPresetClick);
        dom.tagForm.addEventListener('submit', jovi_tag_onSubmit);

        dom.sheets.forEach(sheet => {
            sheet.addEventListener('close', jovi_sheet_afterClose);
            sheet.addEventListener('click', event => jovi_sheet_onBackdropClick(sheet, event));
            sheet.querySelector(SELECTOR.SHEET_CLOSE).addEventListener('click', () => jovi_sheet_close(sheet));
        });
        window.addEventListener('popstate', jovi_sheet_onPopState);

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('pagehide', jovi_delete_flush);
    }

    /* ---- Screens and status ------------------------------------------------- */

    function showScreen(screenId, focusTarget) {
        if (screenId === currentScreen) return;
        currentScreen = screenId;

        const swap = () => {
            const active = document.getElementById(`screen-${screenId}`);
            document.querySelectorAll(SELECTOR.SCREEN).forEach(screen => {
                screen.classList.toggle(CLS.ACTIVE, screen === active);
            });
            jovi_status_home();
            (focusTarget || active.querySelector(SELECTOR.HEADING)).focus();
        };

        if (!document.startViewTransition) {
            swap();
            return;
        }

        const root = document.documentElement;
        transitionsRunning++;
        root.classList.add(CLS.TRANSITIONING);
        document.startViewTransition(swap).finished
            .catch(error => console.warn('[JOVI Flow] Screen transition failed:', error))
            .finally(() => {
                transitionsRunning--;
                if (transitionsRunning === 0) root.classList.remove(CLS.TRANSITIONING);
            });
    }

    // The status node is the only live region. It sits in the slot of the open sheet, or of
    // the active screen, so a notice gets its own row instead of covering a control.
    function jovi_status_home() {
        const host = document.querySelector(SELECTOR.OPEN_SHEET) || document.getElementById(`screen-${currentScreen}`);
        const slot = host.querySelector(SELECTOR.STATUS_SLOT);
        if (dom.status.parentNode !== slot) slot.appendChild(dom.status);
    }

    function jovi_status_show(message, action) {
        clearTimeout(statusTimer);
        jovi_status_home();
        dom.status.textContent = message;
        if (action) {
            const button = jovi_dom_node('button', CLS.STATUS_ACTION, action.label);
            button.type = 'button';
            button.addEventListener('click', action.run);
            dom.status.appendChild(button);
        }
        statusTimer = setTimeout(jovi_status_clear, action ? UNDO_MS : STATUS_MS);
    }

    function jovi_status_clear() {
        clearTimeout(statusTimer);
        dom.status.textContent = '';
    }

    function jovi_dom_node(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function jovi_dom_icon(name, small) {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', small ? CLS.ICON_SMALL : CLS.ICON);
        svg.setAttribute('aria-hidden', 'true');
        const use = document.createElementNS(SVG_NS, 'use');
        use.setAttribute('href', `#i-${name}`);
        svg.appendChild(use);
        return svg;
    }

    /* ---- Camera --------------------------------------------------------------- */

    async function jovi_camera_acquire() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            jovi_camera_enterDemo(window.location.protocol === 'file:' ? DEMO_REASON.FILE : DEMO_REASON.UNSUPPORTED);
            return;
        }

        try {
            const constraints = {
                video: {
                    facingMode: intendedFacing,
                    width: { ideal: 1920 },
                    height: { ideal: 1080 }
                },
                audio: false
            };

            const stream = await navigator.mediaDevices.getUserMedia(constraints);
            stopCamera();
            mediaStream = stream;
            cameraMode = CAMERA_MODE.LIVE;

            dom.video.classList.remove(CLS.HIDDEN);
            dom.demoFeed.classList.add(CLS.HIDDEN);
            dom.video.srcObject = mediaStream;
            await dom.video.play();
            jovi_camera_renderMode(null);
            jovi_camera_startLoop();
        } catch (error) {
            console.warn('[JOVI Flow] Camera acquisition failed:', error.name, error.message);

            if (window.location.protocol === 'file:') {
                jovi_camera_enterDemo(DEMO_REASON.FILE);
            } else if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
                jovi_camera_enterDemo(DEMO_REASON.DENIED);
            } else if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') {
                jovi_camera_enterDemo(DEMO_REASON.NOT_FOUND);
            } else if (error.name === 'NotReadableError' || error.name === 'AbortError') {
                jovi_camera_enterDemo(DEMO_REASON.BUSY);
            } else {
                jovi_camera_enterDemo(DEMO_REASON.UNAVAILABLE);
            }
        }
    }

    function jovi_camera_enterDemo(reason) {
        stopCamera();
        cameraMode = CAMERA_MODE.DEMO;
        dom.video.classList.add(CLS.HIDDEN);
        dom.demoFeed.classList.remove(CLS.HIDDEN);
        jovi_camera_renderMode(null);
        jovi_camera_startLoop();
        jovi_status_show(`Modo demo: ${reason}`);
    }

    function jovi_camera_toggleMode() {
        if (cameraMode === CAMERA_MODE.LIVE) {
            jovi_camera_enterDemo(DEMO_REASON.MANUAL);
        } else {
            jovi_camera_acquire();
        }
    }

    function jovi_camera_renderMode(fps) {
        const live = cameraMode === CAMERA_MODE.LIVE;
        const name = live ? 'Ao vivo' : 'Demo';
        dom.modeLabel.textContent = fps ? `${name} · ${fps} fps` : name;
        dom.modeHint.textContent = live ? '. Usar o modo demo' : '. Usar a câmera';
        dom.modeSpark.classList.toggle(CLS.LIVE, live);
    }

    // One loop for both modes: it draws the simulated feed, counts the frames really
    // rendered and reads the scene's light once a second.
    function jovi_camera_startLoop() {
        cancelAnimationFrame(cameraRafId);
        cameraRafId = null;

        if (cameraMode === CAMERA_MODE.DEMO && reducedMotion.matches) {
            jovi_demo_render(0);
            jovi_camera_sampleLuma();
            return;
        }

        let frames = 0;
        let since = null;
        const tick = (now) => {
            if (document.hidden || currentScreen !== SCREENS.CAMERA) {
                cameraRafId = null;
                return;
            }
            if (cameraMode === CAMERA_MODE.DEMO) jovi_demo_render(now);
            if (since === null) {
                since = now;
                jovi_camera_sampleLuma();
            } else {
                frames++;
            }
            if (now - since >= 1000) {
                jovi_camera_renderMode(Math.round(frames * 1000 / (now - since)));
                frames = 0;
                since = now;
                jovi_camera_sampleLuma();
            }
            cameraRafId = requestAnimationFrame(tick);
        };
        cameraRafId = requestAnimationFrame(tick);
    }

    function jovi_camera_activeSurface() {
        return cameraMode === CAMERA_MODE.DEMO ? dom.demoFeed : dom.video;
    }

    function jovi_camera_resume() {
        if (cameraMode === CAMERA_MODE.LIVE && !mediaStream) {
            jovi_camera_acquire();
        } else {
            jovi_camera_startLoop();
        }
    }

    function jovi_camera_show() {
        jovi_gallery_setSelectMode(false);
        showScreen(SCREENS.CAMERA);
        jovi_camera_resume();
    }

    function stopCamera() {
        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
            mediaStream = null;
        }
        cancelAnimationFrame(cameraRafId);
        cameraRafId = null;
    }

    function jovi_camera_sampleLuma() {
        const surface = jovi_camera_activeSurface();
        if (cameraMode === CAMERA_MODE.LIVE && surface.videoWidth === 0) return;

        try {
            lumaContext.drawImage(surface, 0, 0, LUMA.SAMPLE, LUMA.SAMPLE);
            const data = lumaContext.getImageData(0, 0, LUMA.SAMPLE, LUMA.SAMPLE).data;
            let sum = 0;
            for (let i = 0; i < data.length; i += 4) {
                sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            }
            sceneLuma = sum / (data.length / 4);
        } catch (error) {
            console.warn('[JOVI Flow] Scene light sample failed:', error);
            return;
        }
        jovi_suggestion_render();
    }

    function jovi_suggestion_pick(luma) {
        const low = suggestedBand === BAND.WARM ? LUMA.LOW + LUMA.MARGIN : LUMA.LOW;
        const high = suggestedBand === BAND.COOL ? LUMA.HIGH - LUMA.MARGIN : LUMA.HIGH;
        if (luma < low) return BAND.WARM;
        if (luma >= high) return BAND.COOL;
        return BAND.NATURAL;
    }

    function jovi_suggestion_render() {
        if (sceneLuma === null) return;
        suggestedBand = jovi_suggestion_pick(sceneLuma);
        const applied = jovi_aura_band(currentTemperature) === suggestedBand;
        dom.suggestionText.textContent = applied
            ? `Luz ${suggestedBand.name} aplicada`
            : `${suggestedBand.reason} · usar Luz ${suggestedBand.name}`;
        dom.applyTarget.textContent = ` Luz ${suggestedBand.name}`;
        dom.btnApply.classList.toggle(CLS.HIDDEN, applied);
    }

    function jovi_suggestion_apply() {
        // Aplicar hides itself, so keyboard focus moves to the slider it just set.
        const hadFocus = document.activeElement === dom.btnApply;
        jovi_aura_set(suggestedBand.kelvin, true);
        if (hadFocus) dom.range.focus();
    }

    /* ---- Aura Light ----------------------------------------------------------- */

    function jovi_aura_band(kelvin) {
        if (kelvin < AURA.WARM_BELOW) return BAND.WARM;
        if (kelvin <= AURA.NATURAL_UP_TO) return BAND.NATURAL;
        return BAND.COOL;
    }

    function jovi_aura_rgb(kelvin) {
        if (kelvin < 5000) {
            const ratio = (kelvin - 2000) / 3000;
            return [255, Math.round(140 + ratio * 115), Math.round(ratio * 255)];
        }
        const ratio = (kelvin - 5000) / 5000;
        return [Math.round(255 - ratio * 245), Math.round(255 - ratio * 194), 255];
    }

    function jovi_aura_set(kelvin, fromUser) {
        const next = Math.min(AURA.MAX, Math.max(AURA.MIN, Math.round(kelvin / AURA.STEP) * AURA.STEP));
        const crossedTick = Math.round(next / AURA.HAPTIC_STEP) !== Math.round(currentTemperature / AURA.HAPTIC_STEP);
        if (fromUser && crossedTick) navigator.vibrate?.(5);
        currentTemperature = next;

        const band = jovi_aura_band(next);
        const [r, g, b] = jovi_aura_rgb(next);
        dom.range.value = String(next);
        dom.range.setAttribute('aria-valuetext', `${next} kelvin, ${band.name}`);
        dom.readout.textContent = `${next} K · ${band.name}`;
        dom.presets.forEach(button => {
            const pressed = jovi_aura_band(Number(button.dataset.kelvin)) === band;
            button.setAttribute('aria-pressed', String(pressed));
        });
        dom.screenCamera.style.setProperty('--aura', `rgb(${r} ${g} ${b})`);
        dom.overlay.style.background = `radial-gradient(circle at 50% 38%, rgb(${r} ${g} ${b} / 0.18), rgb(${r} ${g} ${b} / 0) 75%)`;
        jovi_suggestion_render();
    }

    /* ---- Simulated feed ------------------------------------------------------- */

    function jovi_demo_render(time) {
        const canvas = dom.demoFeed;
        const height = Math.round(DEMO_WIDTH * (canvas.clientHeight || 640) / (canvas.clientWidth || 360));
        if (canvas.width !== DEMO_WIDTH || canvas.height !== height) {
            canvas.width = DEMO_WIDTH;
            canvas.height = height;
        }
        DEMO_SCENES[demoScene].draw(canvas.getContext('2d'), canvas.width, canvas.height, time);
    }

    // A gradient over the whole frame costs milliseconds on every frame where the canvas is
    // drawn without a GPU, enough to delay touches. A scene paints what never moves once per
    // frame size and copies it from then on. The copy matches the painting, to one level in
    // 255 on a row that a layer's edge half covers.
    function jovi_demo_still(name, width, height, paint) {
        let layer = demoStills.get(name);
        if (!layer || layer.width !== width || layer.height !== height) {
            layer = document.createElement('canvas');
            layer.width = width;
            layer.height = height;
            paint(layer.getContext('2d'));
            demoStills.set(name, layer);
        }
        return layer;
    }

    // Repeatable pseudo-random value in [0, 1) so a scene keeps its shape between frames.
    function jovi_demo_noise(seed) {
        const value = Math.sin(seed * 127.1) * 43758.5453;
        return value - Math.floor(value);
    }

    function jovi_demo_disc(ctx, x, y, radius, color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
    }

    function jovi_demo_drawCity(ctx, w, h, time) {
        ctx.drawImage(jovi_demo_still('city-sky', w, h, (still) => {
            const sky = still.createLinearGradient(0, 0, 0, h * 0.6);
            sky.addColorStop(0, '#050816');
            sky.addColorStop(0.7, '#141a44');
            sky.addColorStop(1, '#3b2a5c');
            still.fillStyle = sky;
            still.fillRect(0, 0, w, h);
        }), 0, 0);

        const star = w / 240;
        ctx.fillStyle = '#fff';
        for (let i = 0; i < 36; i++) {
            ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(time * 0.001 + i));
            ctx.fillRect(jovi_demo_noise(i) * w, jovi_demo_noise(i + 40) * h * 0.32, star, star);
        }
        ctx.globalAlpha = 1;
        jovi_demo_disc(ctx, w * 0.2, h * 0.24, w * 0.055, '#f4ecd0');

        ctx.fillStyle = '#1a2152';
        for (let i = 0; i < 9; i++) {
            ctx.fillRect(i * w / 9, h * (0.33 + jovi_demo_noise(i + 7) * 0.1), w / 9 + 1, h);
        }

        const cell = w / 24;
        CITY_BLOCKS.forEach(([from, to, top], block) => {
            const left = from * w;
            const width = (to - from) * w;
            const roof = top * h;
            ctx.fillStyle = '#0b0f26';
            ctx.fillRect(left, roof, width, h - roof);

            const columns = Math.floor(width / cell) - 1;
            for (let row = 0; roof + (row + 1.5) * cell < h; row++) {
                for (let column = 0; column < columns; column++) {
                    const seed = block * 97 + row * 13 + column;
                    const lit = jovi_demo_noise(seed) > 0.42;
                    const flicker = jovi_demo_noise(seed + Math.floor(time / 1400 + jovi_demo_noise(seed + 5) * 9)) > 0.93;
                    if (!lit || flicker) continue;
                    ctx.fillStyle = jovi_demo_noise(seed + 3) > 0.25 ? '#a78448' : '#648bb9';
                    ctx.fillRect(left + (column + 0.75) * cell, roof + (row + 0.75) * cell, cell * 0.5, cell * 0.5);
                }
            }
        });
    }

    function jovi_demo_ridge(ctx, w, h, base, depth, peaks, color, snow, seed) {
        const points = [];
        for (let i = 0; i <= peaks * 2; i++) {
            const swing = (i % 2 === 1 ? -depth : depth * 0.4) * (0.5 + 0.5 * jovi_demo_noise(seed + i));
            points.push([w * i / (peaks * 2), h * (base + swing)]);
        }
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, h);
        points.forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.lineTo(w, h);
        ctx.fill();

        // Snow caps follow the ridge lines, a third of the way down each side of a peak.
        ctx.fillStyle = snow;
        for (let i = 1; i < points.length - 1; i += 2) {
            const [x, y] = points[i];
            const [leftX, leftY] = points[i - 1];
            const [rightX, rightY] = points[i + 1];
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + (leftX - x) * 0.3, y + (leftY - y) * 0.3);
            ctx.lineTo(x + (rightX - x) * 0.3, y + (rightY - y) * 0.3);
            ctx.fill();
        }
    }

    function jovi_demo_drawMountains(ctx, w, h, time) {
        ctx.drawImage(jovi_demo_still('mountains-sky', w, h, (still) => {
            const sky = still.createLinearGradient(0, 0, 0, h * 0.5);
            sky.addColorStop(0, '#7db8ff');
            sky.addColorStop(1, '#e4f1ff');
            still.fillStyle = sky;
            still.fillRect(0, 0, w, h);
            jovi_demo_disc(still, w * 0.2, h * 0.12, w * 0.06, '#fffbe0');
        }), 0, 0);

        ctx.fillStyle = 'rgb(255 255 255 / 0.8)';
        for (let i = 0; i < 3; i++) {
            const x = ((time * 0.006 * (i + 1) + i * w * 0.45) % (w * 1.4)) - w * 0.2;
            ctx.beginPath();
            ctx.ellipse(x, h * (0.09 + i * 0.06), w * 0.14, w * 0.035, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        jovi_demo_ridge(ctx, w, h, 0.3, 0.12, 4, '#8ea4d0', '#f4f8ff', 11);
        jovi_demo_ridge(ctx, w, h, 0.39, 0.1, 3, '#5b719f', '#e9f0ff', 23);

        const shore = h * 0.5;
        // Only the lake's rows are copied, from a whole row down so they land pixel on pixel.
        const lakeTop = Math.floor(shore);
        ctx.drawImage(jovi_demo_still('mountains-lake', w, h, (still) => {
            const lake = still.createLinearGradient(0, shore, 0, h);
            lake.addColorStop(0, '#a3ccf2');
            lake.addColorStop(1, '#35629c');
            still.fillStyle = lake;
            still.fillRect(0, shore, w, h - shore);
        }), 0, lakeTop, w, h - lakeTop, 0, lakeTop, w, h - lakeTop);
        ctx.fillStyle = 'rgb(255 255 255 / 0.28)';
        for (let i = 0; i < 12; i++) {
            const drift = Math.sin(time * 0.0012 + i * 2.1) * w * 0.03;
            ctx.fillRect(jovi_demo_noise(i + 61) * w * 0.8 + drift, shore + (i + 1) * h * 0.035, w * 0.16, h * 0.0025);
        }

        ctx.fillStyle = '#173526';
        for (let i = 0; i < 26; i++) {
            const x = (i + 0.5) * w / 26;
            const tall = h * (0.022 + 0.022 * jovi_demo_noise(i + 3));
            ctx.beginPath();
            ctx.moveTo(x - w / 44, shore);
            ctx.lineTo(x, shore - tall);
            ctx.lineTo(x + w / 44, shore);
            ctx.fill();
        }
    }

    function jovi_demo_drawSunset(ctx, w, h, time) {
        const horizon = h * 0.5;
        ctx.drawImage(jovi_demo_still('sunset', w, h, (still) => {
            const sky = still.createLinearGradient(0, 0, 0, horizon);
            sky.addColorStop(0, '#2a1b4d');
            sky.addColorStop(0.55, '#a8456b');
            sky.addColorStop(0.85, '#ff8a4c');
            sky.addColorStop(1, '#ffd27a');
            still.fillStyle = sky;
            still.fillRect(0, 0, w, horizon);
            jovi_demo_disc(still, w * 0.5, horizon - w * 0.02, w * 0.11, '#fff3c9');

            const sea = still.createLinearGradient(0, horizon, 0, h);
            sea.addColorStop(0, '#9f4f34');
            sea.addColorStop(0.35, '#6b2f4f');
            sea.addColorStop(1, '#1d1230');
            still.fillStyle = sea;
            still.fillRect(0, horizon, w, h - horizon);
        }), 0, 0);

        for (let i = 0; i < 26; i++) {
            const y = horizon + (i + 0.3) * h * 0.012 * (1 + i * 0.06);
            const half = w * (0.1 + 0.05 * Math.sin(time * 0.002 + i * 1.7)) * (1 - i / 60);
            ctx.fillStyle = `rgb(255 214 140 / ${(0.75 - i * 0.022).toFixed(2)})`;
            ctx.fillRect(w * 0.5 - half, y, half * 2, h * 0.004);
        }

        ctx.fillStyle = '#1d1230';
        ctx.beginPath();
        ctx.moveTo(w * 0.7, horizon);
        ctx.lineTo(w * 0.8, horizon);
        ctx.lineTo(w * 0.78, horizon + h * 0.012);
        ctx.lineTo(w * 0.72, horizon + h * 0.012);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(w * 0.75, horizon - h * 0.06);
        ctx.lineTo(w * 0.75, horizon - h * 0.004);
        ctx.lineTo(w * 0.79, horizon - h * 0.004);
        ctx.fill();
    }

    // Simulated focus: without it every demo photo would measure the same sharpness and the
    // gallery would have nothing to rank.
    function jovi_demo_drawCapture(ctx, surface, width, height) {
        const soft = document.createElement('canvas');
        soft.width = Math.round(width * DEMO_SOFT_SCALE);
        soft.height = Math.round(height * DEMO_SOFT_SCALE);
        soft.getContext('2d').drawImage(surface, 0, 0, soft.width, soft.height);

        ctx.drawImage(surface, 0, 0, width, height);
        ctx.globalAlpha = Math.random() * DEMO_SOFT_MAX;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(soft, 0, 0, width, height);
        ctx.globalAlpha = 1;
    }

    /* ---- Capture ---------------------------------------------------------------- */

    function jovi_camera_onShutter() {
        const now = Date.now();
        if (now - lastCaptureTime <= CAPTURE_DEBOUNCE_MS) return;
        lastCaptureTime = now;
        navigator.vibrate?.(15);
        capturePhoto();
    }

    async function capturePhoto() {
        const surface = jovi_camera_activeSurface();
        const canvas = dom.captureCanvas;

        dom.btnCapture.classList.add(CLS.CAPTURING);
        triggerScreenFlash();

        const tCaptureStart = performance.now();
        try {
            canvas.width = surface.videoWidth || surface.width || 640;
            canvas.height = surface.videoHeight || surface.height || 480;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (cameraMode === CAMERA_MODE.DEMO) {
                jovi_demo_drawCapture(ctx, surface, canvas.width, canvas.height);
            } else {
                ctx.drawImage(surface, 0, 0, canvas.width, canvas.height);
            }

            applyAuraLightEffect(ctx, canvas.width, canvas.height);

            const sharpness = calculateSharpness(ctx, canvas.width, canvas.height);
            const imageData = canvas.toDataURL('image/jpeg', 0.85);

            const saved = await savePhoto(imageData, sharpness);
            if (!saved) return;

            const latencyMs = Math.max(1, Math.round(performance.now() - tCaptureStart));
            jovi_metrics_storeLastCapture(latencyMs);
            jovi_status_show(`Foto salva em ${latencyMs} ms`);
            await loadGallery();
        } catch (error) {
            console.error('[JOVI Flow] Capture error:', error);
            jovi_status_show('Erro ao capturar foto');
        } finally {
            setTimeout(() => dom.btnCapture.classList.remove(CLS.CAPTURING), 300);
        }
    }

    function applyAuraLightEffect(ctx, width, height) {
        const [r, g, b] = jovi_aura_rgb(currentTemperature);
        const gradient = ctx.createRadialGradient(
            width / 2, height * 0.5,
            0,
            width / 2, height * 0.5,
            Math.min(width, height) * 0.4
        );
        gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.2)`);
        gradient.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.05)`);
        gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
    }

    function calculateSharpness(ctx, width, height) {
        const sampleSize = 64;
        const sx = Math.floor((width - sampleSize) / 2);
        const sy = Math.floor((height - sampleSize) / 2);

        try {
            const imgData = ctx.getImageData(sx, sy, sampleSize, sampleSize);
            const data = imgData.data;
            const size = sampleSize;

            const gray = new Uint8Array(size * size);
            for (let i = 0; i < data.length; i += 4) {
                gray[i / 4] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
            }

            let varianceSum = 0;
            let count = 0;

            for (let y = 1; y < size - 1; y++) {
                const row = y * size;
                for (let x = 1; x < size - 1; x++) {
                    const idx = row + x;
                    const val = 4 * gray[idx]
                              - gray[idx - 1]
                              - gray[idx + 1]
                              - gray[idx - size]
                              - gray[idx + size];
                    varianceSum += val * val;
                    count++;
                }
            }

            const meanSquared = varianceSum / count;
            const score = Math.min(1.0, Math.max(0.1, meanSquared / 700));
            return parseFloat(score.toFixed(2));
        } catch (e) {
            console.warn('[JOVI Flow] Sharpness check error:', e);
            return 0.8;
        }
    }

    function jovi_metrics_storeLastCapture(ms) {
        try {
            localStorage.setItem(LAST_CAPTURE_KEY, String(ms));
        } catch (error) {
            console.warn('[JOVI Flow] Last capture time not stored:', error);
        }
    }

    function jovi_metrics_lastCapture() {
        try {
            const ms = Number(localStorage.getItem(LAST_CAPTURE_KEY));
            return ms > 0 ? ms : null;
        } catch (error) {
            console.warn('[JOVI Flow] Last capture time not readable:', error);
            return null;
        }
    }

    /* ---- IndexedDB (MER: midia 1:0..1 metadados) ---------------------------- */

    function openDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB.NAME, DB.VERSION);

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result);

            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                // Store legado para compatibilidade total
                if (!db.objectStoreNames.contains(DB.LEGACY)) {
                    db.createObjectStore(DB.LEGACY, { keyPath: 'id', autoIncrement: true });
                }
                // MER Tabela 1: midia (armazena imagem base64/blob e timestamp)
                if (!db.objectStoreNames.contains(DB.MIDIA)) {
                    db.createObjectStore(DB.MIDIA, { keyPath: 'id' });
                }
                // MER Tabela 2: metadados (1:0..1 com midia via índice midia_id)
                if (!db.objectStoreNames.contains(DB.METADADOS)) {
                    const metaStore = db.createObjectStore(DB.METADADOS, { keyPath: 'id', autoIncrement: true });
                    metaStore.createIndex(DB.META_INDEX, DB.META_INDEX, { unique: true });
                }
            };
        });
    }

    function jovi_db_done(tx) {
        return new Promise((resolve, reject) => {
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
        });
    }

    async function savePhoto(imageData, sharpness) {
        try {
            const db = await openDB();
            const photoId = Date.now();
            const createdAt = new Date().toISOString();
            const score = sharpness || 0.8;

            const midiaRecord = {
                id: photoId,
                data: imageData,
                createdAt: createdAt
            };

            const metadadosRecord = {
                midia_id: photoId,
                sharpness_score: score,
                category: score > 0.85 ? 'Alta Nitidez' : 'Padrão',
                aura_light_sim: Math.round(currentTemperature),
                orientation: window.innerWidth > window.innerHeight ? 'landscape' : 'portrait',
                tags: []
            };

            const legacyRecord = {
                id: photoId,
                data: imageData,
                sharpness: score,
                createdAt: createdAt,
                tags: []
            };

            const tx = db.transaction([DB.MIDIA, DB.METADADOS, DB.LEGACY], 'readwrite');
            tx.objectStore(DB.MIDIA).put(midiaRecord);
            tx.objectStore(DB.METADADOS).put(metadadosRecord);
            tx.objectStore(DB.LEGACY).put(legacyRecord);
            await jovi_db_done(tx);

            return { ...midiaRecord, ...metadadosRecord };
        } catch (error) {
            console.error('[JOVI Flow] Save error:', error);
            jovi_status_show('Erro ao salvar foto');
            return null;
        }
    }

    async function getAllPhotosWithMeta() {
        const db = await openDB();
        const tx = db.transaction([DB.MIDIA, DB.METADADOS], 'readonly');
        const midiaReq = tx.objectStore(DB.MIDIA).getAll();
        const metaReq = tx.objectStore(DB.METADADOS).getAll();
        await jovi_db_done(tx);

        const metaMap = new Map();
        (metaReq.result || []).forEach(m => metaMap.set(m.midia_id, m));

        const joined = (midiaReq.result || []).map(m => {
            const meta = metaMap.get(m.id) || {};
            return {
                id: m.id,
                data: m.data,
                createdAt: m.createdAt,
                sharpness: meta.sharpness_score ?? 0.8,
                category: meta.category || 'Padrão',
                aura: meta.aura_light_sim ?? null,
                tags: Array.isArray(meta.tags) ? meta.tags : []
            };
        });
        return joined.sort((a, b) => b.id - a.id);
    }

    // Cascade: the media row, its metadata row and the legacy copy leave in one transaction.
    async function jovi_db_deletePhoto(photoId) {
        const db = await openDB();
        const tx = db.transaction([DB.MIDIA, DB.METADADOS, DB.LEGACY], 'readwrite');
        tx.objectStore(DB.MIDIA).delete(photoId);
        tx.objectStore(DB.LEGACY).delete(photoId);
        const metaStore = tx.objectStore(DB.METADADOS);
        const keyRequest = metaStore.index(DB.META_INDEX).getKey(photoId);
        keyRequest.onsuccess = () => {
            if (keyRequest.result != null) metaStore.delete(keyRequest.result);
        };
        await jovi_db_done(tx);
    }

    async function jovi_db_changeTags(photoId, change) {
        const db = await openDB();
        const tx = db.transaction([DB.METADADOS], 'readwrite');
        const metaStore = tx.objectStore(DB.METADADOS);
        const request = metaStore.index(DB.META_INDEX).get(photoId);
        let tags = [];
        request.onsuccess = () => {
            const meta = request.result || { midia_id: photoId };
            tags = change(Array.isArray(meta.tags) ? meta.tags : []);
            meta.tags = tags;
            metaStore.put(meta);
        };
        await jovi_db_done(tx);
        return tags;
    }

    /* ---- Gallery ---------------------------------------------------------------- */

    async function loadGallery() {
        try {
            currentLoadedPhotos = await getAllPhotosWithMeta();
        } catch (error) {
            console.error('[JOVI Flow] Load gallery error:', error);
            jovi_status_show('Erro ao abrir a galeria');
            return;
        }
        jovi_gallery_render();
    }

    // A photo waiting on Desfazer, or already leaving the database, is not listed.
    function jovi_gallery_photos() {
        return currentLoadedPhotos.filter(photo => !deletedPhotoIds.has(photo.id) && photo.id !== pendingDelete?.id);
    }

    function jovi_gallery_shown() {
        const photos = jovi_gallery_photos();
        return galleryFilter === null ? photos : photos.filter(photo => photo.tags.includes(galleryFilter));
    }

    function jovi_gallery_selected() {
        return jovi_gallery_photos().filter(photo => selectedPhotoIds.has(photo.id));
    }

    function jovi_text_photos(count) {
        return count === 1 ? '1 foto' : `${count} fotos`;
    }

    function jovi_text_percent(score) {
        return `${Math.round(score * 100)}%`;
    }

    function jovi_gallery_render() {
        const photos = jovi_gallery_photos();
        const count = photos.length;

        dom.galleryCount.textContent = `${jovi_text_photos(count)} neste aparelho`;
        dom.btnThumb.setAttribute('aria-label', `Abrir a galeria, ${jovi_text_photos(count)}`);
        dom.thumbCount.textContent = String(count);
        dom.thumbCount.classList.toggle(CLS.HIDDEN, count === 0);
        dom.thumbImage.classList.toggle(CLS.HIDDEN, count === 0);
        if (count > 0) dom.thumbImage.src = photos[0].data;

        jovi_gallery_renderFilters(photos);
        const shown = jovi_gallery_shown();

        const best = photos.reduce((top, photo) => (top === null || photo.sharpness > top.sharpness ? photo : top), null);
        dom.best.classList.toggle(CLS.HIDDEN, best === null || isSelectMode);
        if (best) {
            dom.best.dataset.id = String(best.id);
            dom.bestScore.textContent = jovi_text_percent(best.sharpness);
        }

        dom.btnSelect.textContent = isSelectMode ? 'Concluir' : 'Selecionar';
        dom.btnSelect.classList.toggle(CLS.HIDDEN, count === 0);
        dom.empty.classList.toggle(CLS.HIDDEN, count > 0);

        // The sharpest photo leads the grid as a full-width tile, so the two-column flow
        // after it has no gap to fill; the rest stay newest first.
        const ordered = shown.includes(best) ? [best, ...shown.filter(photo => photo !== best)] : shown;
        const tiles = ordered.map((photo, index) => {
            const tall = index % 5 === 3 && index < ordered.length - 1;
            return jovi_gallery_tile(photo, photo === best, tall);
        });
        if (tiles.length > 0) tiles.splice(1, 0, jovi_gallery_statTile(photos));
        dom.grid.querySelectorAll(`.${CLS.TILE}`).forEach(tile => tile.remove());
        dom.grid.append(...tiles);

        jovi_gallery_renderDock();
    }

    function jovi_gallery_renderFilters(photos) {
        const tags = [...new Set(photos.flatMap(photo => photo.tags))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
        if (galleryFilter !== null && !tags.includes(galleryFilter)) galleryFilter = null;

        const chips = [null, ...tags].map(tag => {
            const chip = jovi_dom_node('button', CLS.HIT);
            chip.type = 'button';
            chip.dataset.filter = tag ?? '';
            chip.setAttribute('aria-pressed', String(tag === galleryFilter));
            chip.appendChild(jovi_dom_node('span', CLS.CHIP_FACE, tag ?? 'Todas'));
            return chip;
        });
        dom.filters.replaceChildren(...chips);
        dom.filters.classList.toggle(CLS.HIDDEN, tags.length === 0);
    }

    function jovi_gallery_tile(photo, featured, tall) {
        const selected = selectedPhotoIds.has(photo.id);
        const tile = jovi_dom_node('button', CLS.TILE);
        tile.type = 'button';
        tile.dataset.id = String(photo.id);
        tile.classList.toggle(CLS.TILE_FEATURED, featured);
        tile.classList.toggle(CLS.TILE_TALL, tall);
        tile.classList.toggle(CLS.TILE_SELECTED, selected);

        const image = document.createElement('img');
        image.loading = 'lazy';
        image.width = 160;
        image.height = 112;
        image.alt = `Foto de ${formatDate(photo.createdAt)}`;
        image.src = photo.data;
        tile.appendChild(image);

        const sharpness = jovi_dom_node('span', CLS.BADGE_SHARPNESS);
        if (featured) {
            sharpness.textContent = `Mais nítida · ${jovi_text_percent(photo.sharpness)}`;
        } else {
            sharpness.append(jovi_dom_node('span', CLS.SR_ONLY, 'Nitidez '), jovi_text_percent(photo.sharpness));
        }
        tile.appendChild(sharpness);

        if (photo.tags.length > 0) {
            const tags = jovi_dom_node('span', CLS.BADGE_TAGS);
            const unit = photo.tags.length === 1 ? ' tag' : ' tags';
            tags.append(jovi_dom_icon('tag', true), String(photo.tags.length), jovi_dom_node('span', CLS.SR_ONLY, unit));
            tile.appendChild(tags);
        }

        if (isSelectMode) {
            tile.setAttribute('aria-pressed', String(selected));
            const check = jovi_dom_node('span', CLS.TILE_CHECK);
            if (selected) check.appendChild(jovi_dom_icon('check', true));
            tile.appendChild(check);
        }
        return tile;
    }

    function jovi_gallery_statTile(photos) {
        const tile = jovi_dom_node('div', `${CLS.TILE} ${CLS.TILE_STAT}`);
        const average = photos.reduce((sum, photo) => sum + photo.sharpness, 0) / photos.length;
        tile.append(
            jovi_dom_node('span', CLS.STAT_TITLE, 'Nitidez média'),
            jovi_dom_node('span', CLS.STAT_VALUE, jovi_text_percent(average))
        );
        const lastMs = jovi_metrics_lastCapture();
        if (lastMs !== null) {
            tile.append(
                jovi_dom_node('span', CLS.STAT_TITLE, 'Última captura'),
                jovi_dom_node('span', CLS.STAT_VALUE, `${lastMs} ms`)
            );
        }
        return tile;
    }

    function jovi_gallery_renderDock() {
        const shown = jovi_gallery_shown();
        const picked = jovi_gallery_selected();
        const lead = isSelectMode ? picked[0] : shown[0];

        dom.dock.classList.toggle(CLS.HIDDEN, shown.length === 0);
        dom.dockThumb.classList.toggle(CLS.HIDDEN, !lead);
        if (lead) dom.dockThumb.src = lead.data;

        if (!isSelectMode) {
            dom.dockTarget.textContent = 'Foto mais recente';
        } else if (picked.length === 0) {
            dom.dockTarget.textContent = 'Toque nas fotos';
        } else {
            dom.dockTarget.textContent = picked.length === 1 ? '1 selecionada' : `${picked.length} selecionadas`;
        }
        dom.dock.querySelectorAll(SELECTOR.SHARE_OPTION).forEach(button => {
            button.disabled = isSelectMode && picked.length === 0;
        });
    }

    function jovi_gallery_setSelectMode(on) {
        if (isSelectMode === on) return;
        isSelectMode = on;
        selectedPhotoIds.clear();
        jovi_gallery_render();
    }

    function jovi_gallery_onFilterClick(event) {
        const chip = event.target.closest('[data-filter]');
        if (!chip) return;
        galleryFilter = chip.dataset.filter || null;
        jovi_gallery_render();
        // The chips were rebuilt; focus goes back to the one just pressed.
        [...dom.filters.children].find(button => button.dataset.filter === chip.dataset.filter)?.focus();
    }

    function jovi_gallery_onTileClick(event) {
        const tile = event.target.closest('[data-id]');
        if (!tile) return;
        const photoId = Number(tile.dataset.id);

        if (!isSelectMode) {
            jovi_photo_open(photoId);
            return;
        }

        const selected = !selectedPhotoIds.has(photoId);
        if (selected) {
            selectedPhotoIds.add(photoId);
        } else {
            selectedPhotoIds.delete(photoId);
        }
        tile.classList.toggle(CLS.TILE_SELECTED, selected);
        tile.setAttribute('aria-pressed', String(selected));
        tile.querySelector(`.${CLS.TILE_CHECK}`).replaceChildren(...(selected ? [jovi_dom_icon('check', true)] : []));
        jovi_gallery_renderDock();
    }

    function jovi_gallery_tileFor(photoId) {
        return dom.grid.querySelector(`[data-id="${photoId}"]`);
    }

    /* ---- Photo -------------------------------------------------------------------- */

    function jovi_photo_current() {
        return jovi_gallery_photos().find(photo => photo.id === currentPhotoId) || null;
    }

    function jovi_photo_open(photoId) {
        const photos = jovi_gallery_photos();
        const index = photos.findIndex(photo => photo.id === photoId);
        if (index === -1) return;

        const photo = photos[index];
        const when = formatDate(photo.createdAt);
        const sharpness = jovi_text_percent(photo.sharpness);
        currentPhotoId = photo.id;

        dom.detailImage.src = photo.data;
        dom.detailImage.alt = `Foto de ${when}`;
        dom.detailDate.textContent = when;
        dom.detailPosition.textContent = `Foto ${index + 1} de ${photos.length}`;
        dom.detailSharpness.textContent = sharpness;
        dom.detailSharpnessBar.style.width = sharpness;
        dom.detailAura.textContent = photo.aura === null
            ? 'Sem registro'
            : `${photo.aura} K · ${jovi_aura_band(photo.aura).name}`;
        jovi_photo_renderTags(photo.tags);

        // Only the opened tile carries the shared-element name for the transition.
        dom.grid.querySelectorAll('img').forEach(image => {
            image.classList.toggle(CLS.TRANSITION_PHOTO, image.parentNode.dataset.id === String(photo.id));
        });
        showScreen(SCREENS.DETAIL);
    }

    function jovi_photo_close() {
        const photoId = currentPhotoId;
        jovi_gallery_render();
        showScreen(SCREENS.GALLERY, jovi_gallery_tileFor(photoId));
    }

    function jovi_photo_renderTags(tags) {
        dom.detailTags.replaceChildren(...tags.map(tag => {
            const chip = jovi_dom_node('span', CLS.TAG_CHIP, tag);
            const remove = jovi_dom_node('button', CLS.TAG_REMOVE);
            remove.type = 'button';
            remove.dataset.tag = tag;
            remove.setAttribute('aria-label', `Remover a tag ${tag}`);
            remove.appendChild(jovi_dom_icon('x', true));
            chip.appendChild(remove);
            return chip;
        }));
    }

    async function jovi_photo_setTag(tag, present) {
        const photo = jovi_photo_current();
        if (!photo) return;

        try {
            photo.tags = await jovi_db_changeTags(photo.id, tags => {
                const others = tags.filter(existing => existing !== tag);
                return present ? [...others, tag] : others;
            });
        } catch (error) {
            console.error('[JOVI Flow] Tag update failed:', error);
            jovi_status_show('Erro ao salvar a tag');
            return;
        }

        jovi_photo_renderTags(photo.tags);
        jovi_tag_renderPresets(photo.tags);
        jovi_status_show(present ? `Tag "${tag}" adicionada` : `Tag "${tag}" removida`);
    }

    function jovi_tag_renderPresets(tags) {
        dom.tagPresets.querySelectorAll(SELECTOR.TAG_PRESET).forEach(button => {
            button.setAttribute('aria-pressed', String(tags.includes(button.dataset.tag)));
        });
    }

    function jovi_tag_openSheet() {
        const photo = jovi_photo_current();
        if (!photo) return;
        jovi_tag_renderPresets(photo.tags);
        dom.tagInput.value = '';
        jovi_sheet_open(dom.sheetTag, dom.btnAddTag);
    }

    function jovi_tag_onPresetClick(event) {
        const button = event.target.closest(SELECTOR.TAG_PRESET);
        if (!button) return;
        jovi_photo_setTag(button.dataset.tag, button.getAttribute('aria-pressed') !== 'true');
    }

    function jovi_tag_onSubmit(event) {
        event.preventDefault();
        const tag = dom.tagInput.value.trim();
        if (!tag) return;
        dom.tagInput.value = '';

        if (jovi_photo_current()?.tags.includes(tag)) {
            jovi_status_show('Tag já adicionada');
            return;
        }
        jovi_photo_setTag(tag, true);
    }

    async function jovi_tag_onRemoveClick(event) {
        const button = event.target.closest(`.${CLS.TAG_REMOVE}`);
        if (!button) return;
        await jovi_photo_setTag(button.dataset.tag, false);
        // The chip that held focus is gone.
        dom.btnAddTag.focus();
    }

    /* ---- Delete with undo --------------------------------------------------------- */

    function jovi_delete_request() {
        if (currentPhotoId === null) return;

        // Only one photo waits on Desfazer; an earlier one is deleted for good now.
        jovi_delete_flush();
        pendingDelete = { id: currentPhotoId, timer: setTimeout(jovi_delete_flush, UNDO_MS) };
        selectedPhotoIds.delete(currentPhotoId);
        currentPhotoId = null;

        jovi_gallery_render();
        showScreen(SCREENS.GALLERY);
        jovi_status_show('Foto excluída', { label: 'Desfazer', run: jovi_delete_undo });
    }

    function jovi_delete_undo() {
        if (!pendingDelete) return;
        const photoId = pendingDelete.id;
        clearTimeout(pendingDelete.timer);
        pendingDelete = null;

        jovi_gallery_render();
        jovi_status_show('Foto restaurada');
        jovi_gallery_tileFor(photoId)?.focus();
    }

    async function jovi_delete_flush() {
        if (!pendingDelete) return;
        const photoId = pendingDelete.id;
        clearTimeout(pendingDelete.timer);
        pendingDelete = null;
        deletedPhotoIds.add(photoId);

        try {
            await jovi_db_deletePhoto(photoId);
        } catch (error) {
            console.error('[JOVI Flow] Delete failed:', error);
            deletedPhotoIds.delete(photoId);
            jovi_gallery_render();
            jovi_status_show('Erro ao excluir foto');
        }
    }

    /* ---- Sheets ------------------------------------------------------------------- */

    // A sheet adds one history entry, so the browser's Back closes it instead of leaving.
    function jovi_sheet_open(sheet, opener) {
        sheetOpener = opener;
        sheet.showModal();
        history.pushState({ sheet: sheet.id }, '');
        jovi_status_home();
    }

    function jovi_sheet_close(sheet) {
        if (sheet.open) sheet.close();
        jovi_sheet_afterClose();
    }

    // Runs right after a close this script asked for, and again from the dialog's own
    // `close` event (Esc, Back), so every step is safe to repeat.
    function jovi_sheet_afterClose() {
        jovi_status_home();
        if (sheetOpener) {
            sheetOpener.focus();
            sheetOpener = null;
        }
        if (history.state?.sheet && !sheetBackPending) {
            sheetBackPending = true;
            history.back();
        }
    }

    function jovi_sheet_onPopState() {
        if (sheetBackPending) {
            sheetBackPending = false;
            return;
        }
        document.querySelectorAll(SELECTOR.OPEN_SHEET).forEach(sheet => sheet.close());
    }

    function jovi_sheet_onBackdropClick(sheet, event) {
        if (event.target !== sheet) return;
        const box = sheet.getBoundingClientRect();
        const inside = event.clientX >= box.left && event.clientX <= box.right
            && event.clientY >= box.top && event.clientY <= box.bottom;
        if (!inside) jovi_sheet_close(sheet);
    }

    /* ---- Share ---------------------------------------------------------------------- */

    function jovi_share_openSheet() {
        const photo = jovi_photo_current();
        if (!photo) return;
        dom.sharePreview.src = photo.data;
        dom.shareWhen.textContent = formatDate(photo.createdAt);
        jovi_sheet_open(dom.sheetShare, dom.btnSharePhoto);
    }

    // What a share button acts on: the open photo, else the whole selection, else the
    // newest photo listed.
    function jovi_share_targets() {
        if (currentScreen === SCREENS.DETAIL) {
            const photo = jovi_photo_current();
            return photo ? [photo] : [];
        }
        if (isSelectMode) return jovi_gallery_selected();
        return jovi_gallery_shown().slice(0, 1);
    }

    async function shareTo(platform) {
        const photos = jovi_share_targets();
        if (photos.length === 0) {
            jovi_status_show('Nenhuma foto para compartilhar');
            return;
        }

        const many = photos.length > 1;
        let message;
        try {
            if (platform === PLATFORM.DOWNLOAD) {
                jovi_share_download(photos, 'jovi-flow');
                message = many ? `${photos.length} fotos baixadas` : 'Foto baixada';
            } else if (platform === PLATFORM.COPY) {
                message = await jovi_share_copy(photos);
            } else {
                const outcome = await jovi_share_native(photos);
                if (outcome === SHARE_OUTCOME.ABORTED) return;
                if (outcome === SHARE_OUTCOME.SHARED) {
                    message = many ? `${photos.length} fotos compartilhadas` : 'Foto compartilhada';
                } else if (platform === PLATFORM.WHATSAPP) {
                    window.open(WHATSAPP_URL, '_blank', 'noopener');
                    message = 'Abrindo o WhatsApp';
                } else {
                    jovi_share_download(photos, 'jovi-flow-instagram');
                    message = `${many ? `${photos.length} fotos baixadas` : 'Foto baixada'}. Abra o Instagram e escolha na galeria.`;
                }
            }
        } catch (error) {
            console.error('[JOVI Flow] Share failed:', error);
            jovi_status_show('Não foi possível compartilhar. Use Baixar.');
            return;
        }

        if (dom.sheetShare.open) jovi_sheet_close(dom.sheetShare);
        jovi_status_show(message);
    }

    function jovi_photo_file(photo) {
        const [head, body] = photo.data.split(',');
        const type = head.slice(head.indexOf(':') + 1, head.indexOf(';'));
        const bytes = Uint8Array.from(atob(body), char => char.charCodeAt(0));
        return new File([bytes], `jovi-flow-${photo.id}.jpg`, { type });
    }

    function jovi_photo_image(photo) {
        return new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error('Photo decoding failed'));
            image.src = photo.data;
        });
    }

    async function jovi_share_native(photos) {
        if (!navigator.share || !navigator.canShare) return SHARE_OUTCOME.UNAVAILABLE;

        const files = photos.map(jovi_photo_file);
        if (!navigator.canShare({ files })) return SHARE_OUTCOME.UNAVAILABLE;

        try {
            await navigator.share({ title: SHARE_TITLE, text: SHARE_TEXT, files });
            return SHARE_OUTCOME.SHARED;
        } catch (error) {
            if (error.name === 'AbortError') return SHARE_OUTCOME.ABORTED;
            console.warn('[JOVI Flow] Native share failed:', error);
            return SHARE_OUTCOME.UNAVAILABLE;
        }
    }

    function jovi_share_download(photos, prefix) {
        photos.forEach(photo => {
            const link = document.createElement('a');
            link.href = photo.data;
            link.download = `${prefix}-${photo.id}.jpg`;
            document.body.appendChild(link);
            link.click();
            link.remove();
        });
    }

    // The clipboard takes one image, so several photos are copied as one contact sheet.
    async function jovi_share_pngBlob(photos) {
        const images = await Promise.all(photos.map(jovi_photo_image));
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        if (images.length === 1) {
            canvas.width = images[0].naturalWidth;
            canvas.height = images[0].naturalHeight;
            ctx.drawImage(images[0], 0, 0);
        } else {
            const columns = Math.ceil(Math.sqrt(images.length));
            canvas.width = columns * CONTACT_SHEET_CELL;
            canvas.height = Math.ceil(images.length / columns) * CONTACT_SHEET_CELL;
            ctx.fillStyle = '#07090f';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            images.forEach((image, index) => {
                const side = Math.min(image.naturalWidth, image.naturalHeight);
                ctx.drawImage(
                    image,
                    (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side,
                    (index % columns) * CONTACT_SHEET_CELL, Math.floor(index / columns) * CONTACT_SHEET_CELL,
                    CONTACT_SHEET_CELL, CONTACT_SHEET_CELL
                );
            });
        }

        return new Promise((resolve, reject) => {
            canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))), 'image/png');
        });
    }

    async function jovi_share_copy(photos) {
        try {
            const blob = await jovi_share_pngBlob(photos);
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            return photos.length > 1 ? `${photos.length} fotos copiadas em uma imagem` : 'Imagem copiada';
        } catch (error) {
            if (photos.length > 1) throw error;
            console.warn('[JOVI Flow] Clipboard image copy failed, trying text:', error);
            await navigator.clipboard.writeText(photos[0].data);
            return 'Dados da imagem copiados';
        }
    }

    /* ---- Camera controls ------------------------------------------------------------ */

    async function switchCamera() {
        if (cameraMode === CAMERA_MODE.DEMO) {
            demoScene = (demoScene + 1) % DEMO_SCENES.length;
            // Only the scene on screen keeps its still layers: each is a frame-sized bitmap.
            demoStills.clear();
            jovi_demo_render(performance.now());
            jovi_camera_sampleLuma();
            jovi_status_show(`Cena demo: ${DEMO_SCENES[demoScene].name}`);
            return;
        }

        intendedFacing = intendedFacing === 'environment' ? 'user' : 'environment';
        await jovi_camera_acquire();
        if (cameraMode === CAMERA_MODE.LIVE) {
            jovi_status_show(`Câmera ${intendedFacing === 'user' ? 'frontal' : 'traseira'}`);
        }
    }

    function toggleFlash() {
        flashEnabled = !flashEnabled;
        dom.btnFlash.setAttribute('aria-pressed', String(flashEnabled));
        jovi_status_show(flashEnabled ? 'Flash ligado' : 'Flash desligado');
    }

    function triggerScreenFlash() {
        if (!flashEnabled) return;

        if (mediaStream) {
            const track = mediaStream.getVideoTracks()[0];
            if (track?.getCapabilities?.()?.torch) {
                const setTorch = on => track.applyConstraints({ advanced: [{ torch: on }] })
                    .catch(error => console.warn('[JOVI Flow] Torch not applied:', error));
                setTorch(true);
                setTimeout(() => setTorch(false), 150);
            }
        }

        dom.flash.classList.remove(CLS.HIDDEN);
        setTimeout(() => dom.flash.classList.add(CLS.HIDDEN), FLASH_MS);
    }

    function handleVisibilityChange() {
        if (document.hidden) {
            // The page may not come back, so a photo waiting on Desfazer is deleted now.
            jovi_delete_flush();
            stopCamera();
        } else if (currentScreen === SCREENS.CAMERA) {
            jovi_camera_resume();
        }
    }

    function formatDate(isoString) {
        return new Date(isoString).toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    return { init };
})();

document.addEventListener('DOMContentLoaded', JOVIFlow.init);
