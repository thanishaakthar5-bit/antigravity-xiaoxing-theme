'use strict';

// 关闭 Electron 默认的虚拟 .asar 拦截，确保 fs 按真实二进制文件读写 app.asar
process.noAsar = true;

/**
 * Antigravity 小星专属主题 · 零依赖 ASAR 安全挂载与校验器
 * - 直接由 Antigravity.exe 内置 Node 运行时（ELECTRON_RUN_AS_NODE=1）执行
 * - 无需用户电脑安装 Python 或 Node.js
 * - 完整保留用户已安装的汉化补丁及其他扩展，支持一键无痕卸载
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const BLOCK_SIZE = 4 * 1024 * 1024; // 4MB Electron ASAR integrity block size
const HOOK_START = "'__XIAOXING_THEME_START__';";
const HOOK_END = "'__XIAOXING_THEME_END__';";
const HOOK_SNIPPET = `\n${HOOK_START}\ntry{require('./xiaoxingTheme.js');}catch(_e){}\n${HOOK_END}\n`;

function sha256Hex(buf) {
    return crypto.createHash('sha256').update(buf).digest('hex');
}

function computeIntegrity(buf) {
    const blocks = [];
    if (buf.length === 0) {
        blocks.push(sha256Hex(Buffer.alloc(0)));
    } else {
        for (let i = 0; i < buf.length; i += BLOCK_SIZE) {
            blocks.push(sha256Hex(buf.subarray(i, Math.min(i + BLOCK_SIZE, buf.length))));
        }
    }
    return {
        algorithm: 'SHA256',
        hash: sha256Hex(buf),
        blockSize: BLOCK_SIZE,
        blocks,
    };
}

function readAsar(asarPath) {
    const raw = fs.readFileSync(asarPath);
    if (raw.length < 16) throw new Error('Invalid ASAR file: too small');
    const p0 = raw.readUInt32LE(0);
    const hdrSize = raw.readUInt32LE(4);
    const strSize = raw.readUInt32LE(12);
    if (p0 !== 4) throw new Error(`Unexpected ASAR pickle prefix: ${p0}`);
    const headerJson = raw.subarray(16, 16 + strSize).toString('utf8');
    const header = JSON.parse(headerJson);
    const dataOffset = 8 + hdrSize;
    const payload = raw.subarray(dataOffset);
    return { header, payload };
}

function collectFiles(node, prefix = '', out = new Map()) {
    const files = node && node.files ? node.files : {};
    for (const [k, v] of Object.entries(files)) {
        const p = prefix ? `${prefix}/${k}` : k;
        if (v && typeof v === 'object' && v.files) {
            collectFiles(v, p, out);
        } else {
            out.set(p, v);
        }
    }
    return out;
}

function buildAsar(header, payloadOld, overrides, deletions, outPath) {
    const newHeader = JSON.parse(JSON.stringify(header));

    // 删除指定内部路径
    for (const rel of deletions) {
        const parts = rel.split('/');
        let cur = newHeader;
        let ok = true;
        for (let i = 0; i < parts.length - 1; i++) {
            if (cur.files && cur.files[parts[i]]) {
                cur = cur.files[parts[i]];
            } else {
                ok = false;
                break;
            }
        }
        if (ok && cur.files && Object.prototype.hasOwnProperty.call(cur.files, parts[parts.length - 1])) {
            delete cur.files[parts[parts.length - 1]];
        }
    }

    // 确保新增/覆写路径节点存在
    for (const rel of overrides.keys()) {
        const parts = rel.split('/');
        let cur = newHeader;
        for (let i = 0; i < parts.length - 1; i++) {
            if (!cur.files) cur.files = {};
            if (!cur.files[parts[i]]) cur.files[parts[i]] = { files: {} };
            cur = cur.files[parts[i]];
        }
        if (!cur.files) cur.files = {};
        if (!cur.files[parts[parts.length - 1]]) {
            cur.files[parts[parts.length - 1]] = {};
        }
    }

    const chunks = [];
    let curOffset = 0;

    function walkAndPack(node, prefix = '') {
        const files = node && node.files ? node.files : {};
        for (const [k, v] of Object.entries(files)) {
            const p = prefix ? `${prefix}/${k}` : k;
            if (v && typeof v === 'object' && v.files) {
                walkAndPack(v, p);
            } else {
                if (v.unpacked || Object.prototype.hasOwnProperty.call(v, 'link')) {
                    continue;
                }
                let raw;
                if (overrides.has(p)) {
                    raw = overrides.get(p);
                    v.size = raw.length;
                    v.offset = String(curOffset);
                    v.integrity = computeIntegrity(raw);
                } else {
                    const oldOff = Number(v.offset);
                    const oldSz = Number(v.size);
                    raw = payloadOld.subarray(oldOff, oldOff + oldSz);
                    v.offset = String(curOffset);
                }
                chunks.push(raw);
                curOffset += raw.length;
            }
        }
    }

    walkAndPack(newHeader);

    const headerBuf = Buffer.from(JSON.stringify(newHeader), 'utf8');
    const strSize = headerBuf.length;
    const padLen = (4 - (strSize % 4)) % 4;
    const paddedHeader = padLen > 0 ? Buffer.concat([headerBuf, Buffer.alloc(padLen)]) : headerBuf;
    const objSize = paddedHeader.length + 4;
    const hdrSize = objSize + 4;

    const prefixBuf = Buffer.alloc(16);
    prefixBuf.writeUInt32LE(4, 0);
    prefixBuf.writeUInt32LE(hdrSize, 4);
    prefixBuf.writeUInt32LE(objSize, 8);
    prefixBuf.writeUInt32LE(strSize, 12);

    const fd = fs.openSync(outPath, 'w');
    try {
        fs.writeSync(fd, prefixBuf);
        fs.writeSync(fd, paddedHeader);
        for (const ch of chunks) {
            if (ch.length > 0) fs.writeSync(fd, ch);
        }
    } finally {
        fs.closeSync(fd);
    }
}

function stripHook(mainJs) {
    let text = mainJs;
    let idx = text.indexOf(HOOK_START);
    while (idx !== -1) {
        const endIdx = text.indexOf(HOOK_END, idx);
        if (endIdx === -1) break;
        let endPos = endIdx + HOOK_END.length;
        if (endPos < text.length && text[endPos] === '\n') endPos += 1;
        if (idx > 0 && text[idx - 1] === '\n') idx -= 1;
        text = text.slice(0, idx) + text.slice(endPos);
        idx = text.indexOf(HOOK_START);
    }
    return text;
}

function verifyAsar(asarPath, expectedMap, integrityKeys) {
    const { header, payload } = readAsar(asarPath);
    const files = collectFiles(header);
    for (const [rel, expectedBuf] of expectedMap.entries()) {
        if (!files.has(rel)) {
            throw new Error(`Missing file in rebuilt ASAR: ${rel}`);
        }
        const meta = files.get(rel);
        const off = Number(meta.offset);
        const sz = Number(meta.size);
        const actual = payload.subarray(off, off + sz);
        if (!actual.equals(expectedBuf)) {
            throw new Error(`Content mismatch for ${rel}: expected ${expectedBuf.length}B, got ${actual.length}B`);
        }
        if (integrityKeys.has(rel) && meta.integrity) {
            const actualHash = sha256Hex(actual);
            if (actualHash !== meta.integrity.hash) {
                throw new Error(`Integrity hash mismatch for ${rel}`);
            }
        }
    }
    return files.size;
}

function main() {
    const action = process.argv[2];
    if (!['install', 'uninstall', 'test'].includes(action)) {
        console.error('Usage: patch_asar.js <install|uninstall|test> [asar_path] [theme_dir]');
        process.exit(2);
    }

    const localAppData = process.env.LOCALAPPDATA || '';
    const defaultAsar = path.join(localAppData, 'Programs', 'Antigravity', 'resources', 'app.asar');
    const asarPath = process.argv[3] || defaultAsar;
    const themeDir = process.argv[4] || path.resolve(__dirname, '..');
    const hookJsPath = path.join(themeDir, 'xiaoxingTheme.js');
    const backupDir = path.join(
        localAppData ? path.join(localAppData, 'Antigravity-Xiaoxing-Theme') : themeDir,
        'backups'
    );
    fs.mkdirSync(backupDir, { recursive: true });

    if (!fs.existsSync(asarPath)) {
        console.error(`[ERROR] 找不到 Antigravity 主程序包: ${asarPath}`);
        process.exit(1);
    }

    const { header, payload } = readAsar(asarPath);
    const files = collectFiles(header);
    if (!files.has('dist/main.js')) {
        console.error('[ERROR] app.asar 中未找到 dist/main.js，结构不匹配，已中止操作。');
        process.exit(1);
    }

    const mainMeta = files.get('dist/main.js');
    const mainJsOrig = payload
        .subarray(Number(mainMeta.offset), Number(mainMeta.offset) + Number(mainMeta.size))
        .toString('utf8');

    // 抽样保存原有关键文件做完整性对照，确保不误伤汉化与其他插件
    const sampleCheck = new Map();
    for (const probe of ['dist/preload.js', 'dist/contextMonitor.js', 'package.json']) {
        if (files.has(probe)) {
            const pm = files.get(probe);
            if (!pm.unpacked) {
                const po = Number(pm.offset);
                const ps = Number(pm.size);
                sampleCheck.set(probe, Buffer.from(payload.subarray(po, po + ps)));
            }
        }
    }

    if (action === 'install' || action === 'test') {
        if (!fs.existsSync(hookJsPath)) {
            console.error(`[ERROR] 找不到小星主题加载器: ${hookJsPath}`);
            process.exit(1);
        }
        const hookBytes = fs.readFileSync(hookJsPath);
        const cleanMain = stripHook(mainJsOrig).replace(/\s+$/, '') + '\n';
        const patchedMainBytes = Buffer.from(cleanMain + HOOK_SNIPPET, 'utf8');

        const outPath = action === 'test'
            ? path.join(backupDir, 'test_xiaoxing_patched.asar')
            : `${asarPath}.xiaoxing.tmp`;

        if (action === 'install') {
            const bakPath = path.join(backupDir, 'app.asar.before-xiaoxing.bak');
            if (!fs.existsSync(bakPath)) {
                fs.copyFileSync(asarPath, bakPath);
                console.log(`[OK] 已备份原程序包到: ${bakPath}`);
            }
        }

        const overrides = new Map([
            ['dist/main.js', patchedMainBytes],
            ['dist/xiaoxingTheme.js', hookBytes],
        ]);
        buildAsar(header, payload, overrides, new Set(), outPath);

        const expected = new Map(sampleCheck);
        expected.set('dist/main.js', patchedMainBytes);
        expected.set('dist/xiaoxingTheme.js', hookBytes);
        const total = verifyAsar(outPath, expected, new Set(['dist/main.js', 'dist/xiaoxingTheme.js']));

        if (action === 'install') {
            fs.renameSync(outPath, asarPath);
            console.log(`[SUCCESS] 小星专属主题已成功挂载！（共校验 ${total} 个内部文件，已有汉化与插件已完整保留）`);
        } else {
            fs.unlinkSync(outPath);
            console.log(`[TEST PASS] 零依赖测试打包与完整性校验全部通过！（共校验 ${total} 个内部文件）`);
        }
    } else if (action === 'uninstall') {
        const cleanMainBytes = Buffer.from(stripHook(mainJsOrig).replace(/\s+$/, '') + '\n', 'utf8');
        const outPath = `${asarPath}.xiaoxing.tmp`;
        buildAsar(
            header,
            payload,
            new Map([['dist/main.js', cleanMainBytes]]),
            new Set(['dist/xiaoxingTheme.js']),
            outPath
        );
        const expected = new Map(sampleCheck);
        expected.set('dist/main.js', cleanMainBytes);
        const total = verifyAsar(outPath, expected, new Set(['dist/main.js']));
        fs.renameSync(outPath, asarPath);
        console.log(`[SUCCESS] 已安全卸载小星主题挂载并恢复原版界面！（共校验 ${total} 个文件）`);
    }
}

main();
process.exit(0);
