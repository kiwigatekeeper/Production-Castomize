// =====================================================
//  THE CALCULATIONS
//  Same logic as the Excel model, plus:
//  - a check that the day really fits in the shift(s)
//  - a "staggered" pattern
//  - more than one shift per day
// =====================================================

function toMinutes(hhmm) {
  let parts = String(hhmm).split(":");
  return Number(parts[0]) * 60 + Number(parts[1] || 0);
}

function shiftLength(s) {
  let length = toMinutes(s.shiftEnd) - toMinutes(s.shiftStart);
  if (length <= 0) length = length + 24 * 60;   // shift that ends after midnight
  return length;
}

function totals(s) {
  let printerSteps = s.steps.filter(function(st) { return st.where === "printer"; });
  let sideSteps = s.steps.filter(function(st) { return st.where === "side"; });

  let manualPerPrinter = 0;     // minutes of work at ONE printer, per cycle
  let machinePerCycle = 0;      // minutes the printer runs on its own, per cycle
  printerSteps.forEach(function(st) {
    manualPerPrinter = manualPerPrinter + num(st.manual);
    machinePerCycle = machinePerCycle + num(st.machine);
  });

  let sidePerCast = 0;          // minutes of side tasks for ONE cast
  sideSteps.forEach(function(st) {
    sidePerCast = sidePerCast + num(st.manual) / Math.max(1, num(st.castsPerRun));
  });

  return {
    printerSteps: printerSteps,
    sideSteps: sideSteps,
    manualPerPrinter: manualPerPrinter,
    machinePerCycle: machinePerCycle,
    sidePerCast: sidePerCast
  };
}

function num(value) {
  let n = Number(value);
  return isNaN(n) ? 0 : n;
}

// -----------------------------------------------------
//  The day timeline for ONE person looking after
//  "printersPerPerson" printers.
//  Gives back when everything is finished (in minutes
//  after the shift starts) and one row per step.
// -----------------------------------------------------
function timeline(s, printersPerPerson) {
  let t = totals(s);
  let steps = t.printerSteps;
  let cycles = Math.max(1, Math.round(num(s.cyclesPerDay)));
  let rows = [];

  if (printersPerPerson <= 0 || steps.length === 0) {
    return { end: 0, rows: rows };
  }

  if (s.pattern === "batch") {
    // Like the Excel: step 1 on every printer, wait for the machines, then step 2...
    let clock = 0;
    for (let c = 1; c <= cycles; c++) {
      steps.forEach(function(st) {
        let start = clock;
        let manualEnd = start + num(st.manual) * printersPerPerson;
        let machineEnd = manualEnd + num(st.machine);
        rows.push({ cycle: c, name: st.name, start: start, manualEnd: manualEnd, machineEnd: machineEnd });
        clock = machineEnd;
      });
    }
    return { end: clock, rows: rows };
  }

  // "staggered": every printer follows its own steps.
  // The person always goes to the printer that has been waiting the longest.
  let jobs = [];
  for (let c = 1; c <= cycles; c++) {
    steps.forEach(function(st) { jobs.push({ cycle: c, step: st }); });
  }

  let readyAt = [];     // when each printer is ready for its next manual step
  let nextJob = [];     // which job each printer is at
  for (let p = 0; p < printersPerPerson; p++) {
    readyAt.push(0);
    nextJob.push(0);
  }

  let personFree = 0;
  let rowByJob = jobs.map(function(job) {
    return { cycle: job.cycle, name: job.step.name, start: Infinity, manualEnd: 0, machineEnd: 0 };
  });

  let jobsLeft = printersPerPerson * jobs.length;
  while (jobsLeft > 0) {
    // pick the printer that is ready first
    let best = -1;
    for (let p = 0; p < printersPerPerson; p++) {
      if (nextJob[p] < jobs.length && (best === -1 || readyAt[p] < readyAt[best])) {
        best = p;
      }
    }
    let j = nextJob[best];
    let st = jobs[j].step;
    let start = Math.max(personFree, readyAt[best]);
    let manualEnd = start + num(st.manual);
    let machineEnd = manualEnd + num(st.machine);

    personFree = manualEnd;
    readyAt[best] = machineEnd;
    nextJob[best] = j + 1;
    jobsLeft = jobsLeft - 1;

    let row = rowByJob[j];
    row.start = Math.min(row.start, start);
    row.manualEnd = Math.max(row.manualEnd, manualEnd);
    row.machineEnd = Math.max(row.machineEnd, machineEnd);
  }

  let end = Math.max(personFree, Math.max.apply(null, readyAt));
  return { end: end, rows: rowByJob };
}

// The most printers one person can run while still finishing inside the day
function maxPrintersThatFit(s) {
  let windowMin = shiftLength(s) * Math.max(1, num(s.shiftsPerDay));
  let best = 0;
  for (let pp = 1; pp <= 2000; pp++) {
    if (timeline(s, pp).end <= windowMin) {
      best = pp;
    } else {
      break;
    }
  }
  return best;
}

// -----------------------------------------------------
//  RESULTS for the current setup
// -----------------------------------------------------
function simulate(s) {
  let t = totals(s);
  let shifts = Math.max(1, Math.round(num(s.shiftsPerDay)));
  let staffPerShift = Math.max(0, Math.round(num(s.staffPerShift)));
  let printers = Math.max(0, Math.round(num(s.printers)));
  let printersPerCast = Math.max(1, num(s.printersPerCast));
  let cycles = Math.max(1, Math.round(num(s.cyclesPerDay)));

  let lengthMin = shiftLength(s);
  let windowMin = lengthMin * shifts;
  let productivePerPerson = Math.max(0, lengthMin - num(s.breakMinutes));
  let daysPerMonth = num(s.daysPerWeek) * num(s.weeksPerMonth);

  let printersPerPerson = staffPerShift > 0 ? Math.ceil(printers / staffPerShift) : 0;
  let maxFit = maxPrintersThatFit(s);
  let dayFits = printersPerPerson <= maxFit;

  // if the day doesn't fit, only some printers can finish a full cycle
  let usablePerPerson = Math.min(printersPerPerson, maxFit);
  let usablePrinters = Math.min(printers, usablePerPerson * staffPerShift);

  let printedPerDay = usablePrinters / printersPerCast * cycles;

  let staffTotal = staffPerShift * shifts;
  let staffMinutes = staffTotal * productivePerPerson;
  let atPrinterMinutes = usablePrinters * cycles * t.manualPerPrinter;
  let leftForSideTasks = Math.max(0, staffMinutes - atPrinterMinutes);
  let canFinish = t.sidePerCast > 0 ? leftForSideTasks / t.sidePerCast : Infinity;

  let finishedPerDay = Math.min(printedPerDay, canFinish);
  let sideMinutesUsed = finishedPerDay * t.sidePerCast;
  let spareMinutes = Math.max(0, staffMinutes - atPrinterMinutes - sideMinutesUsed);

  let bottleneck;
  if (canFinish < printedPerDay) bottleneck = "Staff";
  else if (!dayFits) bottleneck = "Shift too short";
  else bottleneck = "Printers";

  let labourCost = staffTotal * num(s.costPerStaff);
  let perMonth = finishedPerDay * daysPerMonth;

  return {
    totals: t,
    shifts: shifts,
    staffTotal: staffTotal,
    windowMin: windowMin,
    productivePerPerson: productivePerPerson,
    daysPerMonth: daysPerMonth,
    printersPerPerson: printersPerPerson,
    maxFit: maxFit,
    dayFits: dayFits,
    usablePrinters: usablePrinters,
    printedPerDay: printedPerDay,
    canFinish: canFinish,
    finishedPerDay: finishedPerDay,
    perMonth: perMonth,
    staffMinutes: staffMinutes,
    atPrinterMinutes: atPrinterMinutes,
    sideMinutesUsed: sideMinutesUsed,
    spareMinutes: spareMinutes,
    bottleneck: bottleneck,
    labourCost: labourCost,
    costPerCast: perMonth > 0 ? labourCost / perMonth : 0,
    timeline: timeline(s, printersPerPerson)
  };
}

// -----------------------------------------------------
//  SIZING: printers and people for a monthly target
// -----------------------------------------------------
function sizeFor(s, targetPerMonth, maxFit) {
  let t = totals(s);
  let shifts = Math.max(1, Math.round(num(s.shiftsPerDay)));
  let cycles = Math.max(1, Math.round(num(s.cyclesPerDay)));
  let daysPerMonth = num(s.daysPerWeek) * num(s.weeksPerMonth);
  let productivePerPerson = Math.max(1, shiftLength(s) - num(s.breakMinutes));

  let perDay = daysPerMonth > 0 ? targetPerMonth / daysPerMonth : 0;
  let printersNeeded = Math.ceil(perDay * num(s.printersPerCast) / cycles);

  let workMinutes = printersNeeded * cycles * t.manualPerPrinter + perDay * t.sidePerCast;
  let byWorkload = Math.ceil(workMinutes / (productivePerPerson * shifts));
  let byShift = maxFit > 0 ? Math.ceil(printersNeeded / maxFit) : Infinity;
  let byLimit = Math.ceil(printersNeeded / Math.max(1, num(s.maxPrintersPerPerson)));

  let staffPerShift = Math.max(byWorkload, byShift, byLimit, 1);
  let reason = "Workload";
  if (staffPerShift === byLimit && byLimit > byWorkload) reason = "Printer limit";
  if (staffPerShift === byShift && byShift > byWorkload && byShift >= byLimit) reason = "Shift time";

  let staffTotal = staffPerShift * shifts;
  let cost = staffTotal * num(s.costPerStaff);

  return {
    target: targetPerMonth,
    perDay: perDay,
    printers: printersNeeded,
    staffPerShift: staffPerShift,
    staffTotal: staffTotal,
    reason: reason,
    cost: cost,
    costPerCast: targetPerMonth > 0 ? cost / targetPerMonth : 0
  };
}
