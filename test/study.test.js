const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../renderer/js/study-core');
test('credit weighted GPA and empty semester', () => {
  assert.equal(C.gpa([]), null);
  assert.equal(
    C.gpa([
      { points: '4', credits: '3' },
      { points: '2', credits: '1' },
    ]),
    3.5,
  );
});
test('weekly recurrence crosses year, excludes completed tasks, merges Moodle in order', () => {
  const first = new Date(2025, 11, 29);
  const items = [
    { type: 'class', day: '1', time: '08:00' },
    { type: 'task', done: true, date: '2025-12-29T09:00' },
    { type: 'task', date: '2025-12-29T12:00' },
  ];
  const agenda = C.agenda([{ timesort: first.getTime() / 1000 }], items, first, 14);
  assert.equal(agenda.length, 4);
  assert.equal(agenda[2].type, 'task');
  assert.equal(C.day(new Date(agenda[3].at)), '2026-01-05');
});
test('reminders use nearest threshold and skip expired items', () => {
  for (const [mins, result] of [
    [4321, undefined],
    [4320, 4320],
    [1440, 1440],
    [55, 60],
    [0, false],
  ])
    assert.equal(C.reminder({ at: mins * 60000 }, 0), result);
  assert.equal(C.reminder({ type: 'class', at: 900000 }, 0), 15);
});
