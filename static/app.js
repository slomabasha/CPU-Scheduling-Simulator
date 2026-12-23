/* ==========================================================================
   CPU Scheduling Simulator — Interactive Frontend
   Communicates with local Python API (/api/simulate, /api/convoy, /api/aging, /api/tests)
   ========================================================================== */

const EARTH_PALETTE = [
  "#2E6044", // Forest green
  "#7A543E", // Warm cocoa brown
  "#4F8463", // Botanical sage
  "#9B724E", // Caramel bronze
  "#385943", // Deep moss
  "#5C4738", // Espresso
  "#6B8F71", // Soft eucalyptus
  "#A6805B", // Sand ochre
];

const ALGO_HINTS = {
  "FCFS": "Non-preemptive. Runs processes strictly in arrival order until each finishes. Watch out for the Convoy Effect.",
  "Non-preemptive SJF": "Non-preemptive. Picks the ready process with the smallest burst time. Ties are broken by FCFS.",
  "Preemptive SJF (SRTF)": "Preemptive. Whenever a new arrival has a shorter burst than the running process's remaining time, it preempts immediately.",
  "Non-preemptive Priority": "Non-preemptive. Smallest priority number = highest priority. Enable Aging below to prevent starvation.",
};

const DEFAULT_PROCESSES = [
  { pid: "P1", arrival: 0, burst: 5, priority: 2 },
  { pid: "P2", arrival: 1, burst: 3, priority: 1 },
  { pid: "P3", arrival: 2, burst: 8, priority: 3 },
];

const state = {
  algorithm: "FCFS",
  processes: DEFAULT_PROCESSES.map((p) => ({ ...p })),
  simData: null,
  currentStep: -1, // -1 = before start, 0..timeline.length-1 = step index
  playing: false,
  timerId: null,
  speed: 1.5,
  pidColors: {},
};

// ---------- Helpers ----------
function getPidColor(pid) {
  if (pid === "IDLE") return "#F4EFE7";
  if (!state.pidColors[pid]) {
    const idx = Object.keys(state.pidColors).length % EARTH_PALETTE.length;
    state.pidColors[pid] = EARTH_PALETTE[idx];
  }
  return state.pidColors[pid];
}

function resetPidColors(processes) {
  state.pidColors = {};
  processes.forEach((p, idx) => {
    state.pidColors[p.pid] = EARTH_PALETTE[idx % EARTH_PALETTE.length];
  });
}

function showError(msg) {
  const banner = document.getElementById("errorBanner");
  if (!msg) {
    banner.classList.add("hidden");
    banner.textContent = "";
    return;
  }
  banner.textContent = msg;
  banner.classList.remove("hidden");
}

async function apiGet(url) {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

async function apiPost(url, payload) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

// ---------- Navigation Tabs ----------
function switchTab(tabName) {
  stopPlayback();
  document.querySelectorAll(".nav-tab").forEach((btn) => {
    const isTarget = btn.dataset.tab === tabName;
    btn.classList.toggle("active", isTarget);
    btn.setAttribute("aria-selected", String(isTarget));
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${tabName}`);
  });

  if (tabName === "compare" && state.simData) {
    renderCompareView(state.simData.comparison);
  } else if (tabName === "convoy") {
    loadConvoyDemo();
  } else if (tabName === "aging") {
    loadAgingDemo();
  } else if (tabName === "tests") {
    loadLectureTests();
  }
}

// ---------- Process Input Table ----------
function renderInputTable() {
  const tbody = document.getElementById("processInputBody");
  tbody.innerHTML = "";

  state.processes.forEach((proc, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><input type="text" value="${proc.pid}" data-idx="${idx}" data-field="pid" aria-label="Process ID" /></td>
      <td><input type="number" min="0" value="${proc.arrival}" data-idx="${idx}" data-field="arrival" aria-label="Arrival Time" /></td>
      <td><input type="number" min="1" value="${proc.burst}" data-idx="${idx}" data-field="burst" aria-label="Burst Time" /></td>
      <td><input type="number" min="1" value="${proc.priority}" data-idx="${idx}" data-field="priority" aria-label="Priority" /></td>
      <td><button class="btn-remove" data-remove="${idx}" title="Remove process">&times;</button></td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll("input").forEach((inp) => {
    inp.addEventListener("change", (e) => {
      const i = Number(e.target.dataset.idx);
      const field = e.target.dataset.field;
      state.processes[i][field] = field === "pid" ? e.target.value.trim() : Number(e.target.value);
    });
  });

  tbody.querySelectorAll("[data-remove]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      if (state.processes.length <= 1) {
        showError("Keep at least one process in the table.");
        return;
      }
      const i = Number(e.currentTarget.dataset.remove);
      state.processes.splice(i, 1);
      renderInputTable();
      showError(null);
    });
  });
}

function addProcessRow() {
  const nextNum = state.processes.length + 1;
  let candidate = `P${nextNum}`;
  const existing = new Set(state.processes.map((p) => p.pid));
  let k = nextNum;
  while (existing.has(candidate)) {
    k += 1;
    candidate = `P${k}`;
  }
  const lastArr = state.processes.length ? state.processes[state.processes.length - 1].arrival : 0;
  state.processes.push({
    pid: candidate,
    arrival: lastArr + 1,
    burst: Math.floor(Math.random() * 6) + 2,
    priority: Math.floor(Math.random() * 4) + 1,
  });
  renderInputTable();
}

function generateRandomProcesses() {
  const count = 4 + Math.floor(Math.random() * 2); // 4 or 5 processes
  const list = [];
  for (let i = 0; i < count; i++) {
    list.push({
      pid: `P${i + 1}`,
      arrival: i === 0 ? 0 : Math.floor(Math.random() * 6),
      burst: Math.floor(Math.random() * 8) + 2,
      priority: Math.floor(Math.random() * 5) + 1,
    });
  }
  state.processes = list;
  renderInputTable();
  runSimulation(true);
}

// ---------- Algorithm Selection ----------
function setAlgorithm(algo) {
  state.algorithm = algo;
  document.querySelectorAll(".algo-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.algo === algo);
  });
  document.getElementById("algoHint").textContent = ALGO_HINTS[algo] || "";

  const agingBox = document.getElementById("agingConfigBox");
  agingBox.classList.toggle("hidden", algo !== "Non-preemptive Priority");
}

// ---------- Run Main Simulation ----------
async function runSimulation(showFinalImmediately = false) {
  stopPlayback();
  showError(null);

  const aging = state.algorithm === "Non-preemptive Priority"
    ? document.getElementById("simAgingToggle").checked
    : false;
  const agingInterval = Number(document.getElementById("simAgingInterval").value) || 2;

  try {
    const data = await apiPost("/api/simulate", {
      algorithm: state.algorithm,
      processes: state.processes,
      aging,
      aging_interval: agingInterval,
    });

    state.simData = data;
    resetPidColors(state.processes);

    const tl = data.selected.timeline;
    state.currentStep = showFinalImmediately ? tl.length - 1 : (tl.length > 0 ? 0 : -1);

    renderCriteria(data.selected);
    renderSpecialEvents(data.selected);
    renderTraceTable(data.selected.timeline);
    renderStepView();
    renderCompareView(data.comparison);
  } catch (err) {
    showError(err.message);
  }
}

// ---------- Render Criteria Cards ----------
function renderCriteria(res) {
  document.getElementById("kpiUtil").textContent = `${res.cpu_utilization}%`;
  document.getElementById("kpiThroughput").textContent = `${res.throughput}/t`;
  document.getElementById("kpiTat").textContent = res.avg_tat.toFixed(2);
  document.getElementById("kpiWt").textContent = res.avg_wt.toFixed(2);
  document.getElementById("kpiRt").textContent = res.avg_rt.toFixed(2);
  document.getElementById("kpiSwitches").textContent = String(res.context_switches);
}

// ---------- Render Gantt Chart (Reusable) ----------
function renderGanttInto(container, blocks, totalTime) {
  container.innerHTML = "";
  if (!blocks || blocks.length === 0) {
    container.innerHTML = `<div class="gantt-empty">Press Play or Next to build the Gantt chart step by step.</div>`;
    return;
  }

  const denom = Math.max(totalTime || 1, blocks[blocks.length - 1][2]);
  const track = document.createElement("div");
  track.className = "gantt-track";

  blocks.forEach(([pid, start, end], i) => {
    const dur = Math.max(1, end - start);
    const pct = (dur / denom) * 100;
    const wrap = document.createElement("div");
    wrap.className = "gantt-block-wrap";
    wrap.style.flex = `${pct} 1 0%`;

    const isIdle = pid === "IDLE";
    const bg = getPidColor(pid);
    wrap.innerHTML = `
      <div class="gantt-block ${isIdle ? "idle" : ""}" style="background:${bg}" title="${pid}: ${start} → ${end} (dur ${dur})">
        ${pid}
      </div>
      <div class="gantt-ticks">
        <span>${i === 0 ? start : ""}</span>
        <span>${end}</span>
      </div>
    `;
    track.appendChild(wrap);
  });

  container.appendChild(track);
}

// ---------- Render Current Playback Step ----------
function renderStepView() {
  if (!state.simData) return;
  const res = state.simData.selected;
  const tl = res.timeline;
  const totalTime = res.total_time;
  const ganttEl = document.getElementById("ganttChart");
  const timeBadge = document.getElementById("timeCounter");
  const cpuBadge = document.getElementById("liveCpu");
  const queueEl = document.getElementById("liveQueue");
  const expBox = document.getElementById("stepExplanation");

  if (!tl.length || state.currentStep < 0) {
    timeBadge.textContent = `t = 0 / ${totalTime}`;
    renderGanttInto(ganttEl, [], totalTime);
    cpuBadge.textContent = "IDLE";
    cpuBadge.classList.add("idle");
    cpuBadge.style.background = "";
    queueEl.innerHTML = `<span class="muted">Ready to start</span>`;
    expBox.className = "explanation-box";
    expBox.textContent = "Simulation ready. Press Play or Next to watch the Gantt chart build step by step.";
    renderMetricsTable(res, null, null);
    highlightTraceRow(-1);
    return;
  }

  const step = tl[state.currentStep];
  const prevStep = state.currentStep > 0 ? tl[state.currentStep - 1] : null;
  timeBadge.textContent = `t = ${step.end_time} / ${totalTime}`;

  renderGanttInto(ganttEl, step.gantt_so_far, totalTime);

  // CPU badge
  cpuBadge.textContent = step.running;
  if (step.running === "IDLE") {
    cpuBadge.classList.add("idle");
    cpuBadge.style.background = "";
  } else {
    cpuBadge.classList.remove("idle");
    cpuBadge.style.background = getPidColor(step.running);
  }

  // Ready Queue chips
  if (step.ready_queue && step.ready_queue.length > 0) {
    queueEl.innerHTML = step.ready_queue
      .map((item) => {
        const extra = state.algorithm === "Non-preemptive Priority"
          ? `P${item.priority}, rem ${item.remaining}`
          : `rem ${item.remaining}`;
        return `<span class="queue-chip">${item.pid} (${extra})</span>`;
      })
      .join("");
  } else {
    queueEl.innerHTML = `<span class="muted">Empty</span>`;
  }

  // Explanation box
  expBox.className = step.preempted ? "explanation-box preempted" : "explanation-box";
  expBox.innerHTML = `<strong>t = ${step.time} &rarr; ${step.end_time}:</strong> ${step.event}`;

  renderMetricsTable(res, step, prevStep);
  highlightTraceRow(state.currentStep);
}

// ---------- Render Per-Process Metrics Table ----------
function renderMetricsTable(res, step, prevStep) {
  const tbody = document.getElementById("metricsTableBody");
  const tfoot = document.getElementById("metricsTableFoot");
  const isFinal = step && state.currentStep === res.timeline.length - 1;

  tbody.innerHTML = "";

  res.rows.forEach((row) => {
    const remVal = step ? step.remaining[row.pid] : row.burst;
    const prevRem = prevStep ? prevStep.remaining[row.pid] : row.burst;
    const isRunning = step && step.running === row.pid;
    const completedSoFar = step && row.completion <= step.end_time;
    const showFinalCols = isFinal || completedSoFar;

    // Effective priority display if Aging boosted it
    const effPrio = step && step.effective_priorities ? step.effective_priorities[row.pid] : row.priority;
    const prioHtml = effPrio !== row.priority
      ? `${row.priority} <span class="prio-aged">&rarr; ${effPrio}</span>`
      : `${row.priority}`;

    let remClass = "rem-pill";
    if (remVal === 0) remClass += " done";
    else if (step && (step.preempted || remVal !== prevRem)) remClass += " changed";

    const tr = document.createElement("tr");
    if (isRunning) tr.className = "row-running";
    tr.innerHTML = `
      <td><span class="pid-dot" style="background:${getPidColor(row.pid)}"></span><strong>${row.pid}</strong></td>
      <td>${row.arrival}</td>
      <td>${row.burst}</td>
      <td>${prioHtml}</td>
      <td><span class="${remClass}">${remVal}</span></td>
      <td>${showFinalCols ? row.completion : "—"}</td>
      <td>${showFinalCols ? row.tat : "—"}</td>
      <td>${showFinalCols ? row.wt : "—"}</td>
      <td>${showFinalCols ? row.rt : "—"}</td>
    `;
    tbody.appendChild(tr);
  });

  tfoot.innerHTML = `
    <tr>
      <td colspan="6">Averages (${res.rows.length} processes)</td>
      <td>${res.avg_tat.toFixed(2)}</td>
      <td>${res.avg_wt.toFixed(2)}</td>
      <td>${res.avg_rt.toFixed(2)}</td>
    </tr>
  `;
}

// ---------- Preemption / Aging Highlight Card ----------
function renderSpecialEvents(res) {
  const card = document.getElementById("specialEventsCard");
  const title = document.getElementById("specialEventsTitle");
  const count = document.getElementById("specialEventsCount");
  const list = document.getElementById("specialEventsList");

  if (res.preemptions && res.preemptions.length > 0) {
    card.classList.remove("hidden");
    title.textContent = "SRTF Preemptions (Remaining Time Snapshots)";
    count.textContent = `${res.preemptions.length} preemption(s)`;
    list.innerHTML = res.preemptions
      .map((pr) => {
        const snap = Object.entries(pr.remaining_snapshot)
          .map(([k, v]) => `${k}: ${v}`)
          .join(" &middot; ");
        return `
          <div class="special-event-item">
            <div>
              <span class="event-time-tag">t = ${pr.time}</span>
              &nbsp;<strong>${pr.by_pid}</strong> (rem=${pr.by_rem}) preempted <strong>${pr.preempted_pid}</strong> (rem=${pr.preempted_rem})
            </div>
            <span class="muted">Remaining &rarr; ${snap}</span>
          </div>
        `;
      })
      .join("");
    return;
  }

  if (res.aging_log && res.aging_log.length > 0) {
    card.classList.remove("hidden");
    title.textContent = "Priority Aging Boosts";
    count.textContent = `${res.aging_log.length} boost(s)`;
    list.innerHTML = res.aging_log
      .map((ag) => `
        <div class="special-event-item">
          <div>
            <span class="event-time-tag">t = ${ag.time}</span>
            &nbsp;<strong>${ag.pid}</strong> priority raised <strong>P${ag.from_priority} &rarr; P${ag.to_priority}</strong>
          </div>
          <span class="muted">After waiting ${ag.waited} time units</span>
        </div>
      `)
      .join("");
    return;
  }

  card.classList.add("hidden");
}

// ---------- Clickable Execution Trace ----------
function renderTraceTable(timeline) {
  const tbody = document.getElementById("traceTableBody");
  tbody.innerHTML = "";

  timeline.forEach((step, idx) => {
    const qText = step.ready_queue.length
      ? step.ready_queue.map((x) => `${x.pid}(${x.remaining})`).join(", ")
      : "—";
    const tr = document.createElement("tr");
    tr.dataset.stepIdx = String(idx);
    if (step.preempted) tr.classList.add("preempt-row");
    tr.innerHTML = `
      <td><strong>${step.time} &rarr; ${step.end_time}</strong></td>
      <td>${step.running}</td>
      <td>${qText}</td>
      <td>${step.event}</td>
    `;
    tr.addEventListener("click", () => {
      stopPlayback();
      state.currentStep = idx;
      renderStepView();
    });
    tbody.appendChild(tr);
  });
}

function highlightTraceRow(stepIdx) {
  document.querySelectorAll("#traceTableBody tr").forEach((tr) => {
    const active = Number(tr.dataset.stepIdx) === stepIdx;
    tr.classList.toggle("active-step", active);
  });
}

// ---------- Playback Controls ----------
function stopPlayback() {
  state.playing = false;
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
  const btn = document.getElementById("btnPlayPause");
  if (btn) btn.textContent = "Play";
}

function togglePlayback() {
  if (!state.simData || !state.simData.selected.timeline.length) return;
  if (state.playing) {
    stopPlayback();
    return;
  }
  const maxIdx = state.simData.selected.timeline.length - 1;
  if (state.currentStep >= maxIdx) {
    state.currentStep = -1;
  }
  state.playing = true;
  document.getElementById("btnPlayPause").textContent = "Pause";

  const delayMs = Math.max(180, Math.round(900 / state.speed));
  state.timerId = setInterval(() => {
    if (state.currentStep < maxIdx) {
      state.currentStep += 1;
      renderStepView();
    } else {
      stopPlayback();
    }
  }, delayMs);
}

// ---------- Tab 2: Compare Mode ----------
function renderCompareView(comparison) {
  if (!comparison) return;
  const entries = Object.entries(comparison);
  const minWt = Math.min(...entries.map(([, v]) => v.avg_wt));
  const minTat = Math.min(...entries.map(([, v]) => v.avg_tat));
  const minSw = Math.min(...entries.map(([, v]) => v.context_switches));

  const bestWtAlgos = entries.filter(([, v]) => v.avg_wt === minWt).map(([k]) => k);
  document.getElementById("compareRecommendation").innerHTML =
    `<strong>Best Waiting Time:</strong> ${bestWtAlgos.join(" & ")} achieved the lowest Avg WT (<strong>${minWt.toFixed(2)}</strong>) across all 4 algorithms on the current workload.`;

  const tbody = document.getElementById("compareTableBody");
  tbody.innerHTML = entries
    .map(([name, m]) => `
      <tr>
        <td><strong>${name}</strong></td>
        <td class="${m.avg_wt === minWt ? "best-cell" : ""}">
          ${m.avg_wt.toFixed(2)} ${m.avg_wt === minWt ? '<span class="best-tag">Best</span>' : ""}
        </td>
        <td class="${m.avg_tat === minTat ? "best-cell" : ""}">
          ${m.avg_tat.toFixed(2)} ${m.avg_tat === minTat ? '<span class="best-tag">Best</span>' : ""}
        </td>
        <td>${m.avg_rt.toFixed(2)}</td>
        <td class="${m.context_switches === minSw ? "best-cell" : ""}">${m.context_switches}</td>
        <td>${m.cpu_utilization}%</td>
        <td>${m.throughput}/t</td>
      </tr>
    `)
    .join("");

  renderBarChart("chartWt", entries.map(([k, v]) => ({ label: k, value: v.avg_wt, winner: v.avg_wt === minWt })));
  renderBarChart("chartTat", entries.map(([k, v]) => ({ label: k, value: v.avg_tat, winner: v.avg_tat === minTat })));
  renderBarChart("chartSwitches", entries.map(([k, v]) => ({ label: k, value: v.context_switches, winner: v.context_switches === minSw })), true);
}

function renderBarChart(containerId, items, isInt = false) {
  const el = document.getElementById(containerId);
  const maxVal = Math.max(...items.map((x) => x.value), 1);

  el.innerHTML = items
    .map((item) => {
      const pct = Math.max(6, Math.round((item.value / maxVal) * 100));
      const valText = isInt ? String(item.value) : item.value.toFixed(2);
      return `
        <div class="bar-row">
          <div class="bar-meta">
            <span class="bar-label">${item.label}</span>
            <span class="bar-val">${valText}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${item.winner ? "winner" : ""}" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

// ---------- Tab 3: Convoy Effect Demo ----------
async function loadConvoyDemo() {
  try {
    const data = await apiGet("/api/convoy");
    const wt1 = data.case1.result.avg_wt;
    const wt2 = data.case2.result.avg_wt;
    const dropPct = (((wt1 - wt2) / wt1) * 100).toFixed(1);

    document.getElementById("convoySummary").innerHTML =
      `<strong>Convoy Effect Impact:</strong> Putting the long process <strong>P1 (burst = 24)</strong> first causes P2 and P3 to wait behind it, raising Avg WT to <strong>${wt1.toFixed(2)}</strong>. Simply reversing the arrival order cuts Avg WT to <strong>${wt2.toFixed(2)}</strong> (a <strong>${dropPct}%</strong> reduction).`;

    renderConvoyCard("convoyCase1Card", data.case1, "highlight-bad", "Convoy Effect (High Wait)");
    renderConvoyCard("convoyCase2Card", data.case2, "highlight-good", "Short Jobs First (Low Wait)");
  } catch (err) {
    showError(err.message);
  }
}

function renderConvoyCard(elId, caseData, statClass, badgeText) {
  const el = document.getElementById(elId);
  const res = caseData.result;
  el.innerHTML = `
    <div class="demo-card-head">
      <h3>${caseData.label}</h3>
      <button class="btn btn-outline btn-sm load-convoy-btn">Load in Simulator</button>
    </div>
    <div class="demo-metrics-row">
      <div class="demo-stat ${statClass}">
        <span>Avg Waiting Time</span>
        <strong>${res.avg_wt.toFixed(2)}</strong>
      </div>
      <div class="demo-stat">
        <span>Avg Turnaround Time</span>
        <strong>${res.avg_tat.toFixed(2)}</strong>
      </div>
    </div>
    <div class="gantt-container convoy-gantt"></div>
    <table class="data-table">
      <thead>
        <tr><th>PID</th><th>Burst</th><th>Completion</th><th>TAT</th><th>WT</th></tr>
      </thead>
      <tbody>
        ${res.rows.map((r) => `
          <tr>
            <td><strong>${r.pid}</strong></td>
            <td>${r.burst}</td>
            <td>${r.completion}</td>
            <td>${r.tat}</td>
            <td><strong>${r.wt}</strong></td>
          </tr>
        `).join("")}
      </tbody>
    </table>
    <p class="muted" style="margin-top:10px;">${badgeText}</p>
  `;

  resetPidColors(caseData.processes);
  renderGanttInto(el.querySelector(".convoy-gantt"), res.gantt, res.total_time);
  el.querySelector(".load-convoy-btn").addEventListener("click", () => {
    loadIntoSimulator("FCFS", caseData.processes, false);
  });
}

// ---------- Tab 4: Starvation & Aging Demo ----------
async function loadAgingDemo() {
  const interval = Math.max(1, Number(document.getElementById("demoAgingInterval").value) || 2);
  try {
    const data = await apiPost("/api/aging", { aging_interval: interval });
    const s = data.summary;

    document.getElementById("agingSummary").innerHTML =
      `<strong>Starvation Resolved:</strong> Without aging, low-priority <strong>${s.target_pid} (P${s.initial_priority})</strong> gets pushed to the very end (starts at t=${s.start_without_aging}, WT = <strong>${s.wait_without_aging}</strong>). With aging every <strong>${data.aging_interval}</strong> ticks, its priority rises until it starts at t=${s.start_with_aging} (WT = <strong>${s.wait_with_aging}</strong>, saving <strong>${s.wait_saved}</strong> units of wait).`;

    renderAgingCard("agingWithoutCard", "Without Aging (Starvation)", data.without_aging, data.processes, false, interval, "highlight-bad");
    renderAgingCard("agingWithCard", `With Aging (Boost every ${interval}t)`, data.with_aging, data.processes, true, interval, "highlight-good");

    const logEl = document.getElementById("agingEventsList");
    if (data.with_aging.aging_log.length === 0) {
      logEl.innerHTML = `<p class="muted">No aging boosts occurred with this interval.</p>`;
    } else {
      logEl.innerHTML = data.with_aging.aging_log
        .map((ag) => `
          <div class="special-event-item">
            <div>
              <span class="event-time-tag">t = ${ag.time}</span>
              &nbsp;<strong>${ag.pid}</strong> priority boosted from <strong>P${ag.from_priority}</strong> to <strong>P${ag.to_priority}</strong>
            </div>
            <span class="muted">Total waited: ${ag.waited}t</span>
          </div>
        `)
        .join("");
    }
  } catch (err) {
    showError(err.message);
  }
}

function renderAgingCard(elId, title, res, procs, agingEnabled, interval, statClass) {
  const el = document.getElementById(elId);
  const targetRow = res.rows.find((r) => r.pid === "P_LOW");

  el.innerHTML = `
    <div class="demo-card-head">
      <h3>${title}</h3>
      <button class="btn btn-outline btn-sm load-aging-btn">Load in Simulator</button>
    </div>
    <div class="demo-metrics-row">
      <div class="demo-stat ${statClass}">
        <span>P_LOW Waiting Time</span>
        <strong>${targetRow ? targetRow.wt : "—"}</strong>
      </div>
      <div class="demo-stat">
        <span>P_LOW Start Time</span>
        <strong>t = ${targetRow ? targetRow.start : "—"}</strong>
      </div>
      <div class="demo-stat">
        <span>Overall Avg WT</span>
        <strong>${res.avg_wt.toFixed(2)}</strong>
      </div>
    </div>
    <div class="gantt-container aging-gantt"></div>
    <table class="data-table">
      <thead>
        <tr><th>PID</th><th>Arr</th><th>Burst</th><th>Prio</th><th>Start</th><th>WT</th></tr>
      </thead>
      <tbody>
        ${res.rows.map((r) => `
          <tr class="${r.pid === "P_LOW" ? "row-running" : ""}">
            <td><strong>${r.pid}</strong></td>
            <td>${r.arrival}</td>
            <td>${r.burst}</td>
            <td>P${r.priority}</td>
            <td>${r.start}</td>
            <td><strong>${r.wt}</strong></td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;

  resetPidColors(procs);
  renderGanttInto(el.querySelector(".aging-gantt"), res.gantt, res.total_time);
  el.querySelector(".load-aging-btn").addEventListener("click", () => {
    loadIntoSimulator("Non-preemptive Priority", procs, agingEnabled, interval);
  });
}

// ---------- Tab 5: Lecture Test Cases ----------
async function loadLectureTests() {
  try {
    const data = await apiGet("/api/tests");
    const badge = document.getElementById("testScoreBadge");
    badge.textContent = `${data.passed} / ${data.total} Passed`;
    badge.className = data.passed === data.total ? "pass-badge" : "pass-badge fail-badge";

    const grid = document.getElementById("testCasesGrid");
    grid.innerHTML = "";

    data.cases.forEach((tc) => {
      const card = document.createElement("div");
      card.className = "test-card";
      const procSummary = tc.processes
        .map((p) => `${p.pid}(A:${p.arrival}, B:${p.burst}, P:${p.priority})`)
        .join(", ");

      card.innerHTML = `
        <div class="test-head">
          <h3>${tc.title}</h3>
          <span class="pass-badge ${tc.passed ? "" : "fail-badge"}">${tc.passed ? "PASS ✓" : "FAIL"}</span>
        </div>
        <p class="muted">${tc.description}</p>
        <div class="muted" style="font-size:0.78rem;"><strong>Input:</strong> ${procSummary}</div>
        <div class="test-check-row">
          <div>
            <span class="mini-label">Avg WT</span><br />
            Expected <strong>${tc.expected_wt.toFixed(2)}</strong> &middot; Got <strong>${tc.actual_wt.toFixed(2)}</strong>
          </div>
          <div>
            <span class="mini-label">Avg TAT</span><br />
            Expected <strong>${tc.expected_tat.toFixed(2)}</strong> &middot; Got <strong>${tc.actual_tat.toFixed(2)}</strong>
          </div>
        </div>
        <div class="gantt-container test-gantt"></div>
        <div class="test-footer">
          <span class="pill-note">${tc.algorithm}</span>
          <button class="btn btn-primary btn-sm load-test-btn">Load &amp; Run</button>
        </div>
      `;

      resetPidColors(tc.processes);
      const totalTime = tc.gantt.length ? tc.gantt[tc.gantt.length - 1][2] : 1;
      renderGanttInto(card.querySelector(".test-gantt"), tc.gantt, totalTime);

      card.querySelector(".load-test-btn").addEventListener("click", () => {
        loadIntoSimulator(tc.algorithm, tc.processes, false);
      });

      grid.appendChild(card);
    });
  } catch (err) {
    showError(err.message);
  }
}

// ---------- Load Any Preset into Main Simulator ----------
function loadIntoSimulator(algorithm, processes, aging = false, agingInterval = 2) {
  state.processes = processes.map((p) => ({ ...p }));
  setAlgorithm(algorithm);
  document.getElementById("simAgingToggle").checked = Boolean(aging);
  document.getElementById("simAgingInterval").value = String(agingInterval);
  renderInputTable();
  switchTab("simulator");
  runSimulation(true);
}

// ---------- Event Listeners & Init ----------
function init() {
  // Tabs
  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // Algorithm buttons
  document.querySelectorAll(".algo-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setAlgorithm(btn.dataset.algo);
      runSimulation(true);
    });
  });

  // Aging toggle in simulator
  document.getElementById("simAgingToggle").addEventListener("change", () => runSimulation(true));
  document.getElementById("simAgingInterval").addEventListener("change", () => {
    if (document.getElementById("simAgingToggle").checked) runSimulation(true);
  });

  // Input table buttons
  document.getElementById("btnAddProcess").addEventListener("click", addProcessRow);
  document.getElementById("btnRandom").addEventListener("click", generateRandomProcesses);
  document.getElementById("btnSample").addEventListener("click", () => {
    state.processes = DEFAULT_PROCESSES.map((p) => ({ ...p }));
    renderInputTable();
    runSimulation(true);
  });
  document.getElementById("btnRunSim").addEventListener("click", () => runSimulation(false));

  // Playback buttons
  document.getElementById("btnPlayPause").addEventListener("click", togglePlayback);
  document.getElementById("btnPrev").addEventListener("click", () => {
    stopPlayback();
    if (!state.simData) return;
    state.currentStep = Math.max(-1, state.currentStep - 1);
    renderStepView();
  });
  document.getElementById("btnNext").addEventListener("click", () => {
    stopPlayback();
    if (!state.simData) return;
    const maxIdx = state.simData.selected.timeline.length - 1;
    state.currentStep = Math.min(maxIdx, state.currentStep + 1);
    renderStepView();
  });
  document.getElementById("btnFinish").addEventListener("click", () => {
    stopPlayback();
    if (!state.simData) return;
    state.currentStep = state.simData.selected.timeline.length - 1;
    renderStepView();
  });
  document.getElementById("btnResetStep").addEventListener("click", () => {
    stopPlayback();
    state.currentStep = -1;
    renderStepView();
  });

  document.getElementById("speedSlider").addEventListener("input", (e) => {
    state.speed = Number(e.target.value);
    document.getElementById("speedLabel").textContent = `${state.speed}x`;
    if (state.playing) {
      stopPlayback();
      togglePlayback();
    }
  });

  // Compare, Aging Demo, Test Cases buttons
  document.getElementById("btnRefreshCompare").addEventListener("click", () => runSimulation(true));
  document.getElementById("btnRunAgingDemo").addEventListener("click", loadAgingDemo);
  document.getElementById("btnRerunTests").addEventListener("click", loadLectureTests);

  // Initial load
  renderInputTable();
  setAlgorithm("FCFS");
  runSimulation(true);
}

document.addEventListener("DOMContentLoaded", init);
