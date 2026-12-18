import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const META_PATH = new URL('../assets/json/meta.json', import.meta.url);

function getCommitIso() {
    if (process.env.META_LAST_UPDATED) {
        return process.env.META_LAST_UPDATED;
    }

    return execFileSync('git', ['log', '-1', '--format=%cI'], {
        encoding: 'utf-8'
    }).trim();
}

const sourceIso = getCommitIso();
const date = new Date(sourceIso);

if (Number.isNaN(date.getTime())) {
    console.error(`Invalid timestamp: ${JSON.stringify(sourceIso)}`);
    process.exit(1);
}

const payload = {
    lastUpdated: date.toISOString()
};

writeFileSync(META_PATH, `${JSON.stringify(payload, null, 4)}\n`);
console.log(`Updated ${fileURLToPath(META_PATH)} -> ${payload.lastUpdated}`);
