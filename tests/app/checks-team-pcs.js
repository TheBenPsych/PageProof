// Ben, 2026-11-30: team PCs, one row each (see TEAM-PCS.md). Each row says what PageProof should
// pick by itself on that computer and how much it does at once. Runs without a browser.
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { navigator: {}, globalThis: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../extension/ui/hardware.js'), 'utf8') + '\n;globalThis.H = { ppHwAuto, ppHwLimits, ppHwTrim, ppGentleLimits };', ctx);
const { ppHwAuto, ppHwLimits, ppHwTrim, ppGentleLimits } = ctx.globalThis.H;
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
// threads = what the browser reports (logical processors); memGB = installed, rounded; freeGB = free right now.
const PCS = [
  { name: 'Team laptop 1: Lenovo LOQ 15ARP9, Ryzen 5 7235HS 4 cores/8 threads, 12 GB, RTX 3050 + built-in Radeon',
    threads: 8, memGB: 12, freeGB: 2.5, want: 'Normal', checks: 2, tabs: 2 },
];
// The rules around the edges, so a change to one PC's row can't quietly move the others.
ok(ppHwAuto(8, 16, true) === 'Strong', '4 cores/8 threads with 16 GB: Strong');
ok(ppHwAuto(12, 12, true) === 'Strong', '6 cores/12 threads with 12 GB: Strong');
ok(ppHwAuto(8, 12, true) === 'Normal', '4 cores/8 threads with 12 GB: Normal');
ok(ppHwAuto(8, 8, false) === 'Strong', 'Memory not known (Firefox): the old rule stays');
ok(ppHwAuto(4, 8, true) === 'Normal' && ppHwAuto(2, 4, true) === 'Light', 'Small PCs unchanged');
const t1 = ppHwTrim(ppHwLimits('Strong', 16, 32), 2), t2 = ppHwTrim(ppHwLimits('Strong', 16, 32), 1), t3 = ppHwTrim(ppHwLimits('Strong', 16, 32), 8);
ok(t1.tabs === 2 && t1.checks === 2 && t1.trim, 'Strong PC with 2 GB free: 2 tabs, 2 checks for now');
ok(t2.tabs === 1 && t2.checks === 1 && t2.dl >= 2, 'Strong PC with 1 GB free: 1 tab, 1 check, still searching');
ok(t3.checks === ppHwLimits('Strong', 16, 32).checks && !t3.trim, 'Plenty free: no change');
for (const p of PCS) {
  const level = ppHwAuto(p.threads, p.memGB, true), L = ppHwTrim(ppHwLimits(level, p.threads, p.memGB), p.freeGB), G = ppGentleLimits(p.threads, L, level);
  ok(level === p.want && L.checks === p.checks && L.tabs === p.tabs, p.name + ': ' + level + ', ' + L.checks + ' checks, ' + L.tabs + ' tabs, while in use ' + G.checks + ' check' + (G.gpu ? ' + separate graphics card' : '') + (G.rest ? ' with rests' : ''));
}
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
