// node tests for the engine. Run: node tests/engine.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = {console, Date, Math, JSON};
vm.createContext(ctx);
['data.js', 'engine.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '../src', f), 'utf8'), ctx, {filename: f}));
const GL = vm.runInContext('GL', ctx);
let pass = 0, fail = 0;
function ok(c, msg){ if (c) pass++; else { fail++; console.log('FAIL:', msg); } }
function eq(a, b, msg){ ok(JSON.stringify(a) === JSON.stringify(b), msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }

const NOW = new Date('2026-12-11T18:00:00').getTime(); // Friday
const D = n => NOW - n * GL.DAY;
function addSession(S, daysAgo, gym, type, exs){
  S.sessions.push({id: GL.uid(), status: 'done', imported: false, date: D(daysAgo), end: D(daysAgo) + 40 * 60000, gym, type, name: type,
    exercises: exs.map(([exId, w, reps, diff]) => ({exId, skipped: false, sets: reps.map((r, i) => ({w, r, diff: Array.isArray(diff) ? diff[i] : (i === reps.length - 1 ? diff : null), warm: false, done: true}))}))});
}

// ---- seeds
let S = GL.newState();
eq(S.sessions.filter(s => s.imported).length, GL.SEEDS.length, 'all seeds imported as sessions');
eq(GL.doneSessions(S).length, 0, 'imported are not counted as completed workouts');

// ---- imported-only recommendation (no auto increase)
let r = GL.recommend(S, 'chest_press', 'roefield');
eq([r.mode, r.w, r.target], ['imported', 46, 8], 'chest press starts from imported 46kg');
ok(/starting point/.test(r.text), 'imported text says starting point');
r = GL.recommend(S, 'deadlift', 'roefield');
eq([r.mode, r.w], ['imported', 100], 'deadlift starts from flagged 100kg record, not 130');
r = GL.recommend(S, 'leg_curl', 'roefield');
eq(r.w, 95, 'leg curl imported 95');

// ---- gyms: machine weights not comparable, free weights are
r = GL.recommend(S, 'chest_press', 'padiham');
eq([r.mode, r.w], ['new', null], 'machine at gym with no record: no weight suggested');
ok(/differ/.test(r.text), 'explains machine weights differ');
r = GL.recommend(S, 'bicep_curl', 'padiham');
eq([r.mode, r.w], ['imported', 12.5], 'dumbbell weights carry across gyms');
r = GL.recommend(S, 'shoulder_press', 'peters');
eq(r.w, 42.5, "Peter's shoulder press uses Peter's record");
r = GL.recommend(S, 'shoulder_press', 'roefield');
eq(r.w, 38, 'Roefield shoulder press uses Roefield record');

// ---- double progression
S = GL.newState();
addSession(S, 7, 'roefield', 'ua', [['lat_pulldown', 50, [10, 10, 10], 'moderate']]);
r = GL.recommend(S, 'lat_pulldown', 'roefield');
eq([r.mode, r.w, r.target], ['hold', 50, 11], '3x10 -> hold and aim for 11 (matches the brief example)');
ok(/Stay at 50 kg/.test(r.text) && /3 × 11/.test(r.text), 'explanation wording');

S = GL.newState();
addSession(S, 7, 'roefield', 'ua', [['lat_pulldown', 50, [12, 12, 12], 'moderate']]);
r = GL.recommend(S, 'lat_pulldown', 'roefield');
eq([r.mode, r.w, r.target], ['inc', 52.5, 8], '3x12 comfortable -> +2.5kg, reset to bottom of range');

S = GL.newState();
addSession(S, 7, 'roefield', 'ua', [['lat_pulldown', 50, [12, 12, 12], 'hard']]);
r = GL.recommend(S, 'lat_pulldown', 'roefield');
eq([r.mode, r.w], ['hold-hard', 50], '3x12 but final set hard -> hold');
ok(r.mode !== 'inc', 'never increases when last set hard');

S = GL.newState();
addSession(S, 7, 'roefield', 'ua', [['lat_pulldown', 50, [10, 9, 8], 'hard']]);
r = GL.recommend(S, 'lat_pulldown', 'roefield');
eq([r.mode, r.w, r.target], ['hold-hard', 50, 8], 'hard final set: hold and match min reps');

S = GL.newState();
addSession(S, 7, 'roefield', 'ua', [['lat_pulldown', 50, [12, 8, 6], 'moderate']]);
r = GL.recommend(S, 'lat_pulldown', 'roefield');
eq([r.mode, r.w], ['rest', 50], 'big rep drop -> hold and more rest');
ok(r.rest === 120, 'extra 30s rest');

S = GL.newState();
addSession(S, 14, 'roefield', 'ua', [['lat_pulldown', 50, [8, 6, 5], 'failed']]);
addSession(S, 7, 'roefield', 'ua', [['lat_pulldown', 50, [7, 6, 4], 'failed']]);
r = GL.recommend(S, 'lat_pulldown', 'roefield');
eq([r.mode, r.w], ['reduce', 47.5], 'two struggling sessions -> reduce one increment');

S = GL.newState();
addSession(S, 7, 'roefield', 'ua', [['lat_pulldown', 50, [8, 6, 5], 'failed']]);
r = GL.recommend(S, 'lat_pulldown', 'roefield');
eq([r.mode, r.w], ['rest', 50], 'single failure -> hold with more rest, no reduction');

S = GL.newState();
addSession(S, 7, 'roefield', 'ua', [['lat_pulldown', 50, [12, 12], 'easy']]);
r = GL.recommend(S, 'lat_pulldown', 'roefield');
ok(r.mode !== 'inc', 'incomplete sets (2 of 3) never trigger an increase');

// new session start never bumps weight on its own
S = GL.newState();
addSession(S, 7, 'roefield', 'ua', [['chest_press', 46, [9, 9, 8], 'moderate']]);
r = GL.recommend(S, 'chest_press', 'roefield');
eq([r.mode, r.w, r.target], ['hold', 46, 9], 'real session beats imported; hold and +1 rep');

// three-session decline
S = GL.newState();
addSession(S, 21, 'roefield', 'ua', [['seated_row', 55, [12, 12, 11], 'moderate']]);
addSession(S, 14, 'roefield', 'ua', [['seated_row', 55, [11, 10, 10], 'moderate']]);
addSession(S, 7, 'roefield', 'ua', [['seated_row', 55, [10, 9, 8], 'moderate']]);
r = GL.recommend(S, 'seated_row', 'roefield');
eq(r.flag, 'dip', 'declining over 3 sessions is flagged');

// lighter day never increases
S = GL.newState();
addSession(S, 7, 'roefield', 'ua', [['lat_pulldown', 50, [12, 12, 12], 'easy']]);
r = GL.recommend(S, 'lat_pulldown', 'roefield', {lighter: true, sets: 2});
eq([r.mode, r.w, r.n], ['hold', 50, 2], 'lighter day holds weight and uses 2 sets');

// bodyweight
S = GL.newState();
addSession(S, 7, 'home', 'abs', [['pushup', 0, [25, 25, 25], 'easy']]);
r = GL.recommend(S, 'pushup', 'home');
eq([r.mode, r.w], ['hold', 0], 'bodyweight top of range holds (no increment)');

// ---- session picking and building
S = GL.newState();
eq(GL.pickSession(S, 'roefield', NOW).type, 'ua', 'first session is Upper A');
S = GL.newState();
addSession(S, 4, 'roefield', 'ua', [['chest_press', 46, [8, 8, 8], 'moderate']]);
eq(GL.pickSession(S, 'roefield', NOW).type, 'la', 'after Upper A comes Lower A');
S = GL.newState();
addSession(S, 1, 'roefield', 'ua', [['chest_press', 46, [8, 8, 8], 'moderate']]);
addSession(S, 0.5, 'roefield', 'la', [['leg_press', 125, [12, 12, 12], 'moderate']]);
let p = GL.pickSession(S, 'roefield', NOW);
eq(p.type, 'ub', 'rotation: Upper B after Lower A');
S = GL.newState();
addSession(S, 3, 'roefield', 'ua', [['chest_press', 46, [8, 8, 8], 'moderate']]);
addSession(S, 1, 'roefield', 'la', [['leg_press', 125, [12, 12, 12], 'moderate'], ['leg_curl', 95, [12, 12, 12], 'moderate']]);
// next would be ub: fine. Now force lower-next while legs trained yesterday:
S = GL.newState();
addSession(S, 3, 'roefield', 'ub', [['db_incline', 20, [10, 10, 10], 'moderate']]);
addSession(S, 1, 'roefield', 'ua', [['chest_press', 46, [8, 8, 8], 'moderate']]);
// last = ua -> next la; legs not trained -> la
eq(GL.pickSession(S, 'roefield', NOW).type, 'la', 'lower next when legs fresh');
S = GL.newState();
addSession(S, 1, 'roefield', 'lb', [['deadlift', 100, [5, 5, 5], 'moderate']]);
addSession(S, 0.3, 'roefield', 'ua', [['chest_press', 46, [8, 8, 8], 'moderate']]); // user did ua after lb -> next la but legs <36h
p = GL.pickSession(S, 'roefield', NOW);
ok(GL.TYPES[p.type].lower === false && /legs recently/.test(p.why), 'legs trained recently -> upper session with explanation: ' + p.type);
p = GL.pickSession(GL.newState(), 'home', NOW);
eq(p.type, 'abs', 'home gym -> abs');
S = GL.newState();
addSession(S, 12, 'roefield', 'ua', [['chest_press', 46, [8, 8, 8], 'moderate']]);
ok(GL.pickSession(S, 'roefield', NOW).lighter, 'long gap -> lighter ease-back');

S = GL.newState();
let b = GL.build(S, 'ua', 'roefield', 45);
ok(b.exercises.length >= 5 && b.minutes <= 45, '45 min Upper A fits: ' + b.exercises.length + ' ex, ' + b.minutes + ' min');
eq(b.exercises[0].exId, 'chest_press', 'chest priority first');
b = GL.build(S, 'ua', 'padiham', 45);
ok(!b.exercises.some(e => e.exId === 'shoulder_press'), 'no shoulder press machine at Padiham');
ok(b.exercises.some(e => e.exId === 'db_shoulder_press') || b.exercises.some(e => e.exId === 'db_lateral'), 'alternative substituted at Padiham');
ok(b.notes.some(n => /not available at Padiham/.test(n)), 'substitution explained');
let b20 = GL.build(S, 'ua', 'roefield', 20), b60 = GL.build(S, 'ua', 'roefield', 60);
ok(b20.minutes <= 20 && b20.exercises.length >= 2, '20 min fits: ' + b20.minutes);
ok(b60.exercises.length > b20.exercises.length, '60 min has more exercises');
ok(GL.build(S, 'ua', 'roefield', 45, {lighter: true}).exercises.every(e => e.sets.length === 2), 'lighter = 2 sets');
b = GL.build(S, 'abs', 'home', 30);
ok(b.exercises.length === 3, 'home abs has 3 exercises');

// short on time
S = GL.newState();
let ses = {exercises: GL.build(S, 'ua', 'roefield', 60).exercises};
ses.exercises[0].sets[0].done = true;
let res = GL.shortOnTime(S, ses, 15);
ok(res.left <= 15 || res.dropped > 0, 'short on time trims remaining work');
ok(!ses.exercises[0].skipped, 'started exercise is never dropped');

// ---- muscle status
S = GL.newState();
addSession(S, 1, 'roefield', 'la', [['leg_press', 125, [12, 12, 12], 'moderate']]);
let st = GL.muscleStatus(S, NOW);
ok(st.Quads.state !== 'ready' && st.Chest.state === 'ready', 'quads recovering, chest ready');

// ---- safety
ok(GL.safety({symptoms: ['Chest pain or tightness'], fatigue: 1}).stop, 'symptoms -> stop');
ok(!GL.safety({symptoms: [], sleep: 4, energy: 4, soreness: 2, fatigue: 2}).lighter, 'good check-in -> normal');
ok(GL.safety({symptoms: [], sleep: 2, energy: 4, soreness: 2, fatigue: 2}).lighter, 'poor sleep -> lighter');

// ---- PRs and stats
S = GL.newState();
addSession(S, 14, 'roefield', 'ua', [['chest_press', 46, [8, 8, 8], 'moderate']]);
addSession(S, 7, 'roefield', 'ua', [['chest_press', 50, [8, 8, 8], 'moderate']]);
let prs = GL.prs(S);
ok(prs.length >= 1 && prs[0].w === 50, 'PR detected above imported baseline');
ok(!prs.some(p => p.w === 46), 'matching the imported record is not a PR');
let ws = GL.weekSets(S, NOW);
eq(ws.Chest, 0, 'no sets this week yet');
addSession(S, 0.1, 'roefield', 'ua', [['chest_press', 47.5, [8, 8, 8], 'moderate']]);
ws = GL.weekSets(S, NOW);
eq([ws.Chest, ws.Triceps], [3, 1.5], 'weekly sets primary + half secondary');
eq(GL.series(S, 'chest_press', 'roefield').length, 3, 'series has 3 points');

// trend
S = GL.newState();
S.body = [{date: D(21), weight: 86}, {date: D(14), weight: 85.5}, {date: D(7), weight: 85}, {date: D(0), weight: 84.5}];
let t = GL.trend(S, NOW);
ok(Math.abs(t.perWeek + 0.5) < 0.05 && t.latest === 84.5, 'weight trend -0.5 kg/week');
eq(GL.kgToStLb(85.7), '13 st 7 lb', 'stone conversion');


// ---- editable templates, swaps, skips (added in v1.1)
(function(){
  let S = GL.newState();
  eq(S.templates.ua[0], 'chest_press', 'templates default to built-in sessions');
  let b = GL.build(S, 'ua', 'roefield', 60, {swaps: {chest_press: 'bench_bb'}});
  eq(b.exercises[0].exId, 'bench_bb', 'swap replaces chest press with barbell bench press');
  eq(b.exercises[0].from, 'chest_press', 'swapped exercise remembers the template slot');
  ok(b.exercises[0].rec.w === null, 'no history for the new exercise, so no invented weight');
  b = GL.build(S, 'ua', 'roefield', 60, {skip: ['chest_press']});
  ok(!b.exercises.some(e => e.exId === 'chest_press'), 'skip removes an exercise for today');
  S.templates.ua[0] = 'bench_bb';
  b = GL.build(S, 'ua', 'roefield', 45);
  eq(b.exercises[0].exId, 'bench_bb', 'edited template drives the plan');
  ok(S.lib.chest_press.alt.includes('bench_bb') && S.lib.chest_press.alt.includes('smith_bench'), 'chest press offers bench press alternatives');
  // old saved data gets new alternatives and templates without losing edits
  let old = GL.newState(); delete old.templates; old.lib.chest_press.alt = ['db_incline']; old.lib.chest_press.inc = 5; delete old.lib.bench_bb;
  old = GL.fixState(old);
  ok(old.lib.chest_press.alt.includes('bench_bb') && old.lib.chest_press.inc === 5 && old.lib.bench_bb && old.templates.ua.length === 7, 'fixState migrates old data and keeps user edits');
  console.log(pass + ' passed, ' + fail + ' failed (after v1.1 tests)');
  process.exit(fail ? 1 : 0);
})();
