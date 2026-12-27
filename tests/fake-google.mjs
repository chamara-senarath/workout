// Runs the real script/Code.gs against an in-memory copy of the tracker layout.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
const LP = 'Linear progression (LP)', AP = 'Ascending pyramid (AP)';
const A = '10/10/10/10', B = '18/16/14', C = '10/10/10', D = '12/10/8/6';
const days = {
  'Day 1': [['Barbell Bench Press',LP,A,1,2],['Lat Pulldown',LP,A,1,2],['Incline Dumbbell Press',LP,A,0,2],['Cable Row',AP,B,0,1],['Cable Crossover',LP,'12/12/12',0,1],['Hyperextension',LP,C,0,1,'','Yes','Yes'],['T-Bar Row',AP,B,1,1,'Cable Row, Wide Elbows'],['Cable Lat Pullover',AP,B,0,1],['Lying Leg Raises',LP,A,0,2,'','','Yes']],
  'Day 2': [['Barbell Squat',AP,D,1,2],['Leg Press',LP,A,1,2],['Cable Lateral Raise',AP,'18/16/14/12/10',0,1]],
  'Day 3': [['Barbell Overhead Press',LP,A,1,2],['Dumbbell Curl',AP,'18/16/14/12',0,1,'Barbell Curl'],['Incline Dumbbell Curl',AP,B,0,1,'Incline Cable Curl'],['Dumbbell Lateral Raise',AP,'12/10/8/6/4',1,2,'Cable Lateral Raise'],
    ['EZ Bar Preacher Curl',LP,C,0,1],['EZ Bar Skull Crusher',AP,D,1,2],['Forearm Wrist Curls',AP,B,0,1],['Cable Face Pull',AP,'12/10/8',0,1],['Pole Tricep Pushdown',LP,C,0,1],['Lying Leg Raises',LP,A,0,2,'','','Yes']],
  'Day 4': [['Lat Pulldown',LP,A,1,2],['Leg Press',AP,'18/16/14/12',0,2]],
};
const RPE = [6,7,8,9,9];
const fmt = s => s.split('/').join(' / ');
export function makeGoogle() {
  const tabs = { Plan: [[],[],[]], Sessions: Array.from({ length: 9 }, () => []), 'Workout log': Array.from({ length: 7 }, () => []) };
  for (const [day, xs] of Object.entries(days)) xs.forEach(([n,p,r,w,rest,alt='',opt='',bw=''], i) =>
    tabs.Plan.push([day,'Split',i+1,n,alt,p,w,w?'4 to 6':'',fmt(r),RPE.slice(0,r.split('/').length).join(' / '),rest,rest+1,opt,bw,n.endsWith('Curl')&&n.includes('Dumbbell')?'Reps are both arms combined':'']));
  for (let i = 0; i < 24; i++) {
    const id = 'S' + String(i+1).padStart(2,'0');
    tabs.Sessions.push([id, Math.floor(i/4)+1, `Day ${i%4+1}`,'','x',90,'','=F','=F','=F','']);
    for (let k = 0; k < 10; k++) { const r = Array(23).fill(''); r[0]=id; r[1]='=B'; r[3]='=D'; r[20]='=U'; r[21]='=V'; tabs['Workout log'].push(r); }
  }
  const formats = {}, writes = [];
  const sheet = name => ({
    getLastRow: () => tabs[name].length,
    getRange(r, c, nr = 1, nc = 1) {
      const put = (i, j, v) => {
        const f = formats[`${name}:${i}:${j}`];
        if (typeof v === 'string' && v[0] === "'") v = v.slice(1);
        else if (typeof v === 'string' && f !== '@' && /^\d+ \/ \d+( \/ \d+)?$/.test(v)) throw new Error('Sheets would turn this into a date: ' + v);
        while ((tabs[name][i-1] ??= []).length < j) tabs[name][i-1].push('');
        tabs[name][i-1][j-1] = v; writes.push([name, i, j]);
      };
      const range = {
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => {
          const v = tabs[name][r+i-1]?.[c+j-1] ?? '';
          return formats[`${name}:${r+i}:${c+j}`] === 'dd mmm yyyy' && typeof v === 'number' ? new ctx.Date(Date.UTC(1899,11,30) + v*864e5) : v;
        })),
        setValues(v) { if (v.length !== nr || v.some(x => x.length !== nc)) throw new Error('Size mismatch'); v.forEach((x,i) => x.forEach((y,j) => put(r+i,c+j,y))); return range; },
        setValue(v) { put(r, c, v); return range; },
        setNumberFormat(f) { for (let i=0;i<nr;i++) for (let j=0;j<nc;j++) formats[`${name}:${r+i}:${c+j}`]=f; return range; },
      };
      return range;
    },
  });
  const props = {};
  const ctx = vm.createContext({
    console: { log() {} },
    SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({ getSheetByName: n => tabs[n] ? sheet(n) : null, getSpreadsheetTimeZone: () => 'UTC' }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: randomUUID, formatDate: d => d.toISOString().slice(0, 10) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) },
  });
  ctx.Date = vm.runInContext('Date', ctx);
  vm.runInContext(readFileSync(new URL('../script/Code.gs', import.meta.url), 'utf8'), ctx);
  return { ctx, tabs, writes, props, post: body => ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text };
}
