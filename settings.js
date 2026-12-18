// =====================================================
//  STARTING VALUES of the production simulator
//
//  This is the easiest file to edit: change a number,
//  save, upload it to GitHub, and the website starts
//  with your new values.
//  (You can also change everything directly on the page.)
// =====================================================

const DEFAULT_SETTINGS = {

  // ---------- 1. Printers & staff ----------
  printers: 15,               // how many printers you have
  printersPerCast: 2,         // how many printers it takes to make ONE cast
  staffPerShift: 1,           // people working at the same time
  costPerStaff: 3000,         // monthly cost of one person (SGD)
  maxPrintersPerPerson: 15,   // practical limit (production team feedback)

  // ---------- 2. Shifts & hours ----------
  shiftStart: "09:00",
  shiftEnd: "18:00",
  breakMinutes: 90,           // per person, taken while the printers run
  shiftsPerDay: 1,            // 2 = a second team takes over after the first one
  daysPerWeek: 5,
  weeksPerMonth: 4,

  // ---------- 3. Production pattern ----------
  // "batch"     = the person does step 1 on every printer, then step 2 on every printer...
  //               (this is how the Excel model works)
  // "staggered" = each printer moves on as soon as it is ready,
  //               without waiting for the other printers
  pattern: "batch",
  cyclesPerDay: 1,            // print cycles per printer per day

  // ---------- 4. Sizing table: target casts per month ----------
  targets: [250, 500, 1000, 2000, 5000],

  // ---------- 5. Process steps (in order) ----------
  // where:       "printer" = done at the printer, repeated for every printer
  //              "side"    = side task per cast, done while the printers run
  // manual:      minutes of work for a person
  // machine:     minutes the printer runs on its own (printer steps only)
  // castsPerRun: side tasks done for several casts at once (e.g. clips for 4 casts)
  steps: [
    { name: "Cushion print",     where: "printer", manual: 1,  machine: 90,  castsPerRun: 1 },
    { name: "Cast printing",     where: "printer", manual: 1,  machine: 205, castsPerRun: 1 },
    { name: "Clips insertion",   where: "printer", manual: 2,  machine: 0,   castsPerRun: 1 },
    { name: "Glue",              where: "printer", manual: 1,  machine: 5,   castsPerRun: 1 },
    { name: "Cast ceiling",      where: "printer", manual: 1,  machine: 41,  castsPerRun: 1 },
    { name: "Cast removal",      where: "printer", manual: 2,  machine: 0,   castsPerRun: 1 },
    { name: "Quality assurance", where: "side",    manual: 3,  machine: 0,   castsPerRun: 1 },
    { name: "Cleanup",           where: "side",    manual: 15, machine: 0,   castsPerRun: 1 },
    { name: "Packing",           where: "side",    manual: 5,  machine: 0,   castsPerRun: 1 },
    { name: "Clips printing",    where: "side",    manual: 2,  machine: 0,   castsPerRun: 4 },
    { name: "Clips removal",     where: "side",    manual: 2,  machine: 0,   castsPerRun: 4 },
    { name: "Clips cleanup",     where: "side",    manual: 14, machine: 0,   castsPerRun: 4 }
  ]
};
