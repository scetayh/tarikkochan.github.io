import { DEFAULT_ALBUM, DEFAULTS, SORT_KEYS, DIRECTIONS, FILTERS } from './config.js';

export const domainState = {
    rawData: [],
    sortKey: DEFAULTS.sortKey,
    sortDirection: DEFAULTS.sortDirection,
    filterMode: DEFAULTS.filterMode,
    query: ''
};

const collator = new Intl.Collator(['zh-Hans-CN', 'zh-Hant-TW', 'ja', 'en'], {
    numeric: true,
    sensitivity: 'base'
});

export function normalizeString(value) {
    return String(value ?? '').normalize('NFKC').trim().toLowerCase();
}

export function getItemEnabled(item) {
    return item.enabled !== false;
}

export function getAlbumValue(item) {
    return item.album || DEFAULT_ALBUM;
}

export function getSortDirectionMultiplier(direction) {
    return direction === 'desc' ? -1 : 1;
}

export function compareValues(a, b, direction) {
    const lhs = a ?? '';
    const rhs = b ?? '';

    if (lhs < rhs) return -1 * getSortDirectionMultiplier(direction);
    if (lhs > rhs) return 1 * getSortDirectionMultiplier(direction);
    return 0;
}

export function compareText(a, b, direction) {
    const result = collator.compare(normalizeString(a), normalizeString(b));
    return result * getSortDirectionMultiplier(direction);
}

export function getAlbumLocalSortValue(item) {
    if (Object.prototype.hasOwnProperty.call(item, 'album') && item.index !== undefined && item.index !== null && item.index !== '') {
        return Number(item.index) || 0;
    }
    return item.albumLocalOrder ?? (item.originalIndex ?? 0);
}

export function getStableTrackIndex(item) {
    if (Object.prototype.hasOwnProperty.call(item, 'album') && item.index !== undefined && item.index !== null && item.index !== '') {
        return Number(item.index) || 0;
    }
    return item.albumLocalOrder ?? ((item.originalIndex ?? 0) + 1);
}

export function compareDomainItems(a, b) {
    const direction = domainState.sortDirection;

    if (domainState.sortKey === 'original') {
        return compareValues(a.originalIndex, b.originalIndex, direction);
    }

    if (domainState.sortKey === 'title') {
        return compareText(a.title || a.domain, b.title || b.domain, direction);
    }

    if (domainState.sortKey === 'subtitle') {
        return compareText(a.subtitle || '', b.subtitle || '', direction);
    }

    if (domainState.sortKey === 'domain') {
        return compareText(a.domain || '', b.domain || '', direction);
    }

    if (domainState.sortKey === 'album') {
        const albumA = getAlbumValue(a);
        const albumB = getAlbumValue(b);

        if (albumA !== albumB) {
            return compareText(albumA, albumB, direction);
        }

        return compareValues(getAlbumLocalSortValue(a), getAlbumLocalSortValue(b), direction);
    }

    if (domainState.sortKey === 'enabled') {
        const enabledA = getItemEnabled(a);
        const enabledB = getItemEnabled(b);

        if (enabledA !== enabledB) {
            return enabledA ? -1 : 1;
        }

        return compareValues(a.originalIndex, b.originalIndex, direction === 'desc' ? 'desc' : 'asc');
    }

    return 0;
}

export function getSearchTokens(query) {
    return normalizeString(query).split(/\s+/).filter(Boolean);
}

export function matchesQuery(item, query) {
    const tokens = getSearchTokens(query);
    if (tokens.length === 0) return true;

    const aliasText = Array.isArray(item.aliases) ? item.aliases.join('\n') : '';
    const haystack = [
        item.title,
        item.subtitle,
        item.domain,
        item.author,
        getAlbumValue(item),
        item.desc,
        item.badge,
        aliasText
    ].map(normalizeString).join('\n');

    return tokens.every(token => haystack.includes(token));
}

export function prepareDomainData(rawData) {
    const albumCounters = new Map();

    return rawData.map((item, index) => {
        const albumKey = getAlbumValue(item);
        const albumNeedsExplicitIndex = Object.prototype.hasOwnProperty.call(item, 'album') && item.index !== undefined && item.index !== null && item.index !== '';

        const currentAlbumCount = albumCounters.get(albumKey) ?? 0;
        const albumLocalOrder = albumNeedsExplicitIndex
            ? Number(item.index) || 0
            : currentAlbumCount + 1;

        albumCounters.set(albumKey, Math.max(currentAlbumCount, albumLocalOrder));

        return {
            ...item,
            originalIndex: index,
            albumLocalOrder
        };
    });
}

export function getFilteredDomainData(rawData = domainState.rawData) {
    return prepareDomainData(rawData).filter(item => {
        if (domainState.filterMode === 'enabled' && !getItemEnabled(item)) return false;
        if (domainState.filterMode === 'disabled' && getItemEnabled(item)) return false;
        return matchesQuery(item, domainState.query);
    });
}

export function isValidSortKey(value) {
    return SORT_KEYS.includes(value);
}

export function isValidDirection(value) {
    return DIRECTIONS.includes(value);
}

export function isValidFilter(value) {
    return FILTERS.includes(value);
}
