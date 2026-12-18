import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA_PATH = new URL('../assets/json/domains.json', import.meta.url);

const REQUIRED_STRING_FIELDS = ['title', 'subtitle', 'domain', 'album', 'index', 'author', 'desc'];
const ALLOWED_FIELDS = new Set([...REQUIRED_STRING_FIELDS, 'enabled', 'badge', 'aliases']);
const HOSTNAME_PATTERN = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

function isNonEmptyString(value) {
    return typeof value === 'string' && value.trim().length > 0;
}

function validate(rawText) {
    const errors = [];
    let data;

    try {
        data = JSON.parse(rawText);
    } catch (error) {
        return { errors: [`JSON parse error: ${error.message}`], data: [] };
    }

    if (!Array.isArray(data)) {
        return { errors: ['Top-level value must be an array'], data: [] };
    }

    if (data.length === 0) {
        errors.push('Domain list must not be empty');
    }

    const seenDomains = new Map();
    const albumIndexes = new Map();
    const albumAuthors = new Map();

    data.forEach((item, i) => {
        const where = `#${i + 1} (${isNonEmptyString(item?.title) ? item.title : isNonEmptyString(item?.domain) ? item.domain : 'unknown'})`;

        if (!item || typeof item !== 'object' || Array.isArray(item)) {
            errors.push(`${where}: entry must be an object`);
            return;
        }

        for (const key of Object.keys(item)) {
            if (!ALLOWED_FIELDS.has(key)) {
                errors.push(`${where}: unknown field "${key}"`);
            }
        }

        for (const field of REQUIRED_STRING_FIELDS) {
            if (!(field in item)) {
                errors.push(`${where}: missing field "${field}"`);
                continue;
            }
            if (typeof item[field] !== 'string') {
                errors.push(`${where}: field "${field}" must be a string`);
                continue;
            }
            if (item[field] !== item[field].trim()) {
                errors.push(`${where}: field "${field}" has leading or trailing whitespace (${JSON.stringify(item[field])})`);
            }
            if (/\s{2,}/.test(item[field])) {
                errors.push(`${where}: field "${field}" contains repeated whitespace (${JSON.stringify(item[field])})`);
            }
        }

        if (typeof item.enabled !== 'boolean') {
            errors.push(`${where}: field "enabled" must be a boolean`);
        }

        if ('badge' in item) {
            if (!isNonEmptyString(item.badge)) {
                errors.push(`${where}: field "badge" must be a non-empty string when present`);
            } else if (/\s{2,}/.test(item.badge) || item.badge !== item.badge.trim()) {
                errors.push(`${where}: field "badge" contains irregular whitespace`);
            }
        }

        if ('aliases' in item) {
            if (!Array.isArray(item.aliases) || item.aliases.length === 0) {
                errors.push(`${where}: field "aliases" must be a non-empty array of strings when present`);
            } else {
                const seenAliases = new Set();
                item.aliases.forEach((alias, aliasIndex) => {
                    if (!isNonEmptyString(alias)) {
                        errors.push(`${where}: alias #${aliasIndex + 1} must be a non-empty string`);
                        return;
                    }
                    if (alias !== alias.trim()) {
                        errors.push(`${where}: alias "${alias}" has leading or trailing whitespace`);
                    }
                    if (/\s{2,}/.test(alias)) {
                        errors.push(`${where}: alias "${alias}" contains repeated whitespace`);
                    }
                    const key = alias.toLowerCase();
                    if (seenAliases.has(key)) {
                        errors.push(`${where}: duplicate alias "${alias}"`);
                    } else {
                        seenAliases.add(key);
                    }
                });
            }
        }

        if (isNonEmptyString(item.title) === false) {
            errors.push(`${where}: field "title" must not be empty`);
        }

        if (typeof item.domain === 'string') {
            const domain = item.domain;
            if (!HOSTNAME_PATTERN.test(domain)) {
                errors.push(`${where}: invalid hostname "${domain}" (expected lowercase hostname without protocol/path)`);
            }
            const key = domain.toLowerCase();
            if (seenDomains.has(key)) {
                errors.push(`${where}: duplicate domain "${domain}" (first seen at #${seenDomains.get(key) + 1})`);
            } else {
                seenDomains.set(key, i);
            }
        }

        const hasAlbum = isNonEmptyString(item.album);
        const hasIndex = isNonEmptyString(item.index);

        if (hasAlbum !== hasIndex) {
            errors.push(`${where}: fields "album" and "index" must either both be set or both be empty`);
        }

        if (hasIndex && !/^[1-9]\d*$/.test(item.index)) {
            errors.push(`${where}: field "index" must be a positive integer string, got ${JSON.stringify(item.index)}`);
        }

        if (isNonEmptyString(item.author) && !hasAlbum) {
            errors.push(`${where}: field "author" is only meaningful when "album" is set`);
        }

        if (hasAlbum) {
            const album = item.album;
            if (!albumAuthors.has(album)) {
                albumAuthors.set(album, item.author);
            } else if (albumAuthors.get(album) !== item.author) {
                errors.push(`${where}: author "${item.author}" disagrees with other entries in album "${album}" ("${albumAuthors.get(album)}")`);
            }

            if (hasIndex) {
                const key = `${album}\u0000${item.index}`;
                if (albumIndexes.has(key)) {
                    errors.push(`${where}: duplicate index ${item.index} in album "${album}" (first seen at #${albumIndexes.get(key) + 1})`);
                } else {
                    albumIndexes.set(key, i);
                }
            }
        }
    });

    return { errors, data };
}

const target = process.argv[2]
    ? fileURLToPath(new URL(process.argv[2], `file://${process.cwd()}/`))
    : fileURLToPath(DATA_PATH);
const rawText = readFileSync(target, 'utf-8');
const { errors, data } = validate(rawText);

if (errors.length > 0) {
    console.error(`domains.json validation failed with ${errors.length} error(s):`);
    for (const error of errors) {
        console.error(`  - ${error}`);
    }
    process.exit(1);
}

const enabled = data.filter(item => item.enabled !== false).length;
const albums = new Set(data.filter(item => item.album).map(item => item.album)).size;
console.log(`domains.json OK: ${data.length} entries (${enabled} enabled, ${data.length - enabled} disabled), ${albums} named album(s).`);
