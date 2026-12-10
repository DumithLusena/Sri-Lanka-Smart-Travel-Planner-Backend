'use strict';

const dates = require('../../src/utils/dates');
const { detectImageType } = require('../../src/utils/imageType');

describe('dates', () => {
  test.each([
    ['2026-01-01', '2026-01-01', 1],
    ['2026-01-01', '2026-01-10', 10],
    ['2024-02-28', '2024-03-01', 3],
    ['2025-12-31', '2026-01-01', 2],
  ])('daysBetweenInclusive %s to %s', (start, end, days) => {
    expect(dates.daysBetweenInclusive(start, end)).toBe(days);
  });

  test.each([
    ['2026-01-31', 1, '2026-02-01'],
    ['2024-02-28', 1, '2024-02-29'],
    ['2026-01-01', -1, '2025-12-31'],
  ])('addDays %s + %i', (date, n, expected) => {
    expect(dates.addDays(date, n)).toBe(expected);
  });

  test.each([
    ['2025-12-31', 'upcoming'],
    ['2026-01-01', 'ongoing'],
    ['2026-01-10', 'ongoing'],
    ['2026-01-11', 'completed'],
  ])('tripStatus on %s is %s', (today, status) => {
    expect(dates.tripStatus('2026-01-01', '2026-01-10', today)).toBe(status);
  });

  test('converts between MySQL and ISO timestamps', () => {
    expect(dates.toIso('2026-01-02 08:00:00.123')).toBe('2026-01-02T08:00:00.123Z');
    expect(dates.toMysqlDateTime('2026-01-02T13:30:00.123+05:30')).toBe('2026-01-02 08:00:00.123');
    expect(dates.toIso(null)).toBeNull();
    expect(dates.toMysqlDateTime('not a date')).toBeNull();
  });
});

describe('detectImageType', () => {
  const pad = (bytes) => Buffer.concat([Buffer.from(bytes), Buffer.alloc(12)]);

  test.each([
    ['jpeg', 'jpeg', pad([0xff, 0xd8, 0xff])],
    ['png', 'png', pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    ['webp', 'webp', Buffer.from('RIFF0000WEBP')],
    ['a script as null', null, Buffer.from('<script>alert(1)</script>')],
    ['a file that is too short as null', null, Buffer.from([0xff, 0xd8, 0xff])],
    ['a non-buffer as null', null, 'not a buffer'],
  ])('detects %s', (_name, expected, input) => {
    expect(detectImageType(input)).toBe(expected);
  });
});
