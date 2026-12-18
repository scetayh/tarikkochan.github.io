import { META_URL, LAST_UPDATED_CACHE_KEY, REPO_OWNER, REPO_NAME, DEFAULTS } from './config.js';
import { domainState } from './sort.js';
import { loadPersistedState, loadStateFromUrl } from './state.js';
import { bindToolbarControls, renderDomainList } from './ui.js';
import { formatDate } from './date.js';

function readLastUpdatedCache() {
    try {
        const raw = localStorage.getItem(LAST_UPDATED_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.lastUpdated === 'string') return parsed.lastUpdated;
        return null;
    } catch (error) {
        return null;
    }
}

function writeLastUpdatedCache(isoDate) {
    try {
        localStorage.setItem(LAST_UPDATED_CACHE_KEY, JSON.stringify({
            lastUpdated: isoDate,
            cachedAt: new Date().toISOString()
        }));
    } catch (error) {
        // Ignore storage failures
    }
}

function toValidIso(value) {
    if (typeof value !== 'string') return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

async function fetchMetaLastUpdated() {
    const response = await fetch(META_URL, { cache: 'no-store' });
    if (!response.ok) throw new Error(`meta.json HTTP ${response.status}`);
    const data = await response.json();
    const iso = toValidIso(data?.lastUpdated);
    if (!iso) throw new Error('Invalid meta.json timestamp');
    return iso;
}

async function fetchApiLastUpdated() {
    const url = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/commits?per_page=1`;
    const response = await fetch(url, {
        headers: { Accept: 'application/vnd.github+json' }
    });
    if (!response.ok) throw new Error(`GitHub API HTTP ${response.status}`);
    const commits = await response.json();
    if (!Array.isArray(commits) || commits.length === 0) return null;
    const iso = toValidIso(commits[0]?.commit?.committer?.date || commits[0]?.commit?.author?.date);
    return iso;
}

async function getLastUpdatedTime() {
    try {
        const iso = await fetchMetaLastUpdated();
        if (iso) {
            writeLastUpdatedCache(iso);
            return iso;
        }
    } catch (error) {
        console.warn('meta.json unavailable, falling back to GitHub API:', error.message || error);
    }

    try {
        const iso = await fetchApiLastUpdated();
        if (iso) {
            writeLastUpdatedCache(iso);
            return iso;
        }
    } catch (error) {
        console.warn('GitHub API unavailable:', error.message || error);
    }

    return readLastUpdatedCache();
}

async function updateLastUpdated() {
    const paragraph = document.getElementById('last-commit');
    if (!paragraph) return;

    paragraph.textContent = '本頁最終更新　時日未詳';

    const isoDate = await getLastUpdatedTime();
    if (!isoDate) return;

    try {
        const dateObj = new Date(isoDate);
        const formatted = formatDate(dateObj);
        paragraph.textContent = '';
        paragraph.append('本頁最終更新　');
        const time = document.createElement('time');
        time.dateTime = isoDate;
        time.textContent = formatted;
        paragraph.appendChild(time);
    } catch (error) {
        console.warn('Failed to format last updated time:', error);
    }
}

function bindPopState() {
    window.addEventListener('popstate', () => {
        domainState.sortKey = DEFAULTS.sortKey;
        domainState.sortDirection = DEFAULTS.sortDirection;
        domainState.filterMode = DEFAULTS.filterMode;
        domainState.query = '';
        loadPersistedState();
        loadStateFromUrl();
        renderDomainList();
    });
}

loadPersistedState();
loadStateFromUrl();
bindToolbarControls();
bindPopState();
renderDomainList();
updateLastUpdated();
