import { DATA_URL, DEFAULT_ALBUM, DEFAULTS, BADGE_LABELS } from './config.js';
import {
    domainState,
    compareValues,
    compareDomainItems,
    getFilteredDomainData,
    getItemEnabled,
    getStableTrackIndex,
    getAlbumLocalSortValue,
    getAlbumValue,
    getSearchTokens,
    normalizeString
} from './sort.js';
import { persistState, syncStateToUrl } from './state.js';

let lastVisibleData = [];
let selectedIndex = -1;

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

function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getHighlightTokens(query) {
    return [...new Set(
        String(query ?? '')
            .trim()
            .split(/\s+/)
            .filter(Boolean)
    )].sort((a, b) => b.length - a.length);
}

function appendHighlightedText(parent, text, query) {
    const source = String(text ?? '');
    const tokens = getHighlightTokens(query);

    if (!source || tokens.length === 0) {
        parent.appendChild(document.createTextNode(source));
        return;
    }

    const pattern = new RegExp(tokens.map(escapeRegExp).join('|'), 'gi');
    let lastIndex = 0;
    let match;

    while ((match = pattern.exec(source)) !== null) {
        if (match[0].length === 0) {
            pattern.lastIndex += 1;
            continue;
        }
        if (match.index > lastIndex) {
            parent.appendChild(document.createTextNode(source.slice(lastIndex, match.index)));
        }
        const mark = document.createElement('mark');
        mark.className = 'search-mark';
        mark.textContent = match[0];
        parent.appendChild(mark);
        lastIndex = match.index + match[0].length;
    }

    if (lastIndex < source.length) {
        parent.appendChild(document.createTextNode(source.slice(lastIndex)));
    }
}

function selectResult(index) {
    const items = [...document.querySelectorAll('#domainList .domain-item')];
    if (items.length === 0) return;

    selectedIndex = ((index % items.length) + items.length) % items.length;
    items.forEach((item, i) => {
        item.classList.toggle('is-selected', i === selectedIndex);
    });
    items[selectedIndex].scrollIntoView({ block: 'nearest', behavior: 'auto' });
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
        const target = event.target;
        const isTyping = target instanceof HTMLElement &&
            (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
        const isSearchFocused = target === searchInput;

        if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
            if (isTyping || !searchInput) return;
            event.preventDefault();
            searchInput.focus();
            return;
        }

        if (event.key === 'Escape') {
            if (!isSearchFocused && !domainState.query) return;
            event.preventDefault();
            hideDescTooltip();
            if (domainState.query || (searchInput && searchInput.value)) {
                domainState.query = '';
                if (searchInput) searchInput.value = '';
                syncStateToUrl();
                renderDomainList();
            }
            return;
        }

        if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && isSearchFocused) {
            const items = document.querySelectorAll('#domainList .domain-item');
            if (items.length === 0) return;
            event.preventDefault();
            if (event.key === 'ArrowDown') {
                selectResult(selectedIndex + 1);
            } else {
                selectResult(selectedIndex <= 0 ? items.length - 1 : selectedIndex - 1);
            }
            return;
        }

        if (event.key === 'Enter' && isSearchFocused && selectedIndex >= 0) {
            const selected = document.querySelectorAll('#domainList .domain-item')[selectedIndex];
            const link = selected?.querySelector('a.domain-link');
            if (link) {
                event.preventDefault();
                link.click();
            }
        }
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

    const query = domainState.query;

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

    appendHighlightedText(nameSpan, item.title || item.domain.toUpperCase(), query);

    if (item.title && item.subtitle) {
        const subtitleSpan = document.createElement('span');
        subtitleSpan.className = 'domain-subname';
        appendHighlightedText(subtitleSpan, `　〜 ${item.subtitle}`, query);
        nameSpan.appendChild(subtitleSpan);
    }

    const urlSpan = document.createElement('span');
    urlSpan.className = 'domain-url';
    appendHighlightedText(urlSpan, item.domain || '', query);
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
        const albumText = `${item.author || ''}『${getAlbumValue(item)}』 ${createAlbumIndexText(item, index)}`;
        appendHighlightedText(albumIndex, albumText, query);
        meta.appendChild(albumIndex);
    }

    const searchTokens = getSearchTokens(query);
    if (searchTokens.length > 0 && Array.isArray(item.aliases)) {
        const matchedAliases = item.aliases.filter(alias => {
            const normalizedAlias = normalizeString(alias);
            return searchTokens.some(token => normalizedAlias.includes(token));
        });

        if (matchedAliases.length > 0) {
            const aliasEl = document.createElement('div');
            aliasEl.className = 'domain-alias';
            aliasEl.appendChild(document.createTextNode('別名：'));
            matchedAliases.forEach((alias, aliasIndex) => {
                if (aliasIndex > 0) aliasEl.append(' / ');
                appendHighlightedText(aliasEl, alias, query);
            });
            meta.appendChild(aliasEl);
        }
    }

    let descToggle = null;
    let descPanel = null;

    if (item.desc) {
        const panelId = `descPanel-${item.originalIndex ?? index}`;
        descToggle = document.createElement('button');
        descToggle.type = 'button';
        descToggle.className = 'desc-toggle';
        descToggle.setAttribute('aria-expanded', 'false');
        descToggle.setAttribute('aria-label', '顯示備註');
        descToggle.title = '顯示備註';
        descToggle.setAttribute('aria-controls', panelId);

        const icon = document.createElement('span');
        icon.className = 'desc-toggle-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = 'i';
        descToggle.appendChild(icon);
        meta.appendChild(descToggle);

        descPanel = document.createElement('div');
        descPanel.className = 'domain-desc-panel';
        descPanel.id = panelId;
        descPanel.textContent = item.desc;
        descPanel.hidden = true;

        descToggle.addEventListener('click', event => {
            event.stopPropagation();
            const expanded = descToggle.getAttribute('aria-expanded') === 'true';
            const nextExpanded = !expanded;
            descToggle.setAttribute('aria-expanded', String(nextExpanded));
            descToggle.setAttribute('aria-label', nextExpanded ? '隱藏備註' : '顯示備註');
            descToggle.title = nextExpanded ? '隱藏備註' : '顯示備註';
            descPanel.hidden = !nextExpanded;
            hideDescTooltip();
        });
    }

    if (meta.childElementCount > 0) {
        li.appendChild(meta);
    }

    if (descPanel) {
        li.appendChild(descPanel);
    }

    if (item.desc) {
        li.addEventListener('mouseenter', () => {
            if (descToggle?.getAttribute('aria-expanded') === 'true') return;
            showDescTooltip(li, item.desc);
        });
        li.addEventListener('mouseleave', hideDescTooltip);
        li.addEventListener('focusin', event => {
            if (event.target instanceof Element && event.target.closest('.desc-toggle')) return;
            showDescTooltip(li, item.desc);
        });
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
        selectedIndex = -1;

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
