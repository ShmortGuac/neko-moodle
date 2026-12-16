const StudyCore = {
  day(d) {
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-');
  },
  agenda(events, items, start, days) {
    const result = events.map((e) => ({ name: e.name, at: e.timesort * 1000, event: e }));
    for (const item of items) {
      if (item.done) continue;
      if (item.type === 'task') result.push({ ...item, at: Date.parse(item.date) });
      if (item.type === 'class')
        for (let i = 0; i < days; i++) {
          const d = new Date(start);
          d.setDate(d.getDate() + i);
          if (d.getDay() === Number(item.day))
            result.push({ ...item, at: Date.parse(this.day(d) + 'T' + item.time) });
        }
    }
    return result.sort((a, b) => a.at - b.at);
  },
  reminder(item, now) {
    const mins = (item.at - now) / 60000;
    return mins > 0 && (item.type === 'class' ? [15] : [60, 1440, 4320]).find((limit) => mins <= limit);
  },
  gpa(rows) {
    const credits = rows.reduce((n, r) => n + Number(r.credits), 0);
    return credits ? rows.reduce((n, r) => n + r.credits * r.points, 0) / credits : null;
  },
};
if (typeof module !== 'undefined') module.exports = StudyCore;
