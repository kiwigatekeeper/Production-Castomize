// =====================================================
//  THE PAGE: reads your options, runs model.js,
//  and shows the results.
// =====================================================

let SAVE_KEY = "castProductionSettings";

function copyOf(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// Start from what was saved in this browser, or from settings.js
let settings = copyOf(DEFAULT_SETTINGS);
try {
  let saved = localStorage.getItem(SAVE_KEY);
  if (saved) settings = Object.assign(copyOf(DEFAULT_SETTINGS), JSON.parse(saved));
} catch (e) {
  // the browser doesn't allow saving: we just use settings.js
}

function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(settings));
  } catch (e) {}
}

// ---------- Little helpers for showing numbers ----------
function round1(n) {
  return Math.round(n * 10) / 10;
}

function nice(n) {
  if (!isFinite(n)) return "–";
  return round1(n).toLocaleString("en-US");
}

function money(n) {
  return "S$" + round1(n).toLocaleString("en-US");
}

function clockAt(minutesAfterStart) {
  let total = Math.round(toMinutes(settings.shiftStart) + minutesAfterStart);
  let h = Math.floor(total / 60) % 24;
  let m = total % 60;
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

function duration(min) {
  min = Math.round(min);
  let h = Math.floor(min / 60);
  let m = min % 60;
  if (h === 0) return m + " min";
  return h + "h" + String(m).padStart(2, "0");
}

// =====================================================
//  1. OPTIONS ON THE LEFT
// =====================================================
document.querySelectorAll("[data-key]").forEach(function(input) {
  input.addEventListener("input", function() {
    let key = input.dataset.key;
    if (input.type === "number" || input.tagName === "SELECT") {
      settings[key] = input.value === "" ? 0 : Number(input.value);
    } else {
      settings[key] = input.value;
    }
    update();
  });
});

document.querySelectorAll("[data-pattern]").forEach(function(button) {
  button.addEventListener("click", function() {
    settings.pattern = button.dataset.pattern;
    update();
  });
});

document.getElementById("resetButton").addEventListener("click", function() {
  settings = copyOf(DEFAULT_SETTINGS);
  fillOptions();
  showSteps();
  update();
});

function fillOptions() {
  document.querySelectorAll("[data-key]").forEach(function(input) {
    input.value = settings[input.dataset.key];
  });
}

// =====================================================
//  2. PROCESS STEPS TABLE (editable)
// =====================================================
let stepsBody = document.getElementById("stepsBody");

function showSteps() {
  stepsBody.innerHTML = "";

  settings.steps.forEach(function(st, i) {
    let row = document.createElement("tr");
    row.className = st.where === "printer" ? "printer-step" : "side-step";
    row.innerHTML =
      "<td>" + (i + 1) + "</td>" +
      "<td><input class='name' value='" + st.name.replace(/'/g, "&#39;") + "' data-field='name'></td>" +
      "<td><select data-field='where'>" +
        "<option value='printer'" + (st.where === "printer" ? " selected" : "") + ">🖨️ At the printer</option>" +
        "<option value='side'" + (st.where === "side" ? " selected" : "") + ">🧤 Side task</option>" +
      "</select></td>" +
      "<td><input type='number' min='0' step='0.5' value='" + st.manual + "' data-field='manual'></td>" +
      "<td>" + (st.where === "printer"
        ? "<input type='number' min='0' value='" + st.machine + "' data-field='machine'>"
        : "<span class='muted'>–</span>") + "</td>" +
      "<td>" + (st.where === "side"
        ? "<input type='number' min='1' value='" + st.castsPerRun + "' data-field='castsPerRun'>"
        : "<span class='muted'>1</span>") + "</td>" +
      "<td class='row-buttons'>" +
        "<button class='tiny' data-move='-1' title='Move up'>↑</button>" +
        "<button class='tiny' data-move='1' title='Move down'>↓</button>" +
        "<button class='tiny danger' data-delete title='Delete'>✕</button>" +
      "</td>";

    // typing in a cell changes the step
    row.querySelectorAll("[data-field]").forEach(function(input) {
      input.addEventListener("input", function() {
        let field = input.dataset.field;
        st[field] = (field === "name" || field === "where") ? input.value : Number(input.value);
        if (field === "where") showSteps();   // the row changes shape
        update();
      });
    });

    row.querySelectorAll("[data-move]").forEach(function(button) {
      button.addEventListener("click", function() {
        let j = i + Number(button.dataset.move);
        if (j < 0 || j >= settings.steps.length) return;
        let moved = settings.steps.splice(i, 1)[0];
        settings.steps.splice(j, 0, moved);
        showSteps();
        update();
      });
    });

    row.querySelector("[data-delete]").addEventListener("click", function() {
      settings.steps.splice(i, 1);
      showSteps();
      update();
    });

    stepsBody.appendChild(row);
  });
}

document.getElementById("addStep").addEventListener("click", function() {
  settings.steps.push({ name: "New step", where: "side", manual: 1, machine: 0, castsPerRun: 1 });
  showSteps();
  update();
});

function showStepTotals(r) {
  document.getElementById("stepsFoot").innerHTML =
    "<tr><td></td><td colspan='6'>" +
    "🖨️ At the printer: <strong>" + nice(r.totals.manualPerPrinter) + " min</strong> of work + <strong>" +
    duration(r.totals.machinePerCycle) + "</strong> printing, per printer and per cycle" +
    " &nbsp;·&nbsp; 🧤 Side tasks: <strong>" + nice(r.totals.sidePerCast) + " min</strong> per cast" +
    "</td></tr>";
}

// =====================================================
//  3. RESULTS
// =====================================================
function showStats(r) {
  document.getElementById("outDay").textContent = nice(r.finishedPerDay);
  document.getElementById("outMonth").textContent = nice(r.perMonth);
  document.getElementById("outStaff").textContent = r.staffTotal;
  document.getElementById("outStaffLabel").textContent =
    r.shifts > 1 ? "People (" + settings.staffPerShift + " × " + r.shifts + " shifts)" : "People";
  document.getElementById("outCost").textContent = money(r.costPerCast);
  document.getElementById("outBottleneck").textContent = r.bottleneck;
}

function showWarnings(r) {
  let list = [];

  if (!r.dayFits) {
    list.push("⚠️ <strong>The day doesn't fit in the shift.</strong> With " + r.printersPerPerson +
      " printers per person, everything finishes at " + clockAt(r.timeline.end) +
      ". Only <strong>" + r.usablePrinters + " printers</strong> can finish their cycle, so the results only count those. " +
      "Try more people, fewer cycles, the staggered pattern, or a longer day.");
  }
  if (r.printersPerPerson > settings.maxPrintersPerPerson) {
    list.push("⚠️ <strong>" + r.printersPerPerson + " printers per person</strong> is more than your practical limit of " +
      settings.maxPrintersPerPerson + ".");
  }
  if (settings.staffPerShift < 1) {
    list.push("⚠️ With no one working, nothing gets made.");
  }
  if (r.bottleneck === "Staff") {
    list.push("💡 The printers make " + nice(r.printedPerDay) + " casts a day, but people only have time to finish " +
      nice(r.canFinish) + ". Adding a person would raise the output.");
  }

  document.getElementById("warnings").innerHTML = list.map(function(text) {
    return "<div class='card warning'>" + text + "</div>";
  }).join("");
}

function showPattern(r) {
  document.querySelectorAll("[data-pattern]").forEach(function(button) {
    button.classList.toggle("active", button.dataset.pattern === settings.pattern);
  });

  document.getElementById("patternHint").innerHTML = settings.pattern === "batch"
    ? "Step 1 on <em>every</em> printer, wait for the printers, then step 2 on every printer… This is how the Excel model works."
    : "Each printer moves on as soon as it's ready: the person always goes to the printer that has waited the longest.";

  document.getElementById("fitHint").innerHTML =
    "With these options, one person can run up to <strong>" + r.maxFit +
    " printers</strong> and still finish inside the day.";
}

function showTimeline(r) {
  let box = document.getElementById("timeline");
  let rows = r.timeline.rows;
  let span = Math.max(r.windowMin, r.timeline.end);

  document.getElementById("timelineHint").innerHTML =
    "One person with <strong>" + r.printersPerPerson + " printers</strong> · starts " + clockAt(0) +
    " · finishes <strong>" + clockAt(r.timeline.end) + "</strong> · day ends " + clockAt(r.windowMin) +
    (r.dayFits ? " ✅" : " ❌");

  let html = "";
  rows.forEach(function(row) {
    let left = row.start / span * 100;
    let personWidth = Math.max(0.4, (row.manualEnd - row.start) / span * 100);
    let machineLeft = row.manualEnd / span * 100;
    let machineWidth = Math.max(0, (row.machineEnd - row.manualEnd) / span * 100);
    let label = (settings.cyclesPerDay > 1 ? "C" + row.cycle + " · " : "") + row.name;

    html = html +
      "<div class='g-row'>" +
        "<div class='g-label'>" + label + "</div>" +
        "<div class='g-track'>" +
          "<div class='g-bar person' style='left:" + left + "%;width:" + personWidth + "%'" +
            " title='Person: " + clockAt(row.start) + " → " + clockAt(row.manualEnd) + "'></div>" +
          (machineWidth > 0
            ? "<div class='g-bar machine' style='left:" + machineLeft + "%;width:" + machineWidth + "%'" +
              " title='Printer: " + clockAt(row.manualEnd) + " → " + clockAt(row.machineEnd) + "'></div>"
            : "") +
          "<span class='g-time' style='left:" + Math.min(row.machineEnd / span * 100, 100) + "%'>" + clockAt(row.machineEnd) + "</span>" +
        "</div>" +
      "</div>";
  });

  // hour marks and the end of the day
  let marks = "";
  for (let m = 0; m <= span; m = m + 60) {
    marks = marks + "<span style='left:" + (m / span * 100) + "%'>" + clockAt(m) + "</span>";
  }
  html = html +
    "<div class='g-row axis'><div class='g-label'></div><div class='g-track'>" + marks +
    "<div class='g-end' style='left:" + (r.windowMin / span * 100) + "%'><b>end of day</b></div></div></div>";

  box.innerHTML = html;
}

function showTimeBar(r) {
  let total = Math.max(r.staffMinutes, r.atPrinterMinutes + r.sideMinutesUsed, 1);
  let parts = [
    { name: "At the printers", value: r.atPrinterMinutes, cls: "p1" },
    { name: "Side tasks", value: r.sideMinutesUsed, cls: "p2" },
    { name: "Spare time", value: r.spareMinutes, cls: "p3" }
  ];

  document.getElementById("timeBar").innerHTML = parts.map(function(p) {
    let width = p.value / total * 100;
    return width > 0
      ? "<div class='" + p.cls + "' style='width:" + width + "%'>" + (width > 8 ? duration(p.value) : "") + "</div>"
      : "";
  }).join("");

  document.getElementById("timeLegend").innerHTML = parts.map(function(p) {
    return "<span><i class='swatch " + p.cls + "'></i> " + p.name + ": <strong>" + duration(p.value) + "</strong></span>";
  }).join("") +
  "<span>Total staff time: <strong>" + duration(r.staffMinutes) + "</strong> a day (" +
  r.staffTotal + " × " + duration(r.productivePerPerson) + ")</span>";
}

// =====================================================
//  4. SIZING TABLE
// =====================================================
function showSizing(r) {
  let results = settings.targets.map(function(target) {
    return sizeFor(settings, target, r.maxFit);
  });

  let head = "<tr><th>Target per month</th>";
  settings.targets.forEach(function(target, i) {
    head = head + "<th><input type='number' min='1' value='" + target + "' data-target='" + i + "'>" +
      "<button class='tiny danger' data-remove-target='" + i + "' title='Remove'>✕</button></th>";
  });
  head = head + "</tr>";
  document.getElementById("sizingHead").innerHTML = head;

  let lines = [
    { name: "Casts per day", value: function(x) { return nice(x.perDay); } },
    { name: "🖨️ Printers needed", value: function(x) { return x.printers; } },
    { name: "🧑 People needed", value: function(x) {
        return "<strong>" + x.staffTotal + "</strong>" +
          (x.staffTotal !== x.staffPerShift ? " <span class='muted'>(" + x.staffPerShift + " per shift)</span>" : "");
      } },
    { name: "Why that many people", value: function(x) { return "<span class='badge'>" + x.reason + "</span>"; } },
    { name: "💰 Monthly labour cost", value: function(x) { return money(x.cost); } },
    { name: "Labour cost per cast", value: function(x) { return money(x.costPerCast); } }
  ];

  document.getElementById("sizingBody").innerHTML = lines.map(function(line) {
    return "<tr><td><strong>" + line.name + "</strong></td>" +
      results.map(function(x) { return "<td>" + line.value(x) + "</td>"; }).join("") + "</tr>";
  }).join("");

  document.querySelectorAll("[data-target]").forEach(function(input) {
    input.addEventListener("change", function() {
      settings.targets[Number(input.dataset.target)] = Math.max(1, Number(input.value));
      update();
    });
  });
  document.querySelectorAll("[data-remove-target]").forEach(function(button) {
    button.addEventListener("click", function() {
      settings.targets.splice(Number(button.dataset.removeTarget), 1);
      update();
    });
  });
}

document.getElementById("addTarget").addEventListener("click", function() {
  let last = settings.targets[settings.targets.length - 1] || 500;
  settings.targets.push(last * 2);
  update();
});

// =====================================================
//  RUN EVERYTHING
// =====================================================
function update() {
  let r = simulate(settings);
  showStats(r);
  showWarnings(r);
  showPattern(r);
  showTimeline(r);
  showTimeBar(r);
  showStepTotals(r);
  showSizing(r);
  save();
}

fillOptions();
showSteps();
update();
