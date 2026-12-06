'use strict';

/**
 * 小星专属主题 & 互动桌宠引擎 v1.0 (Antigravity Electron Main Process Hook)
 * - 7 套 3K/4K 透明小星形态（待机/思考/摸头开心/捧星庆祝/星空奶茶/软萌犯困/挥手迎宾）
 * - 自动感应 Antigravity 运行态（干活思考/完工庆祝/摸鱼喝奶茶/深夜犯困/归来迎宾）
 * - 分部位点击互动（摸头/戳身体/双击礼花）+ 自由拖拽换位 + 大小/清晰度实时滑块
 * - 预留透明动态循环视频槽（assets/pet/idle-live.webm），放进去自动免重启热加载
 * - 精准锚定常用聊天画布四角的金丝角饰与右上角星芒流苏
 */
(() => {
    if (globalThis.__XIAOXING_THEME_INSTALLED__) return;
    globalThis.__XIAOXING_THEME_INSTALLED__ = true;

    const fs = require('fs');
    const path = require('path');
    const crypto = require('crypto');
    const { pathToFileURL } = require('url');
    const { app, BrowserWindow, WebContentsView, webContents } = require('electron');

    let hubUtils = null;
    try {
        hubUtils = require('./utils');
    } catch {}

    const THEME_DIR = path.join(process.env.LOCALAPPDATA || app.getPath('userData'), 'Antigravity-Xiaoxing-Theme');
    const CSS_FILE = path.join(THEME_DIR, 'theme.css');
    const ASSETS_DIR = path.join(THEME_DIR, 'assets');
    const PET_DIR = path.join(ASSETS_DIR, 'pet');
    const SPLASH_DIR = path.join(THEME_DIR, 'splash');
    const SPLASH_HTML = path.join(SPLASH_DIR, 'index.html');
    const SPLASH_PREFS_FILE = path.join(THEME_DIR, 'splash-prefs.json');
    const LOCAL_ORIGIN_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i;
    const SPLASH_ACTION_ORIGIN = 'https://agy-loading.invalid';

    function readSplashPrefs() {
        const def = { splashEnabled: true, splashSound: true };
        try {
            if (fs.existsSync(SPLASH_PREFS_FILE)) {
                const raw = JSON.parse(fs.readFileSync(SPLASH_PREFS_FILE, 'utf8'));
                return {
                    splashEnabled: raw.splashEnabled !== false,
                    splashSound: raw.splashSound !== false,
                };
            }
        } catch {}
        return def;
    }

    function writeSplashPrefs(patch) {
        try {
            const cur = readSplashPrefs();
            const next = {
                splashEnabled: patch.splashEnabled !== undefined ? Boolean(patch.splashEnabled) : cur.splashEnabled,
                splashSound: patch.splashSound !== undefined ? Boolean(patch.splashSound) : cur.splashSound,
            };
            fs.writeFileSync(SPLASH_PREFS_FILE, JSON.stringify(next, null, 2), 'utf8');
            return next;
        } catch {}
        return readSplashPrefs();
    }

    // 电影级小星三幕启动大片遮罩（无痕接管 Antigravity 原生转圈加载页，也支持面板随时重播）
    const activeSplashByWin = new WeakMap();
    let origAttachLoadingOverlay = null;

    function attachXiaoxingSplashOverlay(win, foregroundColor, backgroundColor, options = {}) {
        const isReplay = Boolean(options && options.isReplay);
        const sp = readSplashPrefs();

        if ((!isReplay && !sp.splashEnabled) || !fs.existsSync(SPLASH_HTML) || typeof WebContentsView !== 'function') {
            if (!isReplay && typeof origAttachLoadingOverlay === 'function') {
                return origAttachLoadingOverlay(win, foregroundColor, backgroundColor, options);
            }
            return;
        }

        if (!win || win.isDestroyed?.()) return;

        // 若该窗口已有正在播的启动遮罩，先干净清理
        const prevCleanup = activeSplashByWin.get(win);
        if (typeof prevCleanup === 'function') {
            try { prevCleanup(); } catch {}
        }

        let view = null;
        try {
            view = new WebContentsView({
                webPreferences: {
                    nodeIntegration: false,
                    contextIsolation: true,
                },
            });
            try { view.setBackgroundColor('#00000000'); } catch {}
        } catch {
            if (!isReplay && typeof origAttachLoadingOverlay === 'function') {
                return origAttachLoadingOverlay(win, foregroundColor, backgroundColor, options);
            }
            return;
        }

        const token = crypto.randomBytes(16).toString('hex');
        const showControls = Boolean(options && options.customWindowControls) && !isReplay;
        const baseUrl = pathToFileURL(SPLASH_HTML).toString();
        const splashUrl = `${baseUrl}?token=${token}&sound=${sp.splashSound ? '1' : '0'}&controls=${showControls ? '1' : '0'}&replay=${isReplay ? '1' : '0'}`;

        view.webContents.setWindowOpenHandler?.(() => ({ action: 'deny' }));

        let cleanedUp = false;
        let readyTimer = null;
        let hardTimeout = null;
        const hubContents = (hubUtils && typeof hubUtils.getHubWebContents === 'function'
            ? hubUtils.getHubWebContents(win)
            : null) || win.webContents;

        const updateBounds = () => {
            if (cleanedUp || win.isDestroyed?.() || view.webContents?.isDestroyed?.()) return;
            try {
                const [width, height] = win.getContentSize();
                view.setBounds({ x: 0, y: 0, width, height });
            } catch {}
        };

        const cleanupOverlay = () => {
            if (cleanedUp) return;
            cleanedUp = true;
            clearTimeout(readyTimer);
            clearTimeout(hardTimeout);
            activeSplashByWin.delete(win);
            try { view.webContents.off?.('will-navigate', onWillNavigate); } catch {}
            try {
                if (!win.isDestroyed?.()) {
                    win.contentView?.removeChildView?.(view);
                }
            } catch {}
            try {
                if (!win.isDestroyed?.()) {
                    win.off?.('resize', updateBounds);
                }
            } catch {}
            try {
                if (!view.webContents?.isDestroyed?.()) {
                    view.webContents.close?.();
                }
            } catch {}
        };

        const onWillNavigate = (event, legacyUrl) => {
            const targetUrl = (event && event.url) || legacyUrl || '';
            if (targetUrl.startsWith(baseUrl)) return;
            event.preventDefault();
            let parsed = null;
            try { parsed = new URL(targetUrl); } catch { return; }
            if (parsed.origin !== SPLASH_ACTION_ORIGIN || parsed.searchParams.get('token') !== token) return;
            const act = parsed.pathname.replace(/^\//, '');
            if (act === 'done') {
                cleanupOverlay();
            } else if (!win.isDestroyed?.()) {
                if (act === 'minimize') win.minimize();
                else if (act === 'maximize') {
                    if (win.isMaximized()) win.unmaximize();
                    else win.maximize();
                } else if (act === 'close') win.close();
            }
        };

        view.webContents.on?.('will-navigate', onWillNavigate);
        activeSplashByWin.set(win, cleanupOverlay);

        try {
            win.contentView.addChildView(view);
            updateBounds();
            win.on('resize', updateBounds);
            void view.webContents.loadURL(splashUrl);
        } catch {
            cleanupOverlay();
            if (!isReplay && typeof origAttachLoadingOverlay === 'function') {
                return origAttachLoadingOverlay(win, foregroundColor, backgroundColor, options);
            }
            return;
        }

        const notifySplashHostReady = () => {
            if (cleanedUp || view.webContents?.isDestroyed?.()) return;
            Promise.resolve(
                view.webContents.executeJavaScript('window.__XL_SPLASH_HOST_READY__ && window.__XL_SPLASH_HOST_READY__();', false)
            ).catch(() => {});
        };

        if (!isReplay && hubContents) {
            const onHubLoaded = () => {
                // 留 650ms 缓冲让 React 挂载完主界面，彻底盖死原版白屏和转圈
                readyTimer = setTimeout(notifySplashHostReady, 650);
            };
            hubContents.once('did-finish-load', onHubLoaded);
            win.once?.('closed', () => {
                hubContents.off?.('did-finish-load', onHubLoaded);
                cleanupOverlay();
            });
        } else {
            win.once?.('closed', cleanupOverlay);
        }

        // 安全硬兜底：绝不因任何异常锁死窗口
        hardTimeout = setTimeout(() => {
            if (!cleanedUp) cleanupOverlay();
        }, isReplay ? 8000 : 14000);
    }

    try {
        const loadingOverlayMod = require('./loadingOverlay');
        if (loadingOverlayMod && typeof loadingOverlayMod.attachLoadingOverlay === 'function') {
            origAttachLoadingOverlay = loadingOverlayMod.attachLoadingOverlay;
            loadingOverlayMod.attachLoadingOverlay = attachXiaoxingSplashOverlay;
        }
    } catch {}

    function readDataUri(fullPath, mime) {
        try {
            if (fs.existsSync(fullPath)) {
                return `data:${mime};base64,${fs.readFileSync(fullPath).toString('base64')}`;
            }
        } catch {}
        return null;
    }

    function loadAssetsDataUris() {
        const out = {
            peeker: readDataUri(path.join(ASSETS_DIR, 'chibi-peeker.png'), 'image/png'),
            peekerHappy: readDataUri(path.join(ASSETS_DIR, 'chibi-peeker-happy.png'), 'image/png'),
            pendant: readDataUri(path.join(ASSETS_DIR, 'star-pendant.png'), 'image/png'),
            filigree: readDataUri(path.join(ASSETS_DIR, 'corner-filigree.png'), 'image/png'),
            emblem: readDataUri(path.join(ASSETS_DIR, 'emblem-crest.png'), 'image/png'),
            sparkle: readDataUri(path.join(ASSETS_DIR, 'star-sparkle.png'), 'image/png'),
            poses: {},
            liveVideos: {},
        };
        const poseKeys = ['idle', 'thinking', 'happy', 'magic', 'coffee', 'sleepy', 'greet'];
        for (const k of poseKeys) {
            const webp = readDataUri(path.join(PET_DIR, `${k}.webp`), 'image/webp');
            const png = webp || readDataUri(path.join(PET_DIR, `${k}.png`), 'image/png');
            if (png) out.poses[k] = png;
            const webm = readDataUri(path.join(PET_DIR, `${k}-live.webm`), 'video/webm');
            if (webm) out.liveVideos[k] = webm;
        }
        if (!out.poses.idle) {
            out.poses.idle = readDataUri(path.join(ASSETS_DIR, 'xiaoxing-cutout.png'), 'image/png');
        }
        return out;
    }

    function readThemeCss() {
        try {
            if (fs.existsSync(CSS_FILE)) {
                return fs.readFileSync(CSS_FILE, 'utf8');
            }
        } catch {}
        return '';
    }

    function rendererThemeRuntime(payload) {
        try {
            const CSS_ID = 'xl-theme-style';
            const STAGE_ID = 'xl-stage';
            const PET_WRAP_ID = 'xl-pet-wrap';
            const DOCK_HOST_ID = 'xl-dock-host';
            const STORAGE_KEY = 'xiaoxing_theme_prefs_v1';

            const DEFAULT_PREFS = {
                enabled: true,
                palette: 'cream',      // 'cream' (晨星暖雾) | 'lavender' (雾紫星云) | 'sky' (晴空星露)
                intensity: 'rich',     // 'soft' | 'rich' | 'vivid'
                petAlpha: 88,          // 20..100 桌宠清晰度
                petScale: 100,         // 55..135 桌宠大小百分比
                petInteractive: true,  // 点击/拖拽桌宠开关
                petPoseLock: 'auto',   // 'auto' | 'idle' | 'thinking' | 'happy' | 'magic' | 'coffee' | 'sleepy' | 'greet'
                petLiveVideo: true,    // 60fps 透明动态循环
                petPos: null,          // { left, top } 自定义拖拽位置，null 表示默认右下角
                peekerPos: null,       // { left, top } Q 版小星自定义拖拽位置，null 表示默认输入框顶边左侧
                splashEnabled: true,   // 启动大片开关
                splashSound: true,     // 启动星光音效开关
                userTitle: '老大',     // 小星对你的自定义称呼
                showPeeker: true,
                showPendant: true,
                showFiligree: true,
                showStandee: true,
                showSparkles: true,
            };

            const PEEKER_LINES = [
                '{name}今天也在认真创作呀 ✦',
                '摸头收到，小星能量补满啦 ✦',
                '累了记得喝口水，小星一直都在',
                '新灵感随时丢给我，我稳稳接住',
                '星芒就位，陪{name}打磨下一件作品 ✦',
            ];

            const PET_DIALOGUES = {
                headPat: [
                    '{name}摸头收到啦，小星心情瞬间满格 ✦',
                    '嘿嘿，再多夸我两句我干活更利落哦',
                    '猫耳可不能随便给别人摸，{name}例外 ✦',
                    '嗯～有{name}在身边，星光都亮了一度',
                ],
                poke: [
                    '{name}喊我啦？有什么新点子尽管吩咐 ✦',
                    '给你变一颗刚出炉的幻彩星芒，灵感加满！',
                    '这杯星空奶茶分{name}一半，歇口气再继续呀',
                    '小星随时待命，今天打算做什么大作？',
                ],
                celebrate: [
                    '✦ 星芒礼花绽放！这一步圆满搞定啦，{name} ✦',
                    '大功告成～快看看成品合不合{name}心意 ✦',
                ],
                thinking: [
                    '小星正在认真梳理思路，稍等我一下哦 ✦',
                    '收到任务，星芒运算全速运转中…',
                ],
                coffee: [
                    '{name}忙完了吗？我先偷喝一口星空奶茶等你～',
                ],
                sleepy: [
                    '呼…稍微有点犯困了，不过{name}不睡我也陪着',
                ],
                greet: [
                    '欢迎回来，{name}！小星今天也准时在线 ✦',
                ],
            };

            const POSE_LABELS = [
                { key: 'auto',     label: '自动' },
                { key: 'idle',     label: '待机' },
                { key: 'thinking', label: '思考' },
                { key: 'happy',    label: '开心' },
                { key: 'magic',    label: '献星' },
                { key: 'coffee',   label: '奶茶' },
                { key: 'sleepy',   label: '犯困' },
                { key: 'greet',    label: '迎宾' },
            ];

            function loadPrefs() {
                try {
                    const raw = localStorage.getItem(STORAGE_KEY);
                    if (raw) return Object.assign({}, DEFAULT_PREFS, JSON.parse(raw));
                } catch {}
                return Object.assign({}, DEFAULT_PREFS);
            }

            function savePrefs(p) {
                try {
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
                } catch {}
            }

            let prefs = loadPrefs();
            if (payload.splashPrefs) {
                prefs.splashEnabled = payload.splashPrefs.splashEnabled !== false;
                prefs.splashSound = payload.splashPrefs.splashSound !== false;
            }
            let currentAssets = payload.assets || {};

            function sendHostCmd(obj) {
                try {
                    console.debug('__XL_CMD__:' + JSON.stringify(obj));
                } catch {}
            }

            // 1. 注入/更新样式表
            let styleEl = document.getElementById(CSS_ID);
            if (!styleEl) {
                styleEl = document.createElement('style');
                styleEl.id = CSS_ID;
                (document.head || document.documentElement).appendChild(styleEl);
            }
            styleEl.textContent = payload.css || '';

            if (window.__XIAOXING_RENDERER_API__) {
                window.__XIAOXING_RENDERER_API__.updateAssets(currentAssets);
                window.__XIAOXING_RENDERER_API__.apply();
                return;
            }

            let peekerHappyTimer = null;
            let peekerLineIdx = 0;
            let isPeekerHappy = false;
            let isPeekerDragging = false;

            // 桌宠状态机变量
            let currentPose = 'greet';
            let overridePose = null;
            let overrideTimer = null;
            let petBubbleTimer = null;
            let lastActivityAt = Date.now();
            let wasGenerating = false;
            let dialogueSeq = 0;

            function formatCallText(tpl) {
                const name = (prefs.userTitle && String(prefs.userTitle).trim()) || '老大';
                return String(tpl || '').replace(/\{name\}/g, name);
            }

            function pickLine(list) {
                if (!list || !list.length) return '';
                const s = list[dialogueSeq % list.length];
                dialogueSeq += 1;
                return formatCallText(s);
            }

            function resolvePalette() {
                if (prefs.palette === 'lavender' || prefs.palette === 'sky' || prefs.palette === 'cream') {
                    return prefs.palette;
                }
                return 'cream';
            }

            // 消除输入框上方 Antigravity 原生纯白渐隐横带
            function cleanComposerWhiteFade() {
                const boxes = document.querySelectorAll('[data-testid="agent-input-box"]');
                for (const box of boxes) {
                    const br = box.getBoundingClientRect();
                    if (br.width < 160 || br.height < 30) continue;
                    // 往上检查 4 层容器及其子节点里横跨在输入框上方/背后的纯白条或白色渐变条
                    let cur = box.parentElement;
                    for (let depth = 0; depth < 5 && cur && cur !== document.body; depth++) {
                        const candidates = [cur, ...Array.from(cur.children)];
                        for (const el of candidates) {
                            if (el === box) continue;
                            if (el.closest('[data-testid="agent-input-box"]')) continue;
                            const r = el.getBoundingClientRect();
                            if (r.width < br.width * 0.65 || r.height > 260) continue;
                            // 位于输入框附近（底部区域）
                            if (r.bottom < br.top - 90 || r.top > br.bottom + 40) continue;
                            const cs = getComputedStyle(el);
                            const bgImg = cs.backgroundImage || '';
                            const bgCol = cs.backgroundColor || '';
                            const isFadeGrad = /gradient/i.test(bgImg);
                            const m = bgCol.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,/\s]+([\d.]+))?\)/);
                            const isSolidLight = m && Number(m[1]) > 238 && Number(m[2]) > 238 && Number(m[3]) > 238 && (m[4] === undefined || Number(m[4]) > 0.15);
                            if (isFadeGrad || isSolidLight) {
                                el.setAttribute('data-xl-fade-fix', 'true');
                            }
                        }
                        cur = cur.parentElement;
                    }
                }
            }

            function isAgentGenerating() {
                const cancelBtn = document.querySelector('[data-testid="input-cancel-button"]');
                if (cancelBtn) {
                    const r = cancelBtn.getBoundingClientRect();
                    if (r.width > 0 && r.height > 0) return true;
                }
                return false;
            }

            function spawnStarBurst(container, count, bxPct, byPct, radius) {
                const n = count || 6;
                const rad = radius || 75;
                for (let i = 0; i < n; i++) {
                    const angle = (-Math.PI * 0.92) + (Math.PI * 0.84) * (i / Math.max(1, n - 1)) + (Math.random() - 0.5) * 0.25;
                    const dist = rad * (0.65 + Math.random() * 0.55);
                    const tx = Math.round(Math.cos(angle) * dist);
                    const ty = Math.round(Math.sin(angle) * dist - 14);
                    const sz = Math.round(18 + Math.random() * 14);
                    const rot = Math.round((Math.random() - 0.5) * 140);
                    const st = document.createElement(currentAssets.sparkle ? 'img' : 'span');
                    st.className = 'xl-burst-star';
                    if (currentAssets.sparkle) {
                        st.src = currentAssets.sparkle;
                        st.alt = '';
                    } else {
                        st.textContent = '✦';
                        st.style.color = '#e8c67d';
                    }
                    st.style.cssText = `--bx:${bxPct}%;--by:${byPct}%;--tx:${tx}px;--ty:${ty}px;--bs:${sz}px;--rot:${rot}deg;`;
                    container.appendChild(st);
                    setTimeout(() => st.remove(), 950);
                }
            }

            function showPetBubble(text, ms) {
                const bubble = document.getElementById('xl-pet-bubble');
                if (!bubble || !text) return;
                bubble.textContent = text;
                bubble.classList.add('show');
                clearTimeout(petBubbleTimer);
                petBubbleTimer = setTimeout(() => {
                    bubble.classList.remove('show');
                }, ms || 3200);
            }

            function triggerPetBoing() {
                const wrap = document.getElementById(PET_WRAP_ID);
                if (!wrap) return;
                wrap.classList.remove('is-boing');
                void wrap.offsetWidth;
                wrap.classList.add('is-boing');
                setTimeout(() => wrap.classList.remove('is-boing'), 660);
            }

            function setTemporaryPetPose(pose, durationMs, bubbleText, burstCount, burstY) {
                overridePose = pose;
                clearTimeout(overrideTimer);
                applyPetVisual();
                triggerPetBoing();
                const body = document.getElementById('xl-pet-body');
                if (body && burstCount) {
                    spawnStarBurst(body, burstCount, 50, burstY || 24, 92);
                }
                if (bubbleText) showPetBubble(bubbleText, Math.min(durationMs || 3600, 4200));
                if (durationMs && durationMs > 0) {
                    overrideTimer = setTimeout(() => {
                        overridePose = null;
                        applyPetVisual();
                    }, durationMs);
                }
            }

            function resolveDesiredPose() {
                if (prefs.petPoseLock && prefs.petPoseLock !== 'auto') {
                    return prefs.petPoseLock;
                }
                if (overridePose) return overridePose;
                if (isAgentGenerating()) return 'thinking';
                const idleSec = (Date.now() - lastActivityAt) / 1000;
                const hr = new Date().getHours();
                if (idleSec >= 360 || (idleSec >= 180 && (hr >= 23 || hr < 6))) return 'sleepy';
                if (idleSec >= 140) return 'coffee';
                return 'idle';
            }

            function applyPetVisual() {
                const wrap = document.getElementById(PET_WRAP_ID);
                const img = document.getElementById('xl-pet-img');
                const vid = document.getElementById('xl-pet-video');
                if (!wrap || !img) return;

                const pose = resolveDesiredPose();
                currentPose = pose;
                wrap.setAttribute('data-pose', pose);
                wrap.setAttribute('data-interactive', prefs.petInteractive ? 'true' : 'false');

                const liveMap = currentAssets.liveVideos || {};
                const liveSrc = prefs.petLiveVideo ? liveMap[pose] : null;
                const hasLive = Boolean(liveSrc);
                wrap.setAttribute('data-live-active', hasLive ? 'true' : 'false');
                if (vid && hasLive) {
                    if (vid.getAttribute('data-pose-src') !== pose || vid.src !== liveSrc) {
                        vid.setAttribute('data-pose-src', pose);
                        vid.src = liveSrc;
                        vid.play().catch(() => {});
                    }
                } else if (vid && !hasLive && !vid.paused) {
                    try { vid.pause(); } catch {}
                }

                const poses = currentAssets.poses || {};
                const src = poses[pose] || poses.idle;
                if (src && img.src !== src) {
                    img.src = src;
                }

                const body = document.getElementById('xl-pet-body');
                if (body) {
                    const alphaVal = Math.max(0.15, Math.min(1, (prefs.petAlpha ?? 88) / 100));
                    const scaleVal = Math.max(0.55, Math.min(1.35, (prefs.petScale ?? 100) / 100));
                    body.style.setProperty('--xl-pet-alpha', String(alphaVal));
                    body.style.setProperty('--xl-pet-scale', String(scaleVal));
                }

                // 恢复/应用自定义拖拽位置
                if (prefs.petPos && typeof prefs.petPos.left === 'number' && typeof prefs.petPos.top === 'number') {
                    const maxL = Math.max(20, window.innerWidth - 180);
                    const maxT = Math.max(40, window.innerHeight - 200);
                    wrap.style.left = `${Math.min(maxL, Math.max(8, prefs.petPos.left))}px`;
                    wrap.style.top = `${Math.min(maxT, Math.max(40, prefs.petPos.top))}px`;
                    wrap.style.right = 'auto';
                    wrap.style.bottom = 'auto';
                } else {
                    wrap.style.left = 'auto';
                    wrap.style.top = 'auto';
                    wrap.style.right = '12px';
                    wrap.style.bottom = '4px';
                }

                // 更新悬停快捷动作栏高亮
                const bar = document.getElementById('xl-pet-bar');
                if (bar) {
                    const activeKey = prefs.petPoseLock || 'auto';
                    bar.querySelectorAll('button').forEach((b) => {
                        b.classList.toggle('active', b.getAttribute('data-pose') === activeKey);
                    });
                }
            }

            function triggerPeekerReaction() {
                const wrap = document.getElementById('xl-peeker-wrap');
                const img = document.getElementById('xl-chibi-peeker');
                const bubble = document.getElementById('xl-peeker-bubble');
                if (!wrap || !img || !bubble) return;

                isPeekerHappy = true;
                if (currentAssets.peekerHappy) img.src = currentAssets.peekerHappy;

                wrap.classList.remove('is-happy');
                void wrap.offsetWidth;
                wrap.classList.add('is-happy');

                bubble.textContent = formatCallText(PEEKER_LINES[peekerLineIdx % PEEKER_LINES.length]);
                peekerLineIdx += 1;
                bubble.classList.add('show');
                spawnStarBurst(wrap, 6, 50, 32, 68);

                clearTimeout(peekerHappyTimer);
                peekerHappyTimer = setTimeout(() => {
                    isPeekerHappy = false;
                    wrap.classList.remove('is-happy');
                    bubble.classList.remove('show');
                    if (currentAssets.peeker) img.src = currentAssets.peeker;
                }, 2600);
            }

            // 2. 创建氛围挂件、精准边框与小星桌宠舞台
            function ensureStage() {
                let stage = document.getElementById(STAGE_ID);
                if (stage) return stage;

                stage = document.createElement('div');
                stage.id = STAGE_ID;
                stage.setAttribute('aria-hidden', 'true');

                const sparkles = document.createElement('div');
                sparkles.id = 'xl-sparkles';
                const starSpecs = [
                    { x: '23%', y: '13%', s: 32, d: '5.4s', delay: '0.1s' },
                    { x: '34%', y: '26%', s: 20, d: '6.8s', delay: '1.3s' },
                    { x: '52%', y: '9%',  s: 26, d: '5.8s', delay: '2.0s' },
                    { x: '70%', y: '17%', s: 36, d: '6.2s', delay: '0.6s' },
                    { x: '84%', y: '29%', s: 28, d: '5.6s', delay: '2.5s' },
                    { x: '91%', y: '44%', s: 22, d: '6.4s', delay: '1.1s' },
                    { x: '25%', y: '56%', s: 24, d: '7.0s', delay: '1.8s' },
                    { x: '31%', y: '78%', s: 30, d: '5.9s', delay: '0.9s' },
                    { x: '66%', y: '62%', s: 24, d: '6.6s', delay: '2.2s' },
                    { x: '78%', y: '54%', s: 38, d: '5.2s', delay: '0.3s' },
                    { x: '88%', y: '72%', s: 26, d: '6.0s', delay: '1.6s' },
                    { x: '16%', y: '38%', s: 22, d: '7.2s', delay: '0.5s' },
                    { x: '61%', y: '84%', s: 28, d: '6.3s', delay: '2.8s' },
                    { x: '44%', y: '16%', s: 18, d: '5.5s', delay: '1.4s' },
                ];
                for (const st of starSpecs) {
                    const el = document.createElement('img');
                    el.className = 'xl-star';
                    el.alt = '';
                    el.style.cssText = `--x:${st.x};--y:${st.y};--s:${st.s}px;--d:${st.d};--delay:${st.delay};`;
                    sparkles.appendChild(el);
                }
                stage.appendChild(sparkles);

                const pendant = document.createElement('img');
                pendant.id = 'xl-pendant';
                pendant.alt = '';
                stage.appendChild(pendant);

                const filTL = document.createElement('img');
                filTL.id = 'xl-filigree-tl';
                filTL.alt = '';
                stage.appendChild(filTL);

                const filBL = document.createElement('img');
                filBL.id = 'xl-filigree-bl';
                filBL.alt = '';
                stage.appendChild(filBL);

                // 可互动小星桌宠主容器
                const petWrap = document.createElement('div');
                petWrap.id = PET_WRAP_ID;

                const petBody = document.createElement('div');
                petBody.id = 'xl-pet-body';
                petBody.title = '点头部摸头 / 点身体互动 / 双击放星芒礼花 / 按住可拖拽位置';

                const petBubble = document.createElement('div');
                petBubble.id = 'xl-pet-bubble';

                const petImg = document.createElement('img');
                petImg.id = 'xl-pet-img';
                petImg.alt = '小星桌宠';

                const petVid = document.createElement('video');
                petVid.id = 'xl-pet-video';
                petVid.autoplay = true;
                petVid.loop = true;
                petVid.muted = true;
                petVid.playsInline = true;

                // 悬停迷你换姿快捷条
                const petBar = document.createElement('div');
                petBar.id = 'xl-pet-bar';
                for (const item of POSE_LABELS) {
                    const btn = document.createElement('button');
                    btn.textContent = item.label;
                    btn.setAttribute('data-pose', item.key);
                    btn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        prefs.petPoseLock = item.key;
                        overridePose = null;
                        savePrefs(prefs);
                        applyPetVisual();
                        syncDockUi();
                        if (item.key !== 'auto') {
                            triggerPetBoing();
                            showPetBubble(`已切换为「${item.label}」形态 ✦`, 2200);
                        } else {
                            showPetBubble('已恢复自动感应状态 ✦', 2200);
                        }
                    });
                    petBar.appendChild(btn);
                }

                petBody.appendChild(petBubble);
                petBody.appendChild(petImg);
                petBody.appendChild(petVid);
                petWrap.appendChild(petBody);
                petWrap.appendChild(petBar);

                // 拖拽 + 分部位点击 + 双击交互逻辑
                let dragState = null;
                let clickTimer = null;
                let pokeCycleIdx = 0;

                petBody.addEventListener('mousedown', (e) => {
                    if (e.button !== 0 || !prefs.petInteractive) return;
                    const rect = petWrap.getBoundingClientRect();
                    dragState = {
                        startX: e.clientX,
                        startY: e.clientY,
                        origLeft: rect.left,
                        origTop: rect.top,
                        moved: false,
                    };
                    e.preventDefault();
                });

                window.addEventListener('mousemove', (e) => {
                    if (!dragState) return;
                    const dx = e.clientX - dragState.startX;
                    const dy = e.clientY - dragState.startY;
                    if (!dragState.moved && Math.hypot(dx, dy) > 6) {
                        dragState.moved = true;
                        petWrap.classList.add('is-dragging');
                    }
                    if (dragState.moved) {
                        const nl = Math.max(6, Math.min(window.innerWidth - 140, Math.round(dragState.origLeft + dx)));
                        const nt = Math.max(40, Math.min(window.innerHeight - 160, Math.round(dragState.origTop + dy)));
                        petWrap.style.left = `${nl}px`;
                        petWrap.style.top = `${nt}px`;
                        petWrap.style.right = 'auto';
                        petWrap.style.bottom = 'auto';
                    }
                });

                window.addEventListener('mouseup', (e) => {
                    if (!dragState) return;
                    const st = dragState;
                    dragState = null;
                    petWrap.classList.remove('is-dragging');
                    lastActivityAt = Date.now();

                    if (st.moved) {
                        const r = petWrap.getBoundingClientRect();
                        prefs.petPos = { left: Math.round(r.left), top: Math.round(r.top) };
                        savePrefs(prefs);
                        return;
                    }

                    // 区分单击 vs 双击
                    if (clickTimer) {
                        clearTimeout(clickTimer);
                        clickTimer = null;
                        // 双击：星芒礼花大惊喜
                        setTemporaryPetPose('magic', 4200, pickLine(PET_DIALOGUES.celebrate), 12, 34);
                        return;
                    }

                    const bodyRect = petBody.getBoundingClientRect();
                    const relY = (e.clientY - bodyRect.top) / Math.max(1, bodyRect.height);
                    clickTimer = setTimeout(() => {
                        clickTimer = null;
                        if (relY < 0.36) {
                            // 摸头互动！
                            setTemporaryPetPose('happy', 3800, pickLine(PET_DIALOGUES.headPat), 8, 18);
                        } else {
                            // 戳身体轮换展示不同动作
                            const seq = ['magic', 'coffee', 'greet', 'thinking'];
                            const nextPose = seq[pokeCycleIdx % seq.length];
                            pokeCycleIdx += 1;
                            setTemporaryPetPose(nextPose, 3800, pickLine(PET_DIALOGUES.poke), 6, 44);
                        }
                    }, 220);
                });

                // 聊天输入框趴边 Q 版小星（默认靠左避开提交按钮，支持自由拖拽换位）
                const peekerWrap = document.createElement('div');
                peekerWrap.id = 'xl-peeker-wrap';
                const bubble = document.createElement('div');
                bubble.id = 'xl-peeker-bubble';
                const peeker = document.createElement('img');
                peeker.id = 'xl-chibi-peeker';
                peeker.alt = '点一下和小星互动 · 按住可拖动位置';
                peeker.title = '点一下和小星互动 · 按住可自由拖动换位 ✦';

                let peekerDrag = null;
                peeker.addEventListener('mousedown', (e) => {
                    if (e.button !== 0) return;
                    const rect = peekerWrap.getBoundingClientRect();
                    peekerDrag = {
                        startX: e.clientX,
                        startY: e.clientY,
                        origLeft: rect.left,
                        origTop: rect.top,
                        moved: false,
                    };
                    e.preventDefault();
                    e.stopPropagation();
                });

                window.addEventListener('mousemove', (e) => {
                    if (!peekerDrag) return;
                    const dx = e.clientX - peekerDrag.startX;
                    const dy = e.clientY - peekerDrag.startY;
                    if (!peekerDrag.moved && Math.hypot(dx, dy) > 6) {
                        peekerDrag.moved = true;
                        isPeekerDragging = true;
                        peekerWrap.classList.add('is-dragging');
                    }
                    if (peekerDrag.moved) {
                        const pw = peekerWrap.offsetWidth || 92;
                        const ph = peekerWrap.offsetHeight || 86;
                        const nl = Math.max(8, Math.min(window.innerWidth - pw - 8, Math.round(peekerDrag.origLeft + dx)));
                        const nt = Math.max(40, Math.min(window.innerHeight - ph - 8, Math.round(peekerDrag.origTop + dy)));
                        peekerWrap.style.left = `${nl}px`;
                        peekerWrap.style.top = `${nt}px`;
                        peekerWrap.setAttribute('data-bubble-side', nl > window.innerWidth * 0.62 ? 'right' : 'left');
                    }
                });

                window.addEventListener('mouseup', () => {
                    if (!peekerDrag) return;
                    const st = peekerDrag;
                    peekerDrag = null;
                    isPeekerDragging = false;
                    peekerWrap.classList.remove('is-dragging');
                    if (st.moved) {
                        const r = peekerWrap.getBoundingClientRect();
                        prefs.peekerPos = { left: Math.round(r.left), top: Math.round(r.top) };
                        savePrefs(prefs);
                    } else {
                        triggerPeekerReaction();
                    }
                });

                peekerWrap.appendChild(bubble);
                peekerWrap.appendChild(peeker);

                document.body.appendChild(stage);
                document.body.appendChild(petWrap);
                document.body.appendChild(peekerWrap);
                syncAssetSources();

                // 开场欢迎挥手 4.5 秒
                setTimeout(() => {
                    if (prefs.enabled && prefs.showStandee && prefs.petPoseLock === 'auto') {
                        setTemporaryPetPose('greet', 4500, pickLine(PET_DIALOGUES.greet), 6, 22);
                    }
                }, 900);

                return stage;
            }

            function syncAssetSources() {
                const map = [
                    ['xl-pendant', currentAssets.pendant],
                    ['xl-filigree-tl', currentAssets.filigree],
                    ['xl-filigree-bl', currentAssets.filigree],
                ];
                for (const [id, src] of map) {
                    const img = document.getElementById(id);
                    if (img && src && img.src !== src) img.src = src;
                }
                const peeker = document.getElementById('xl-chibi-peeker');
                if (peeker) {
                    const targetSrc = isPeekerHappy && currentAssets.peekerHappy
                        ? currentAssets.peekerHappy
                        : currentAssets.peeker;
                    if (targetSrc && peeker.src !== targetSrc) peeker.src = targetSrc;
                }
                if (currentAssets.sparkle) {
                    document.querySelectorAll('#xl-sparkles .xl-star').forEach((img) => {
                        if (img.src !== currentAssets.sparkle) img.src = currentAssets.sparkle;
                    });
                }
                applyPetVisual();
            }

            // 3. 精准锚定常用聊天画布四角的金丝角饰与右上角星芒流苏
            function positionFrameOrnaments(fallbackLeft) {
                const vw = window.innerWidth;
                const vh = window.innerHeight;
                let rect = null;

                const conv = document.querySelector('[data-testid="conversation-view"]');
                if (conv) {
                    const r = conv.getBoundingClientRect();
                    if (r.width > 300 && r.height > 260) rect = r;
                }
                if (!rect) {
                    const box = document.querySelector('[data-testid="agent-input-box"]');
                    let p = box && box.parentElement;
                    while (p && p !== document.body) {
                        const r = p.getBoundingClientRect();
                        if (r.width > vw * 0.45 && r.height > vh * 0.65) rect = r;
                        p = p.parentElement;
                    }
                }

                const rootStyle = document.documentElement.style;
                if (rect) {
                    const fLeft = Math.max(8, Math.round(rect.left) + 6);
                    const fTop = Math.max(48, Math.round(rect.top) + 6);
                    const fBottom = Math.max(10, Math.round(vh - rect.bottom) + 10);
                    const pRight = Math.max(10, Math.round(vw - rect.right) + 10);
                    const pTop = Math.max(52, Math.round(rect.top) + 6);
                    rootStyle.setProperty('--xl-frame-left', `${fLeft}px`);
                    rootStyle.setProperty('--xl-frame-top', `${fTop}px`);
                    rootStyle.setProperty('--xl-frame-bottom', `${fBottom}px`);
                    rootStyle.setProperty('--xl-pendant-right', `${pRight}px`);
                    rootStyle.setProperty('--xl-pendant-top', `${pTop}px`);
                } else {
                    const fLeft = typeof fallbackLeft === 'number' ? fallbackLeft : 14;
                    rootStyle.setProperty('--xl-frame-left', `${fLeft}px`);
                    rootStyle.setProperty('--xl-frame-top', '54px');
                    rootStyle.setProperty('--xl-frame-bottom', '12px');
                    rootStyle.setProperty('--xl-pendant-right', '10px');
                    rootStyle.setProperty('--xl-pendant-top', '56px');
                }
            }

            // 4. 智能识别宿主布局区域
            function tagLayoutRegions() {
                const vw = window.innerWidth;
                const vh = window.innerHeight;
                if (vw < 200 || vh < 200) return;

                let sidebarRight = 0;
                const candidates = document.querySelectorAll('#root > div, #root > div > div, aside, nav, main');
                for (const el of candidates) {
                    if (el.id === STAGE_ID || el.id === DOCK_HOST_ID || el.id === 'xl-peeker-wrap' || el.id === PET_WRAP_ID) continue;
                    if (el.closest('#' + DOCK_HOST_ID) || el.closest('#ag-ctx-card-portal')) continue;
                    const rect = el.getBoundingClientRect();
                    if (rect.width <= 0 || rect.height <= 0) continue;

                    if (rect.left <= 6 && rect.height >= vh * 0.65 && rect.width >= 170 && rect.width <= 440) {
                        if (el.tagName === 'ASIDE' || el.tagName === 'NAV' || el.querySelector('a, button')) {
                            el.setAttribute('data-xl-role', 'sidebar');
                            sidebarRight = Math.max(sidebarRight, Math.round(rect.right));
                        }
                    } else if (rect.width >= vw * 0.55 && rect.height >= vh * 0.65) {
                        if (!el.getAttribute('data-xl-role')) {
                            el.setAttribute('data-xl-role', 'app-shell');
                        }
                    }
                }

                const canvasLeft = sidebarRight > 150 ? sidebarRight + 10 : 14;
                document.documentElement.style.setProperty('--xl-canvas-left', `${canvasLeft}px`);
                positionFrameOrnaments(canvasLeft);
                cleanComposerWhiteFade();

                const allDivs = document.querySelectorAll('#root div, #root main, #root section, #root header');
                for (const el of allDivs) {
                    if (el.closest('[data-testid="agent-input-box"]')) continue;
                    if (el.closest('[role="menu"], [role="dialog"], [role="listbox"], #ag-ctx-card-portal')) continue;
                    if (el.classList.contains('ag-ctx-monitor-host') || el.classList.contains('ag-ctx-speed-host')) continue;
                    const rect = el.getBoundingClientRect();
                    if (rect.width < vw * 0.35 || rect.height < vh * 0.35) continue;

                    const cs = getComputedStyle(el);
                    const bg = cs.backgroundColor;
                    if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') continue;
                    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
                    if (!m) continue;
                    const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
                    const a = m[4] === undefined ? 1 : Number(m[4]);
                    const isSolidLight = (r > 235 && g > 235 && b > 235 && a > 0.92);
                    if (isSolidLight) {
                        if (el.getAttribute('data-xl-role') !== 'sidebar') {
                            el.setAttribute('data-xl-surface', 'canvas');
                        }
                    }
                }
            }

            // 5. 动态定位趴边 Q 版小星（优先使用自定义拖拽位置，默认靠输入框顶边左侧彻底避开右侧提交按钮）
            function positionChibiPeeker() {
                if (isPeekerDragging) return;
                const wrap = document.getElementById('xl-peeker-wrap');
                if (!wrap) return;
                if (!prefs.enabled || !prefs.showPeeker) {
                    wrap.setAttribute('data-visible', 'false');
                    wrap.style.display = 'none';
                    return;
                }
                wrap.style.display = '';

                const hasCustomPos = Boolean(
                    prefs.peekerPos && typeof prefs.peekerPos.left === 'number' && typeof prefs.peekerPos.top === 'number'
                );

                let left = 0;
                let top = 0;
                let peekerW = 90;

                if (hasCustomPos) {
                    const peekerH = Math.round(peekerW * (295 / 320));
                    left = Math.max(8, Math.min(window.innerWidth - peekerW - 8, Math.round(prefs.peekerPos.left)));
                    top = Math.max(40, Math.min(window.innerHeight - peekerH - 8, Math.round(prefs.peekerPos.top)));
                } else {
                    const boxes = Array.from(document.querySelectorAll('[data-testid="agent-input-box"]')).filter((b) => {
                        const r = b.getBoundingClientRect();
                        return r.width > 180 && r.height > 40 && r.bottom > 80 && r.top < window.innerHeight;
                    });
                    if (boxes.length === 0) {
                        wrap.setAttribute('data-visible', 'false');
                        return;
                    }
                    // 优先锁定最靠近窗口底部、面积最大的主聊天输入框，防止多输入区来回跳变
                    const target = boxes.sort((a, b) => {
                        const ra = a.getBoundingClientRect();
                        const rb = b.getBoundingClientRect();
                        return (rb.bottom + rb.width * 0.5) - (ra.bottom + ra.width * 0.5);
                    })[0];
                    const rect = target.getBoundingClientRect();
                    peekerW = Math.min(96, Math.max(80, Math.round(rect.width * 0.135)));
                    const peekerH = Math.round(peekerW * (295 / 320));
                    left = Math.round(rect.left + 20);
                    top = Math.round(rect.top - peekerH + 10);
                    if (top < 36 || left < 40) {
                        wrap.setAttribute('data-visible', 'false');
                        return;
                    }
                }

                if (wrap.style.width !== `${peekerW}px`) wrap.style.width = `${peekerW}px`;
                if (Math.abs((parseInt(wrap.style.left, 10) || 0) - left) > 1) wrap.style.left = `${left}px`;
                if (Math.abs((parseInt(wrap.style.top, 10) || 0) - top) > 1) wrap.style.top = `${top}px`;
                wrap.setAttribute('data-bubble-side', left > window.innerWidth * 0.62 ? 'right' : 'left');
                wrap.setAttribute('data-visible', 'true');
            }

            // 6. 小星圆徽章控制面板（含桌宠大小、清晰度、形态点选、位置复位）
            let dockShadow = null;
            let panelOpen = false;

            function ensureDock() {
                let host = document.getElementById(DOCK_HOST_ID);
                if (host && dockShadow) return;

                host = document.createElement('div');
                host.id = DOCK_HOST_ID;
                host.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:99999;font-family:"Microsoft YaHei UI","Segoe UI",system-ui,sans-serif;';
                dockShadow = host.attachShadow({ mode: 'open' });

                const poseButtonsHtml = POSE_LABELS.map(
                    (it) => `<button data-pose="${it.key}">${it.label}</button>`
                ).join('');

                dockShadow.innerHTML = `
                    <style>
                        :host { all: initial; font-family: "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif; }
                        .wrap { position: relative; display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
                        .fab {
                            width: 44px; height: 44px; border-radius: 50%; padding: 0; border: 1.5px solid rgba(232,198,125,0.78);
                            background: linear-gradient(135deg, #2d2558, #44327a);
                            box-shadow: 0 6px 18px rgba(45,37,88,0.34), 0 0 0 2px rgba(124,123,246,0.22);
                            cursor: pointer; display: flex; align-items: center; justify-content: center;
                            transition: transform 200ms ease, box-shadow 200ms ease, opacity 200ms ease;
                            opacity: 0.92;
                        }
                        .fab:hover {
                            transform: scale(1.08) rotate(-4deg);
                            box-shadow: 0 8px 24px rgba(124,123,246,0.45), 0 0 14px rgba(232,198,125,0.45);
                            opacity: 1;
                        }
                        .fab img { width: 38px; height: 38px; object-fit: contain; pointer-events: none; }
                        .fab.off { filter: grayscale(0.75); opacity: 0.68; }
                        .panel {
                            width: 280px; max-height: 78vh; overflow-y: auto; padding: 14px; border-radius: 16px;
                            background: rgba(29, 23, 56, 0.95);
                            backdrop-filter: blur(18px);
                            border: 1px solid rgba(232, 198, 125, 0.48);
                            box-shadow: 0 16px 42px rgba(14, 9, 36, 0.54), inset 0 1px 0 rgba(255,255,255,0.08);
                            color: #f4effc;
                            display: none;
                            flex-direction: column;
                            gap: 10px;
                            animation: pop 180ms ease;
                        }
                        .panel.open { display: flex; }
                        @keyframes pop {
                            from { opacity: 0; transform: translateY(8px) scale(0.96); }
                            to { opacity: 1; transform: translateY(0) scale(1); }
                        }
                        .head { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(232,198,125,0.22); padding-bottom: 8px; }
                        .title { display: flex; align-items: center; gap: 7px; font-size: 13px; font-weight: 600; color: #f6e7c6; }
                        .title img { width: 22px; height: 22px; }
                        .close-btn { background: transparent; border: none; color: #b7a9d9; cursor: pointer; font-size: 15px; padding: 2px 5px; border-radius: 6px; }
                        .close-btn:hover { background: rgba(255,255,255,0.1); color: #fff; }
                        .sec-label { display: flex; justify-content: space-between; font-size: 11px; color: #b7a9d9; margin-bottom: 4px; }
                        .seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
                        .pose-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
                        .seg button, .pose-grid button, .mini-btn {
                            background: rgba(255,255,255,0.06); border: 1px solid rgba(164,146,238,0.22);
                            color: #d8cef0; font-size: 11px; padding: 5px 4px; border-radius: 8px; cursor: pointer;
                            transition: all 140ms ease;
                        }
                        .seg button:hover, .pose-grid button:hover, .mini-btn:hover { background: rgba(124,123,246,0.24); }
                        .seg button.active, .pose-grid button.active {
                            background: linear-gradient(135deg, rgba(124,123,246,0.58), rgba(213,136,245,0.50));
                            border-color: rgba(232,198,125,0.75);
                            color: #fff; font-weight: 600;
                        }
                        .slider-row input[type="range"] { width: 100%; accent-color: #d588f5; cursor: pointer; margin: 1px 0; }
                        .toggles { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }
                        .chk {
                            display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #e6def8;
                            background: rgba(255,255,255,0.05); border: 1px solid rgba(164,146,238,0.16);
                            padding: 5px 7px; border-radius: 8px; cursor: pointer; user-select: none;
                        }
                        .chk input { accent-color: #d588f5; margin: 0; cursor: pointer; }
                        .main-switch {
                            display: flex; align-items: center; justify-content: space-between;
                            background: rgba(124,123,246,0.14); border: 1px solid rgba(232,198,125,0.3);
                            border-radius: 10px; padding: 7px 10px; font-size: 12px; cursor: pointer;
                        }
                        .pill {
                            font-size: 11px; padding: 2px 8px; border-radius: 999px; font-weight: 600;
                            background: linear-gradient(135deg, #7c7bf6, #e45b9a); color: #fff;
                        }
                        .pill.off { background: rgba(255,255,255,0.16); color: #bbb; }
                        .row-actions { display: flex; gap: 6px; }
                        .call-box { display: flex; gap: 5px; align-items: center; }
                        .call-input {
                            flex: 1; min-width: 0; background: rgba(255,255,255,0.08);
                            border: 1px solid rgba(164,146,238,0.32); border-radius: 8px;
                            color: #fff; font-size: 12px; padding: 5px 8px; outline: none;
                            font-family: inherit;
                        }
                        .call-input:focus { border-color: rgba(232,198,125,0.82); background: rgba(255,255,255,0.12); }
                        .call-save {
                            background: linear-gradient(135deg, rgba(124,123,246,0.72), rgba(213,136,245,0.62));
                            border: 1px solid rgba(232,198,125,0.68); color: #fff;
                            font-size: 11px; font-weight: 600; padding: 5px 10px; border-radius: 8px; cursor: pointer;
                            white-space: nowrap;
                        }
                        .call-save:hover { filter: brightness(1.08); }
                        .call-presets { display: flex; gap: 4px; margin-top: 5px; }
                        .call-presets button {
                            flex: 1; background: rgba(255,255,255,0.05); border: 1px solid rgba(164,146,238,0.20);
                            color: #cfc4ea; font-size: 10.5px; padding: 3px 4px; border-radius: 6px; cursor: pointer;
                        }
                        .call-presets button:hover, .call-presets button.active {
                            background: rgba(124,123,246,0.32); border-color: rgba(232,198,125,0.65); color: #fff;
                        }
                        .mini-btn { flex: 1; padding: 6px 8px; }
                        .foot { font-size: 10.5px; color: #9c8ec2; text-align: center; opacity: 0.9; line-height: 1.45; }
                    </style>
                    <div class="wrap">
                        <div class="panel" id="xl-panel">
                            <div class="head">
                                <div class="title"><img id="xl-head-icon" alt="" /><span>小星桌宠 & 主题 v1.0</span></div>
                                <button class="close-btn" id="xl-close" title="收起">✕</button>
                            </div>
                            <div class="main-switch" id="xl-toggle-main">
                                <span>小星主题总开关</span>
                                <span class="pill" id="xl-main-pill">已开启</span>
                            </div>
                            <div>
                                <div class="sec-label"><span>小星对你的称呼（可自定义）</span></div>
                                <div class="call-box">
                                    <input type="text" class="call-input" id="xl-call-input" maxlength="10" placeholder="默认：老大" />
                                    <button class="call-save" id="xl-call-save">应用</button>
                                </div>
                                <div class="call-presets" id="xl-call-presets">
                                    <button data-call="老大">老大</button>
                                    <button data-call="老板">老板</button>
                                    <button data-call="主人">主人</button>
                                    <button data-call="伙伴">伙伴</button>
                                </div>
                            </div>
                            <div>
                                <div class="sec-label"><span>浅色主题配色</span></div>
                                <div class="seg" data-group="palette">
                                    <button data-val="cream">晨星暖雾</button>
                                    <button data-val="lavender">雾紫星云</button>
                                    <button data-val="sky">晴空星露</button>
                                </div>
                            </div>
                            <div>
                                <div class="sec-label"><span>桌宠形态（自动感应或手动定格）</span></div>
                                <div class="pose-grid" id="xl-pose-grid">${poseButtonsHtml}</div>
                            </div>
                            <div class="slider-row">
                                <div class="sec-label"><span>小星桌宠清晰度</span><span id="xl-alpha-val">88%</span></div>
                                <input type="range" id="xl-alpha-slider" min="20" max="100" step="4" value="88" />
                            </div>
                            <div class="slider-row">
                                <div class="sec-label"><span>小星桌宠大小</span><span id="xl-scale-val">100%</span></div>
                                <input type="range" id="xl-scale-slider" min="55" max="135" step="5" value="100" />
                            </div>
                            <div class="row-actions">
                                <button class="mini-btn" id="xl-reset-pos">重置小星位置</button>
                                <button class="mini-btn" id="xl-celebrate-btn">星芒礼花 ✦</button>
                            </div>
                            <div class="row-actions">
                                <button class="mini-btn" id="xl-replay-splash">重播小星开场大片 ✦</button>
                            </div>
                            <div>
                                <div class="sec-label"><span>互动、大片与挂件开关</span></div>
                                <div class="toggles">
                                    <label class="chk"><input type="checkbox" data-key="splashEnabled" />启动大片</label>
                                    <label class="chk"><input type="checkbox" data-key="splashSound" />启动音效</label>
                                    <label class="chk"><input type="checkbox" data-key="showStandee" />小星桌宠</label>
                                    <label class="chk"><input type="checkbox" data-key="petLiveVideo" />真动态循环</label>
                                    <label class="chk"><input type="checkbox" data-key="petInteractive" />点击/拖拽</label>
                                    <label class="chk"><input type="checkbox" data-key="showPeeker" />Q版趴边</label>
                                    <label class="chk"><input type="checkbox" data-key="showPendant" />星芒流苏</label>
                                    <label class="chk"><input type="checkbox" data-key="showFiligree" />金丝角饰</label>
                                    <label class="chk"><input type="checkbox" data-key="showSparkles" />水晶星芒</label>
                                </div>
                            </div>
                            <div class="foot">✦ 桌宠与Q版小星皆可自由拖拽 · 单击互动 · 双击放礼花 ✦</div>
                        </div>
                        <button class="fab" id="xl-fab" title="小星桌宠与主题控制面板">
                            <img id="xl-fab-icon" alt="小星主题" />
                        </button>
                    </div>
                `;

                document.body.appendChild(host);

                const panel = dockShadow.getElementById('xl-panel');
                const fab = dockShadow.getElementById('xl-fab');
                const closeBtn = dockShadow.getElementById('xl-close');
                const mainSwitch = dockShadow.getElementById('xl-toggle-main');
                const alphaSlider = dockShadow.getElementById('xl-alpha-slider');
                const scaleSlider = dockShadow.getElementById('xl-scale-slider');

                fab.addEventListener('click', (e) => {
                    e.stopPropagation();
                    panelOpen = !panelOpen;
                    panel.classList.toggle('open', panelOpen);
                });
                closeBtn.addEventListener('click', () => {
                    panelOpen = false;
                    panel.classList.remove('open');
                });
                mainSwitch.addEventListener('click', () => {
                    prefs.enabled = !prefs.enabled;
                    savePrefs(prefs);
                    applyAll();
                });
                alphaSlider.addEventListener('input', () => {
                    prefs.petAlpha = Number(alphaSlider.value);
                    savePrefs(prefs);
                    applyPetVisual();
                    syncDockUi();
                });
                scaleSlider.addEventListener('input', () => {
                    prefs.petScale = Number(scaleSlider.value);
                    savePrefs(prefs);
                    applyPetVisual();
                    syncDockUi();
                });
                const callInput = dockShadow.getElementById('xl-call-input');
                const applyUserTitle = (val) => {
                    const next = (String(val || '').trim() || '老大').slice(0, 10);
                    prefs.userTitle = next;
                    savePrefs(prefs);
                    syncDockUi();
                    triggerPetBoing();
                    showPetBubble(`收到！以后小星就叫你「${next}」啦 ✦`, 2800);
                };
                dockShadow.getElementById('xl-call-save').addEventListener('click', () => {
                    applyUserTitle(callInput.value);
                });
                callInput.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        applyUserTitle(callInput.value);
                    }
                });
                dockShadow.querySelectorAll('#xl-call-presets button').forEach((b) => {
                    b.addEventListener('click', () => {
                        callInput.value = b.getAttribute('data-call');
                        applyUserTitle(callInput.value);
                    });
                });
                dockShadow.getElementById('xl-reset-pos').addEventListener('click', () => {
                    prefs.petPos = null;
                    prefs.peekerPos = null;
                    savePrefs(prefs);
                    applyPetVisual();
                    positionChibiPeeker();
                    showPetBubble('大桌宠和 Q 版小星都回到默认位置啦 ✦', 2400);
                });
                dockShadow.getElementById('xl-celebrate-btn').addEventListener('click', () => {
                    setTemporaryPetPose('magic', 4200, pickLine(PET_DIALOGUES.celebrate), 12, 34);
                });
                dockShadow.getElementById('xl-replay-splash').addEventListener('click', () => {
                    panelOpen = false;
                    panel.classList.remove('open');
                    sendHostCmd({ cmd: 'replay-splash' });
                });
                dockShadow.querySelectorAll('.seg button').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        const group = btn.parentElement.getAttribute('data-group');
                        prefs[group] = btn.getAttribute('data-val');
                        savePrefs(prefs);
                        applyAll();
                    });
                });
                dockShadow.querySelectorAll('#xl-pose-grid button').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        prefs.petPoseLock = btn.getAttribute('data-pose');
                        overridePose = null;
                        savePrefs(prefs);
                        applyPetVisual();
                        syncDockUi();
                        triggerPetBoing();
                    });
                });
                const callInp = dockShadow.getElementById('xl-call-input');
                const curTitle = (prefs.userTitle && String(prefs.userTitle).trim()) || '老大';
                if (callInp && dockShadow.activeElement !== callInp) {
                    callInp.value = curTitle;
                }
                dockShadow.querySelectorAll('#xl-call-presets button').forEach((b) => {
                    b.classList.toggle('active', b.getAttribute('data-call') === curTitle);
                });
                dockShadow.querySelectorAll('.chk input').forEach((inp) => {
                    inp.addEventListener('change', () => {
                        const key = inp.getAttribute('data-key');
                        prefs[key] = Boolean(inp.checked);
                        savePrefs(prefs);
                        if (key === 'splashEnabled' || key === 'splashSound') {
                            sendHostCmd({
                                cmd: 'set-splash-prefs',
                                splashEnabled: prefs.splashEnabled,
                                splashSound: prefs.splashSound,
                            });
                        }
                        applyAll();
                    });
                });
                document.addEventListener('click', (e) => {
                    if (panelOpen && !host.contains(e.target)) {
                        panelOpen = false;
                        panel.classList.remove('open');
                    }
                });
            }

            function syncDockUi() {
                if (!dockShadow) return;
                const fabIcon = dockShadow.getElementById('xl-fab-icon');
                const headIcon = dockShadow.getElementById('xl-head-icon');
                if (currentAssets.emblem) {
                    if (fabIcon) fabIcon.src = currentAssets.emblem;
                    if (headIcon) headIcon.src = currentAssets.emblem;
                }
                const fab = dockShadow.getElementById('xl-fab');
                const pill = dockShadow.getElementById('xl-main-pill');
                if (fab) fab.classList.toggle('off', !prefs.enabled);
                if (pill) {
                    pill.textContent = prefs.enabled ? '已开启' : '已暂停';
                    pill.classList.toggle('off', !prefs.enabled);
                }
                const aS = dockShadow.getElementById('xl-alpha-slider');
                const aL = dockShadow.getElementById('xl-alpha-val');
                if (aS) aS.value = String(prefs.petAlpha ?? 88);
                if (aL) aL.textContent = `${prefs.petAlpha ?? 88}%`;

                const sS = dockShadow.getElementById('xl-scale-slider');
                const sL = dockShadow.getElementById('xl-scale-val');
                if (sS) sS.value = String(prefs.petScale ?? 100);
                if (sL) sL.textContent = `${prefs.petScale ?? 100}%`;

                dockShadow.querySelectorAll('.seg').forEach((seg) => {
                    const group = seg.getAttribute('data-group');
                    seg.querySelectorAll('button').forEach((b) => {
                        b.classList.toggle('active', b.getAttribute('data-val') === prefs[group]);
                    });
                });
                dockShadow.querySelectorAll('#xl-pose-grid button').forEach((b) => {
                    b.classList.toggle('active', b.getAttribute('data-pose') === (prefs.petPoseLock || 'auto'));
                });
                dockShadow.querySelectorAll('.chk input').forEach((inp) => {
                    inp.checked = Boolean(prefs[inp.getAttribute('data-key')]);
                });
            }

            // 7. 总应用与状态感应循环
            function applyAll() {
                ensureStage();
                ensureDock();
                syncAssetSources();

                const html = document.documentElement;
                html.setAttribute('data-xl-theme', prefs.enabled ? 'on' : 'off');
                html.setAttribute('data-xl-palette', resolvePalette());
                html.setAttribute('data-xl-intensity', prefs.intensity || 'rich');

                const vis = (id, show) => {
                    const el = document.getElementById(id);
                    if (el) el.style.display = (prefs.enabled && show) ? '' : 'none';
                };
                vis(PET_WRAP_ID, prefs.showStandee);
                vis('xl-pendant', prefs.showPendant);
                vis('xl-filigree-tl', prefs.showFiligree);
                vis('xl-filigree-bl', prefs.showFiligree);
                vis('xl-sparkles', prefs.showSparkles);

                if (prefs.enabled) {
                    tagLayoutRegions();
                    applyPetVisual();
                }
                positionChibiPeeker();
                syncDockUi();
            }

            let syncTimer = null;
            function scheduleSync() {
                if (syncTimer) return;
                syncTimer = setTimeout(() => {
                    syncTimer = null;
                    applyAll();
                }, 140);
            }

            const mo = new MutationObserver(scheduleSync);
            mo.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ['class', 'data-theme'],
                childList: true,
                subtree: true,
            });

            // 监听用户活跃度，自动切奶茶摸鱼/犯困，切回窗口自动挥手迎接
            const markActive = () => {
                const wasLongIdle = (Date.now() - lastActivityAt) > 180000;
                lastActivityAt = Date.now();
                if (wasLongIdle && prefs.enabled && prefs.showStandee && prefs.petPoseLock === 'auto' && !isAgentGenerating()) {
                    setTemporaryPetPose('greet', 3600, pickLine(PET_DIALOGUES.greet), 5, 22);
                }
            };
            window.addEventListener('keydown', markActive, { passive: true });
            window.addEventListener('pointerdown', markActive, { passive: true });
            document.addEventListener('visibilitychange', () => {
                if (!document.hidden) markActive();
            });

            window.addEventListener('resize', () => {
                tagLayoutRegions();
                positionChibiPeeker();
                applyPetVisual();
            });
            window.addEventListener('scroll', positionChibiPeeker, true);

            // 状态感应心跳：自动侦测 AI 开始思考 / 完成回答 / 闲置摸鱼
            setInterval(() => {
                if (document.hidden || !prefs.enabled) return;
                positionFrameOrnaments();
                positionChibiPeeker();

                const genNow = isAgentGenerating();
                if (genNow && !wasGenerating && prefs.petPoseLock === 'auto') {
                    overridePose = null;
                    applyPetVisual();
                    showPetBubble(pickLine(PET_DIALOGUES.thinking), 3000);
                } else if (!genNow && wasGenerating && prefs.petPoseLock === 'auto') {
                    // AI 刚完成回复，自动捧大星芒庆祝一下！
                    setTemporaryPetPose('magic', 4800, pickLine(PET_DIALOGUES.celebrate), 8, 32);
                } else {
                    const desired = resolveDesiredPose();
                    if (desired !== currentPose) {
                        applyPetVisual();
                        if (desired === 'coffee') showPetBubble(pickLine(PET_DIALOGUES.coffee), 3200);
                        if (desired === 'sleepy') showPetBubble(pickLine(PET_DIALOGUES.sleepy), 3200);
                    }
                }
                wasGenerating = genNow;
            }, 900);

            window.__XIAOXING_RENDERER_API__ = {
                apply: applyAll,
                updateAssets: (next) => {
                    currentAssets = next || currentAssets;
                    syncAssetSources();
                    syncDockUi();
                },
            };

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', applyAll, { once: true });
            } else {
                applyAll();
            }
        } catch (err) {
            console.warn('[xiaoxing-theme] renderer init error:', err);
        }
    }

    function buildInjectScript() {
        const css = readThemeCss();
        if (!css) return null;
        const payload = {
            css,
            assets: loadAssetsDataUris(),
            splashPrefs: readSplashPrefs(),
        };
        return `'use strict';(${rendererThemeRuntime.toString()})(${JSON.stringify(payload)});`;
    }

    function bindHostCommandListener(wc) {
        if (!wc || wc.isDestroyed?.() || wc.__xlCmdBound) return;
        wc.__xlCmdBound = true;
        wc.on('console-message', (event, level, message) => {
            const raw = typeof message === 'string'
                ? message
                : (event && typeof event.message === 'string' ? event.message : (typeof level === 'string' ? level : ''));
            if (!raw || !raw.startsWith('__XL_CMD__:')) return;
            let cmdObj = null;
            try { cmdObj = JSON.parse(raw.slice('__XL_CMD__:'.length)); } catch { return; }
            if (!cmdObj || typeof cmdObj.cmd !== 'string') return;
            if (cmdObj.cmd === 'set-splash-prefs') {
                writeSplashPrefs(cmdObj);
            } else if (cmdObj.cmd === 'replay-splash') {
                let win = null;
                if (hubUtils && typeof hubUtils.getLocalHubWindows === 'function' && typeof hubUtils.getHubWebContents === 'function') {
                    try {
                        win = hubUtils.getLocalHubWindows().find((w) => !w.isDestroyed?.() && hubUtils.getHubWebContents(w) === wc) || null;
                    } catch {}
                }
                if (!win) {
                    win = BrowserWindow.fromWebContents(wc) || BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
                }
                if (win && !win.isDestroyed?.()) {
                    attachXiaoxingSplashOverlay(win, '#e6defa', '#09071a', { customWindowControls: false, isReplay: true });
                }
            }
        });
    }

    function isTargetHubWebContents(wc) {
        if (!wc || wc.isDestroyed()) return false;
        const wcType = typeof wc.getType === 'function' ? wc.getType() : '';
        if (wcType === 'webview' || wcType === 'devtools' || wcType === 'remote' || wcType === 'offscreen' || wcType === 'backgroundPage') {
            return false;
        }
        if (hubUtils && typeof hubUtils.getLocalHubWindows === 'function' && typeof hubUtils.getHubWebContents === 'function') {
            try {
                const hubWins = hubUtils.getLocalHubWindows();
                if (Array.isArray(hubWins) && hubWins.length > 0) {
                    return hubWins.some((w) => hubUtils.getHubWebContents(w) === wc);
                }
            } catch {}
        }
        return true;
    }

    function injectIntoWebContents(wc) {
        if (!isTargetHubWebContents(wc)) return;
        const url = typeof wc.getURL === 'function' ? wc.getURL() : '';
        if (!LOCAL_ORIGIN_RE.test(url)) return;
        bindHostCommandListener(wc);
        const src = buildInjectScript();
        if (!src) return;
        Promise.resolve(wc.executeJavaScript(src, false)).catch((err) => {
            if (err && err.message) {
                console.warn('[xiaoxing-theme] inject failed:', err.message);
            }
        });
    }

    function injectAllWindows() {
        try {
            const list = typeof webContents?.getAllWebContents === 'function'
                ? webContents.getAllWebContents()
                : BrowserWindow.getAllWindows().map((w) => !w.isDestroyed() && w.webContents).filter(Boolean);
            for (const wc of list) {
                injectIntoWebContents(wc);
            }
        } catch {}
    }

    app.on('web-contents-created', (_event, wc) => {
        wc.on('dom-ready', () => injectIntoWebContents(wc));
        wc.on('did-finish-load', () => injectIntoWebContents(wc));
    });

    // 监听 theme.css、assets/ 与 assets/pet/ 目录变更实现免重启热重载
    let watchTimer = null;
    function scheduleReload() {
        clearTimeout(watchTimer);
        watchTimer = setTimeout(() => injectAllWindows(), 350);
    }
    try {
        if (fs.existsSync(THEME_DIR)) {
            fs.watch(THEME_DIR, { persistent: false }, (_evt, filename) => {
                if (filename && !/theme\.css$/i.test(filename)) return;
                scheduleReload();
            });
        }
        if (fs.existsSync(ASSETS_DIR)) {
            fs.watch(ASSETS_DIR, { persistent: false }, (_evt, filename) => {
                if (filename && !/\.(png|webp)$/i.test(filename)) return;
                scheduleReload();
            });
        }
        if (fs.existsSync(PET_DIR)) {
            fs.watch(PET_DIR, { persistent: false }, (_evt, filename) => {
                if (filename && !/\.(png|webp|webm)$/i.test(filename)) return;
                scheduleReload();
            });
        }
    } catch {}

    injectAllWindows();
})();
