import assert from 'node:assert/strict';
import test from 'node:test';
import { greeting, occasion } from '../public/greeting.mjs';

const cases = [
  [2026, 12, 25, 'winter', 'christmas'],
  [2027, 1, 1, 'winter', 'newyear'],
  [2027, 2, 6, 'winter', 'springfestival'],
  [2026, 9, 25, 'autumn', 'midautumn'],
  [2026, 12, 8, 'winter', ''],
  [2026, 4, 12, 'spring', ''],
  [2026, 7, 11, 'summer', ''],
  [2026, 11, 12, 'autumn', ''],
];

test('visitor-local calendar, festive and seasonal greetings in both languages', () => {
  for (const [year, month, day, season, festival] of cases) {
    const date = new Date(year, month - 1, day, 9);
    assert.deepEqual(occasion(date), { season, festival });
    assert.notEqual(greeting(date, 'zh', () => 0), greeting(date, 'en', () => 0));
    for (const locale of ['zh', 'en']) {
      for (const hour of [0, 5, 7, 11, 13, 18, 23]) {
        date.setHours(hour);
        for (const value of [0, .25, .5, .75, .999]) {
          assert.ok(greeting(date, locale, () => value)?.trim(), [locale, date, value].join(' '));
        }
      }
    }
  }
});
