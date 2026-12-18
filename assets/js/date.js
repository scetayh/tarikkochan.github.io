import { TIME_ZONE } from './config.js';

// 太歲紀年法：歲陽（十天干）＋歲陰（十二地支），依《爾雅·釋天》名稱。
const TAISUI_STEM_NAMES = [
    '閼逢', '旃蒙', '柔兆', '強圉', '著雍',
    '屠維', '上章', '重光', '玄黓', '昭陽'
];

const TAISUI_BRANCH_NAMES = [
    '困敦', '赤奮若', '攝提格', '單閼', '執徐', '大荒落',
    '敦牂', '協洽', '涒灘', '作噩', '閹茂', '大淵獻'
];

const CHINESE_NUMERALS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function toChineseDay(value) {
    if (/^[零一二三四五六七八九十]+$/.test(String(value))) {
        return String(value);
    }

    const n = Number(value);
    if (Number.isNaN(n) || n < 1 || n > 31) {
        return String(value ?? '');
    }

    const tens = Math.floor(n / 10);
    const units = n % 10;

    const tensText = tens === 0 ? '' : (tens === 1 ? '十' : `${CHINESE_NUMERALS[tens]}十`);
    const unitsText = units === 0 ? '' : CHINESE_NUMERALS[units];
    return `${tensText}${unitsText}`;
}

export function getTaisuiYearName(year) {
    const numericYear = Number(year);
    if (!Number.isInteger(numericYear)) return String(year ?? '');

    // 公元 4 年為甲子年，以此推算歲陽與歲陰。
    const stemIndex = ((numericYear - 4) % 10 + 10) % 10;
    const branchIndex = ((numericYear - 4) % 12 + 12) % 12;
    return `${TAISUI_STEM_NAMES[stemIndex]}${TAISUI_BRANCH_NAMES[branchIndex]}`;
}

export function getLunarMonthDay(date) {
    try {
        const lunarFormatter = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
            month: 'long',
            day: 'numeric',
            timeZone: TIME_ZONE
        });

        const parts = lunarFormatter.formatToParts(date);
        const month = parts.find(part => part.type === 'month')?.value || '';
        const day = parts.find(part => part.type === 'day')?.value || '';

        return `${month}${toChineseDay(day)}`;
    } catch (error) {
        return '';
    }
}

export function getZonedParts(date) {
    const formatter = new Intl.DateTimeFormat('zh-CN', {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        timeZone: TIME_ZONE
    });

    const parts = Object.fromEntries(
        formatter.formatToParts(date).map(part => [part.type, part.value])
    );

    return {
        year: Number(parts.year),
        month: Number(parts.month),
        day: Number(parts.day),
        hours: parts.hour,
        minutes: parts.minute,
        seconds: parts.second
    };
}

export function formatDate(date) {
    const { year, month, day, hours, minutes, seconds } = getZonedParts(date);
    const taisuiYear = getTaisuiYearName(year);
    const lunarMonthDay = getLunarMonthDay(date);
    const lunarPart = lunarMonthDay ? `${taisuiYear}年${lunarMonthDay}／` : `${taisuiYear}年／`;

    return `${lunarPart}${year} 年 ${month} 月 ${day} 日 ${hours}:${minutes}:${seconds}`;
}
