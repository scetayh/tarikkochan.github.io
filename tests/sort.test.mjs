import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_ALBUM } from '../assets/js/config.js';
import {
    domainState,
    compareDomainItems,
    getFilteredDomainData,
    getStableTrackIndex,
    getAlbumLocalSortValue,
    prepareDomainData,
    matchesQuery,
    isValidSortKey,
    isValidDirection,
    isValidFilter
} from '../assets/js/sort.js';

function resetState(overrides = {}) {
    domainState.rawData = [];
    domainState.sortKey = 'original';
    domainState.sortDirection = 'asc';
    domainState.filterMode = 'all';
    domainState.query = '';
    Object.assign(domainState, overrides);
}

const sample = [
    { title: '乙', subtitle: 'Second', domain: 'b.example.com', enabled: true, album: '', index: '', desc: '2024 note' },
    { title: '甲', subtitle: 'First', domain: 'a.example.com', enabled: false, album: '', index: '', desc: '' },
    { title: '丙', subtitle: 'Third', domain: 'c.example.com', enabled: true, album: 'Album X', index: '2', author: 'Author A', desc: '' },
    { title: '丁', subtitle: 'Fourth', domain: 'd.example.com', enabled: true, album: 'Album X', index: '1', author: 'Author A', desc: '' }
];

test('prepareDomainData assigns originalIndex and album local order', () => {
    const prepared = prepareDomainData(sample);
    assert.deepEqual(prepared.map(item => item.originalIndex), [0, 1, 2, 3]);
    assert.deepEqual(prepared.map(item => item.albumLocalOrder), [1, 2, 2, 1]);
});

test('default album items are counted within the default album', () => {
    const prepared = prepareDomainData(sample);
    assert.equal(getAlbumLocalSortValue(prepared[0]), 1);
    assert.equal(getAlbumLocalSortValue(prepared[1]), 2);
    assert.equal(getAlbumLocalSortValue(prepared[2]), 2);
    assert.equal(getAlbumLocalSortValue(prepared[3]), 1);
});

test('explicit album index wins for display track index', () => {
    const prepared = prepareDomainData(sample);
    assert.equal(getStableTrackIndex(prepared[2]), 2);
    assert.equal(getStableTrackIndex(prepared[0]), 1);
});

test('original sort respects direction', () => {
    resetState({ rawData: sample, sortKey: 'original', sortDirection: 'asc' });
    assert.deepEqual(getFilteredDomainData().sort(compareDomainItems).map(item => item.title), ['乙', '甲', '丙', '丁']);

    domainState.sortDirection = 'desc';
    assert.deepEqual(getFilteredDomainData().sort(compareDomainItems).map(item => item.title), ['丁', '丙', '甲', '乙']);
});

test('domain sort is case-insensitive and reversible', () => {
    resetState({ rawData: sample, sortKey: 'domain', sortDirection: 'asc' });
    assert.deepEqual(getFilteredDomainData().sort(compareDomainItems).map(item => item.domain), [
        'a.example.com', 'b.example.com', 'c.example.com', 'd.example.com'
    ]);

    domainState.sortDirection = 'desc';
    assert.deepEqual(getFilteredDomainData().sort(compareDomainItems).map(item => item.domain), [
        'd.example.com', 'c.example.com', 'b.example.com', 'a.example.com'
    ]);
});

test('album sort orders by album then local index', () => {
    resetState({ rawData: sample, sortKey: 'album', sortDirection: 'asc' });
    const ordered = getFilteredDomainData().sort(compareDomainItems);
    assert.deepEqual(ordered.map(item => item.title), ['乙', '甲', '丁', '丙']);
});

test('enabled sort keeps enabled entries first regardless of direction', () => {
    resetState({ rawData: sample, sortKey: 'enabled', sortDirection: 'asc' });
    assert.deepEqual(getFilteredDomainData().sort(compareDomainItems).map(item => item.title), ['乙', '丙', '丁', '甲']);

    domainState.sortDirection = 'desc';
    const descOrdered = getFilteredDomainData().sort(compareDomainItems).map(item => item.title);
    assert.equal(descOrdered.at(-1), '甲');
});

test('filters by enabled state and keeps full album numbering', () => {
    resetState({ rawData: sample, filterMode: 'enabled' });
    const visible = getFilteredDomainData();
    assert.equal(visible.length, 3);
    assert.ok(visible.every(item => item.enabled !== false));

    const dItem = visible.find(item => item.title === '丁');
    assert.equal(dItem.albumLocalOrder, 1);

    domainState.filterMode = 'disabled';
    assert.deepEqual(getFilteredDomainData().map(item => item.title), ['甲']);
});

test('search matches title, subtitle, domain, author, album and desc case-insensitively', () => {
    const prepared = prepareDomainData(sample);
    assert.equal(matchesQuery(prepared[0], 'B.EXAMPLE'), true);
    assert.equal(matchesQuery(prepared[0], 'second'), true);
    assert.equal(matchesQuery(prepared[2], 'author a'), true);
    assert.equal(matchesQuery(prepared[2], 'album x'), true);
    assert.equal(matchesQuery(prepared[0], '2024'), true);
    assert.equal(matchesQuery(prepared[0], 'nothing-here'), false);
    assert.equal(matchesQuery(prepared[0], '   '), true);
});

test('search matches aliases, multiple tokens, NFKC variants, and highlights-friendly queries', () => {
    const item = { ...prepareDomainData(sample)[0], aliases: ['Music', '音楽'] };
    assert.equal(matchesQuery(item, 'music'), true);
    assert.equal(matchesQuery(item, '音楽'), true);
    assert.equal(matchesQuery(item, 'second music'), true);
    assert.equal(matchesQuery(item, 'second missing'), false);
    assert.equal(matchesQuery(item, 'ｍｕｓｉｃ'), true);
});

test('search combines with filter mode', () => {
    resetState({ rawData: sample, filterMode: 'enabled', query: 'ア' });
    assert.equal(getFilteredDomainData().length, 0);

    domainState.query = 'example';
    assert.equal(getFilteredDomainData().length, 3);
});

test('query matching falls back to default album name', () => {
    const item = prepareDomainData(sample)[0];
    assert.equal(matchesQuery(item, DEFAULT_ALBUM.slice(0, 4)), true);
});

test('state validators reject unknown values', () => {
    assert.equal(isValidSortKey('album'), true);
    assert.equal(isValidSortKey('nope'), false);
    assert.equal(isValidDirection('desc'), true);
    assert.equal(isValidDirection('down'), false);
    assert.equal(isValidFilter('disabled'), true);
    assert.equal(isValidFilter('archived'), false);
});
