import test from 'node:test';
import assert from 'node:assert/strict';

import {
    toChineseDay,
    getTaisuiYearName,
    getLunarMonthDay,
    getZonedParts,
    formatDate
} from '../assets/js/date.js';

test('toChineseDay converts numeric days and passes through Chinese numerals', () => {
    assert.equal(toChineseDay('1'), '一');
    assert.equal(toChineseDay('10'), '十');
    assert.equal(toChineseDay('11'), '十一');
    assert.equal(toChineseDay('20'), '二十');
    assert.equal(toChineseDay('31'), '三十一');
    assert.equal(toChineseDay('十七'), '十七');
    assert.equal(toChineseDay('初十'), '初十');
});

test('getTaisuiYearName computes 太歲紀年 for any year', () => {
    assert.equal(getTaisuiYearName(1984), '閼逢困敦');
    assert.equal(getTaisuiYearName(2025), '旃蒙大荒落');
    assert.equal(getTaisuiYearName(2026), '柔兆敦牂');
    assert.equal(getTaisuiYearName(2027), '強圉協洽');
    assert.equal(getTaisuiYearName(2028), '著雍涒灘');
    assert.equal(getTaisuiYearName(2029), '屠維作噩');
    assert.equal(getTaisuiYearName(2034), '閼逢攝提格');
    assert.equal(getTaisuiYearName(2035), '旃蒙單閼');
});

test('getZonedParts converts UTC to Asia/Shanghai time', () => {
    const parts = getZonedParts(new Date('2026-01-01T00:00:00Z'));
    assert.deepEqual(parts, {
        year: 2026,
        month: 1,
        day: 1,
        hours: '08',
        minutes: '00',
        seconds: '00'
    });
});

test('formatDate includes Gregorian date in Asia/Shanghai timezone', () => {
    const formatted = formatDate(new Date('2026-07-06T12:00:00Z'));
    assert.match(formatted, /2026 年 7 月 6 日 20:00:00$/);
    assert.ok(formatted.startsWith('柔兆敦牂年'));
    assert.ok(formatted.includes('／'));
});

test('getLunarMonthDay returns a non-empty string in environments with Chinese calendar support', () => {
    const lunar = getLunarMonthDay(new Date('2026-02-17T04:00:00Z'));
    assert.equal(typeof lunar, 'string');
    assert.ok(lunar.length > 0);
});
