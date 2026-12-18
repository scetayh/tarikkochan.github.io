import { STORAGE_KEY } from './config.js';
import {
    domainState,
    isValidSortKey,
    isValidDirection,
    isValidFilter
} from './sort.js';

export function loadPersistedState() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) return;

        const parsed = JSON.parse(saved);
        if (!parsed || typeof parsed !== 'object') return;

        if (isValidSortKey(parsed.sortKey)) domainState.sortKey = parsed.sortKey;
        if (isValidDirection(parsed.sortDirection)) domainState.sortDirection = parsed.sortDirection;
        if (isValidFilter(parsed.filterMode)) domainState.filterMode = parsed.filterMode;
    } catch (error) {
        console.warn('Failed to restore saved domain state:', error);
    }
}

export function persistState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            sortKey: domainState.sortKey,
            sortDirection: domainState.sortDirection,
            filterMode: domainState.filterMode
        }));
    } catch (error) {
        console.warn('Failed to save domain state:', error);
    }
}

export function loadStateFromUrl() {
    try {
        const params = new URLSearchParams(window.location.search);
        const sortKey = params.get('sort');
        const direction = params.get('dir');
        const filter = params.get('filter');
        const query = params.get('q');

        if (isValidSortKey(sortKey)) domainState.sortKey = sortKey;
        if (isValidDirection(direction)) domainState.sortDirection = direction;
        if (isValidFilter(filter)) domainState.filterMode = filter;
        if (query !== null) domainState.query = query;
    } catch (error) {
        console.warn('Failed to read URL state:', error);
    }
}

export function syncStateToUrl() {
    try {
        const params = new URLSearchParams();
        if (domainState.sortKey !== 'original') params.set('sort', domainState.sortKey);
        if (domainState.sortDirection !== 'asc') params.set('dir', domainState.sortDirection);
        if (domainState.filterMode !== 'all') params.set('filter', domainState.filterMode);
        if (domainState.query.trim()) params.set('q', domainState.query.trim());

        const search = params.toString();
        const nextUrl = `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`;
        window.history.replaceState(null, '', nextUrl);
    } catch (error) {
        console.warn('Failed to sync state to URL:', error);
    }
}
