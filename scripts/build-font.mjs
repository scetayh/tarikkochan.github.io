import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FONT_DIR = path.join(ROOT, 'assets', 'fonts');
const CSS_PATH = path.join(ROOT, 'assets', 'css', 'fonts.css');

const TEXT_SOURCES = [
    'index.html',
    '404.html',
    'assets/json/domains.json'
];

const JS_DIR = path.join(ROOT, 'assets', 'js');

const WEIGHTS = [400, 700];
const EXTRA_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz .,:;!?/\\-_()[]{}#%&*+=<>~·×÷—–…「」『』（）【】《》〈〉、。，；：？！～／＋－＠＃＆＊＝';

function collectTextChars() {
    const chars = new Set();

    for (const relativePath of TEXT_SOURCES) {
        const content = readFileSync(path.join(ROOT, relativePath), 'utf-8');
        for (const char of content) chars.add(char);
    }

    for (const name of readdirSync(JS_DIR)) {
        if (!name.endsWith('.js')) continue;
        const content = readFileSync(path.join(JS_DIR, name), 'utf-8');
        for (const char of content) chars.add(char);
    }

    for (const char of EXTRA_CHARS) chars.add(char);

    return [...chars]
        .filter(char => {
            const code = char.codePointAt(0);
            if (code < 0x20 || code === 0x7f) return false;
            return true;
        })
        .sort()
        .join('');
}

async function fetchFontCss(text) {
    const family = 'Noto+Serif+SC';
    const weightList = WEIGHTS.join(';');
    const url = `https://fonts.googleapis.com/css2?family=${family}:wght@${weightList}&text=${encodeURIComponent(text)}`;

    const response = await fetch(url, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        }
    });

    if (!response.ok) {
        throw new Error(`Google Fonts CSS request failed: HTTP ${response.status}`);
    }

    return response.text();
}

function parseFontFaces(css) {
    const faces = [];
    const blocks = css.match(/@font-face\s*\{[^}]*\}/g) || [];

    for (const block of blocks) {
        const weightMatch = block.match(/font-weight:\s*(\d+)/);
        const urlMatch = block.match(/url\((https:\/\/[^)]+)\)\s*format\(['"]woff2['"]\)/);
        if (!weightMatch || !urlMatch) continue;

        faces.push({
            weight: Number(weightMatch[1]),
            url: urlMatch[1].replace(/^['"]|['"]$/g, '')
        });
    }

    return faces;
}

async function download(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Font download failed: HTTP ${response.status} (${url})`);
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 1000) {
        throw new Error(`Font file suspiciously small (${buffer.length} bytes): ${url}`);
    }
    return buffer;
}

async function main() {
    const text = collectTextChars();
    console.log(`Collecting ${[...text].length} unique characters for font subsetting...`);

    const css = await fetchFontCss(text);
    const faces = parseFontFaces(css);

    if (faces.length === 0) {
        throw new Error('No @font-face blocks returned by Google Fonts');
    }

    mkdirSync(FONT_DIR, { recursive: true });

    const selectedFaces = WEIGHTS.map(weight => {
        const face = faces.find(item => item.weight === weight);
        if (!face) {
            throw new Error(`No font face returned for weight ${weight}`);
        }
        return { weight, url: face.url };
    });

    const urls = new Set(selectedFaces.map(face => face.url));
    const cssRules = [];

    if (urls.size === 1) {
        // Google Fonts serves a single variable subset covering all requested weights.
        const buffer = await download(selectedFaces[0].url);
        const filename = 'noto-serif-sc.woff2';
        writeFileSync(path.join(FONT_DIR, filename), buffer);
        console.log(`Saved assets/fonts/${filename} (${(buffer.length / 1024).toFixed(1)} KiB, variable weights ${WEIGHTS[0]}-${WEIGHTS.at(-1)})`);

        cssRules.push(`@font-face {
    font-family: 'Noto Serif SC';
    font-style: normal;
    font-weight: ${WEIGHTS[0]} ${WEIGHTS.at(-1)};
    font-display: swap;
    src: url('../fonts/${filename}') format('woff2');
}`);
    } else {
        for (const face of selectedFaces) {
            const buffer = await download(face.url);
            const filename = `noto-serif-sc-${face.weight}.woff2`;
            writeFileSync(path.join(FONT_DIR, filename), buffer);
            console.log(`Saved assets/fonts/${filename} (${(buffer.length / 1024).toFixed(1)} KiB)`);

            cssRules.push(`@font-face {
    font-family: 'Noto Serif SC';
    font-style: normal;
    font-weight: ${face.weight};
    font-display: swap;
    src: url('../fonts/${filename}') format('woff2');
}`);
        }
    }

    const header = '/* Noto Serif SC subset. SIL Open Font License 1.1: see assets/fonts/OFL.txt */\n\n';
    writeFileSync(CSS_PATH, `${header}${cssRules.join('\n\n')}\n`);
    console.log(`Wrote assets/css/fonts.css`);
    console.log('Note: re-run this script after adding new characters to HTML/JSON/JS.');
}

main().catch(error => {
    console.error(error);
    process.exit(1);
});
