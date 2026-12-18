import { DATA_URL, DEFAULT_ALBUM, DEFAULTS, BADGE_LABELS } from './config.js';
import {
    domainState,
    compareValues,
    compareDomainItems,
    getFilteredDomainData,
    getItemEnabled,
    getStableTrackIndex,
    getAlbumLocalSortValue,
    getAlbumValue
} from './sort.js';
import { persistState, syncStateToUrl } from './state.js';

let lastVisibleData = [];

function getBadges(item, isEnabled) {
    const badges = [];

    if (item.badge) {
        badges.push({ label: item.badge, modifier: 'is-custom' });
    }

    if (isEnabled && isCurrentHost(item.domain)) {
        badges.push({ label: BADGE_LABELS.self, modifier: 'is-self' });
    }

    return badges;
}

function getDescTooltipElement() {
    return document.getElementById('descTooltip');
}

function showDescTooltip(anchor, text) {
    const tooltip = getDescTooltipElement();
    if (!tooltip || !text) return;

    tooltip.textContent = text;
    tooltip.hidden = false;

    const gap = 8;
    const rect = anchor.getBoundingClientRect();
    const tipRect = tooltip.getBoundingClientRect();
    let top = rect.top - tipRect.height - gap;
    if (top < gap) top = rect.bottom + gap;

    let left = rect.left + 8;
    const maxLeft = window.innerWidth - tipRect.width - gap;
    if (left > maxLeft) left = maxLeft;
    if (left < gap) left = gap;

    tooltip.style.left = `${Math.round(left)}px`;
    tooltip.style.top = `${Math.round(Math.max(gap, top))}px`;
}

function hideDescTooltip() {
    const tooltip = getDescTooltipElement();
    if (!tooltip || tooltip.hidden) return;
    tooltip.hidden = true;
}

function isCurrentHost(domain) {
    try {
        const host = new URL(/^https?:\/\//i.test(domain) ? domain : `https://${domain}`).hostname.replace(/^www\./i, '');
        return host === window.location.hostname.replace(/^www\./i, '');
    } catch (error) {
        return false;
    }
}

function getHref(domain) {
    return /^https?:\/\//i.test(domain) ? domain : `https://${domain}`;
}

export function updateToolbarState() {
    document.querySelectorAll('[data-sort-key]').forEach(button => {
        const isActive = button.dataset.sortKey === domainState.sortKey;
        button.classList.toggle('is-active', isActive);
        button.setAttribute('aria-pressed', String(isActive));
    });

    document.querySelectorAll('[data-direction]').forEach(button => {
        const isActive = button.dataset.direction === domainState.sortDirection;
        button.classList.toggle('is-active', isActive);
        button.setAttribute('aria-pressed', String(isActive));
    });

    document.querySelectorAll('[data-filter]').forEach(button => {
        const isActive = button.dataset.filter === domainState.filterMode;
        button.classList.toggle('is-active', isActive);
        button.setAttribute('aria-pressed', String(isActive));
    });

    const searchInput = document.getElementById('searchInput');
    if (searchInput && searchInput.value !== domainState.query) {
        searchInput.value = domainState.query;
    }

    const clearButton = document.getElementById('searchClear');
    if (clearButton) {
        clearButton.hidden = !domainState.query;
    }
}

function commitStateChange() {
    persistState();
    syncStateToUrl();
    renderDomainList();
}

export function bindToolbarControls() {
    document.querySelectorAll('[data-sort-key]').forEach(button => {
        button.addEventListener('click', () => {
            const key = button.dataset.sortKey;
            if (domainState.sortKey === key) {
                domainState.sortDirection = domainState.sortDirection === 'asc' ? 'desc' : 'asc';
            } else {
                domainState.sortKey = key;
                domainState.sortDirection = 'asc';
            }
            commitStateChange();
        });
    });

    document.querySelectorAll('[data-direction]').forEach(button => {
        button.addEventListener('click', () => {
            domainState.sortDirection = button.dataset.direction;
            commitStateChange();
        });
    });

    document.querySelectorAll('[data-filter]').forEach(button => {
        button.addEventListener('click', () => {
            domainState.filterMode = button.dataset.filter;
            commitStateChange();
        });
    });

    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            domainState.query = searchInput.value;
            syncStateToUrl();
            renderDomainList();
        });
    }

    const clearButton = document.getElementById('searchClear');
    if (clearButton) {
        clearButton.addEventListener('click', () => {
            domainState.query = '';
            syncStateToUrl();
            if (searchInput) {
                searchInput.value = '';
                searchInput.focus();
            }
            renderDomainList();
        });
    }

    const resetButton = document.getElementById('resetButton');
    if (resetButton) {
        resetButton.addEventListener('click', () => {
            domainState.sortKey = DEFAULTS.sortKey;
            domainState.sortDirection = DEFAULTS.sortDirection;
            domainState.filterMode = DEFAULTS.filterMode;
            domainState.query = '';
            commitStateChange();
        });
    }

    const randomButton = document.getElementById('randomButton');
    if (randomButton) {
        randomButton.addEventListener('click', () => {
            const candidates = lastVisibleData.filter(getItemEnabled);
            if (candidates.length === 0) return;
            const picked = candidates[Math.floor(Math.random() * candidates.length)];
            window.open(getHref(picked.domain), '_blank', 'noopener,noreferrer');
        });
    }

    document.addEventListener('keydown', event => {
        if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
        const target = event.target;
        const isTyping = target instanceof HTMLElement &&
            (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
        if (isTyping || !searchInput) return;
        event.preventDefault();
        searchInput.focus();
    });

    window.addEventListener('scroll', hideDescTooltip, true);
    window.addEventListener('resize', hideDescTooltip);
}

function createAlbumIndexText(item, index) {
    const indexFullWidth = String(index).replace(/[0-9]/g, char =>
        String.fromCharCode(char.charCodeAt(0) + 0xFEE0)
    );
    return `${indexFullWidth}．`;
}

function buildBadges(badges) {
    if (badges.length === 0) return null;

    const container = document.createElement('div');
    container.className = 'domain-badges';

    badges.forEach(badge => {
        const span = document.createElement('span');
        span.className = `domain-badge ${badge.modifier}`;
        span.textContent = badge.label;
        container.appendChild(span);
    });

    return container;
}

export function buildDomainItem(item, index, isAlbumGroupMode = false) {
    const li = document.createElement('li');
    li.className = 'domain-item';

    const isEnabled = getItemEnabled(item);
    if (!isEnabled) {
        li.classList.add('domain-item-disabled');
    }

    const link = document.createElement(isEnabled ? 'a' : 'div');
    link.className = 'domain-link';
    if (isEnabled) {
        link.href = getHref(item.domain);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
    } else {
        link.setAttribute('aria-disabled', 'true');
    }
    if (item.desc) {
        link.setAttribute('aria-describedby', 'descTooltip');
    }

    const nameSpan = document.createElement('span');
    nameSpan.className = 'domain-name';

    if (isAlbumGroupMode) {
        const trackIndex = document.createElement('span');
        trackIndex.className = 'domain-track-index';
        trackIndex.textContent = createAlbumIndexText(item, index);
        nameSpan.appendChild(trackIndex);
    }

    const titleText = document.createTextNode(item.title || item.domain.toUpperCase());
    nameSpan.appendChild(titleText);

    if (item.title && item.subtitle) {
        const subtitleSpan = document.createElement('span');
        subtitleSpan.className = 'domain-subname';
        subtitleSpan.textContent = `　〜 ${item.subtitle}`;
        nameSpan.appendChild(subtitleSpan);
    }

    const urlSpan = document.createElement('span');
    urlSpan.className = 'domain-url';
    urlSpan.textContent = item.domain || '';
    if (isEnabled) {
        const arrow = document.createElement('span');
        arrow.className = 'domain-external';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '↗';
        const srText = document.createElement('span');
        srText.className = 'sr-only';
        srText.textContent = '（另開新視窗）';
        urlSpan.append(' ', arrow, srText);
    }

    link.append(nameSpan, urlSpan);
    li.appendChild(link);

    const badges = getBadges(item, isEnabled);
    const meta = document.createElement('div');
    meta.className = 'domain-meta';

    const badgeContainer = buildBadges(badges);
    if (badgeContainer) meta.appendChild(badgeContainer);

    if (!isAlbumGroupMode) {
        const albumIndex = document.createElement('div');
        albumIndex.className = 'domain-album-index';
        albumIndex.textContent = `${item.author || ''}『${getAlbumValue(item)}』 ${createAlbumIndexText(item, index)}`;
        meta.appendChild(albumIndex);
    }

    if (meta.childElementCount > 0) {
        li.appendChild(meta);
    }

    if (item.desc) {
        li.addEventListener('mouseenter', () => showDescTooltip(li, item.desc));
        li.addEventListener('mouseleave', hideDescTooltip);
        li.addEventListener('focusin', () => showDescTooltip(li, item.desc));
        li.addEventListener('focusout', hideDescTooltip);
    }

    return li;
}

export function renderAlbumGroups(sortedData) {
    const fragment = document.createDocumentFragment();
    const groups = new Map();

    sortedData.forEach(item => {
        const albumName = item.album || DEFAULT_ALBUM;
        if (!groups.has(albumName)) {
            groups.set(albumName, []);
        }
        groups.get(albumName).push(item);
    });

    groups.forEach((items, albumName) => {
        const orderedItems = [...items].sort((a, b) =>
            compareValues(getAlbumLocalSortValue(a), getAlbumLocalSortValue(b), 'asc')
        );
        const allDisabled = orderedItems.length > 0 && orderedItems.every(item => !getItemEnabled(item));
        const albumAuthor = orderedItems.find(item => item.author)?.author || '';

        const group = document.createElement('li');
        group.className = 'album-group';
        if (allDisabled) {
            group.classList.add('is-dimmed');
        }

        const header = document.createElement('h2');
        header.className = 'album-group-header';
        header.textContent = albumAuthor ? `${albumAuthor}『${albumName}』` : `『${albumName}』`;
        group.appendChild(header);

        const list = document.createElement('ul');
        list.className = 'domain-list';

        orderedItems.forEach(item => {
            const li = buildDomainItem(item, getStableTrackIndex(item), true);
            list.appendChild(li);
        });

        group.appendChild(list);
        fragment.appendChild(group);
    });

    return fragment;
}

function renderErrorState(domainList, message) {
    domainList.innerHTML = '';
    const li = document.createElement('li');
    li.className = 'loading';

    const text = document.createElement('span');
    text.textContent = message;

    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'inline-retry-button';
    retry.textContent = '重試';
    retry.addEventListener('click', () => {
        renderDomainList(true);
    });

    li.append(text, ' ', retry);
    domainList.appendChild(li);
}

function updateResultCount(visibleData) {
    const countEl = document.getElementById('resultCount');
    if (!countEl) return;

    const enabledCount = domainState.rawData.filter(getItemEnabled).length;
    const disabledCount = domainState.rawData.length - enabledCount;
    countEl.textContent = `現存 ${enabledCount} ・ 廃遺 ${disabledCount} ・ 表示 ${visibleData.length}`;
}

function updateRandomButton() {
    const randomButton = document.getElementById('randomButton');
    if (!randomButton) return;

    const candidates = lastVisibleData.filter(getItemEnabled);
    randomButton.disabled = candidates.length === 0;
    randomButton.title = candidates.length === 0
        ? '目前顯示範圍內沒有可巡遊的界域'
        : `從目前顯示的 ${candidates.length} 個現存界域中隨機開啟一處`;
}

export async function renderDomainList(forceReload = false) {
    const domainList = document.getElementById('domainList');
    if (!domainList) return;

    try {
        if (forceReload || domainState.rawData.length === 0) {
            if (forceReload && domainState.rawData.length === 0) {
                domainList.innerHTML = '<li class="loading">少女祈祷中…</li>';
            }
            const response = await fetch(DATA_URL);
            if (!response.ok) throw new Error(`Network response was not ok (${response.status})`);
            const data = await response.json();
            if (!Array.isArray(data)) throw new Error('Domain data is not an array');
            domainState.rawData = data;
        }

        const visibleData = getFilteredDomainData();
        const sortedData = [...visibleData].sort(compareDomainItems);
        lastVisibleData = sortedData;

        hideDescTooltip();
        domainList.innerHTML = '';

        if (sortedData.length === 0) {
            const empty = document.createElement('li');
            empty.className = 'empty-state';
            empty.textContent = '此間未見相符之界域。請更換檢索條件，或按「重置」回到全覧。';
            domainList.appendChild(empty);
        } else if (domainState.sortKey === 'album') {
            domainList.appendChild(renderAlbumGroups(sortedData));
        } else {
            sortedData.forEach(item => {
                const displayIndex = getStableTrackIndex(item);
                const li = buildDomainItem(item, displayIndex, false);
                domainList.appendChild(li);
            });
        }

        updateToolbarState();
        updateResultCount(visibleData);
        updateRandomButton();
    } catch (error) {
        console.error('Error loading domain data:', error);
        renderErrorState(domainList, '載入界域目録失敗。');
        const countEl = document.getElementById('resultCount');
        if (countEl) countEl.textContent = '';
        lastVisibleData = [];
        updateRandomButton();
        updateToolbarState();
    }
}
