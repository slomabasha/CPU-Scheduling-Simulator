"""
CPU Scheduling Engine
=====================
Implements the 4 required CPU scheduling algorithms in clean, readable Python:
  1. FCFS (Non-preemptive) — based directly on OS_project.py
  2. Non-preemptive SJF    — shortest burst first, ties broken by FCFS
  3. Preemptive SJF (SRTF) — shortest remaining time first, updates remaining on preemption
  4. Non-preemptive Priority (smallest number = highest priority, with optional Aging)
"""

ALGORITHMS = [
    "FCFS",
    "Non-preemptive SJF",
    "Preemptive SJF (SRTF)",
    "Non-preemptive Priority",
]


def _add_gantt_tick(gantt, pid, t):
    """Merge consecutive 1-unit ticks of the same process into one Gantt block."""
    if gantt and gantt[-1][0] == pid and gantt[-1][2] == t:
        gantt[-1] = (pid, gantt[-1][1], t + 1)
    else:
        gantt.append((pid, t, t + 1))


def build_result(processes, gantt, completion, first_start, timeline, preemptions=None, aging_log=None):
    """Compute per-process metrics and overall scheduling criteria."""
    rows = []
    total_tat = 0
    total_wt = 0
    total_rt = 0
    total_burst = 0

    for p in processes:
        pid = p["pid"]
        arr = p["arrival"]
        burst = p["burst"]
        fin = completion[pid]
        tat = fin - arr          # Turnaround Time = Completion - Arrival
        wt = tat - burst         # Waiting Time    = TAT - Burst
        rt = first_start[pid] - arr  # Response Time = First Start - Arrival

        total_tat += tat
        total_wt += wt
        total_rt += rt
        total_burst += burst

        rows.append({
            "pid": pid,
            "arrival": arr,
            "burst": burst,
            "priority": p.get("priority", 1),
            "start": first_start[pid],
            "completion": fin,
            "tat": tat,
            "wt": wt,
            "rt": rt,
        })

    n = len(processes)
    total_time = gantt[-1][2] if gantt else 0
    non_idle_blocks = [b for b in gantt if b[0] != "IDLE"]
    context_switches = max(0, len(non_idle_blocks) - 1)
    cpu_utilization = round((total_burst / total_time) * 100, 2) if total_time > 0 else 0.0
    throughput = round(n / total_time, 4) if total_time > 0 else 0.0

    return {
        "gantt": [[pid, s, e] for pid, s, e in gantt],
        "rows": rows,
        "timeline": timeline,
        "preemptions": preemptions or [],
        "aging_log": aging_log or [],
        "avg_tat": round(total_tat / n, 2) if n else 0.0,
        "avg_wt": round(total_wt / n, 2) if n else 0.0,
        "avg_rt": round(total_rt / n, 2) if n else 0.0,
        "cpu_utilization": cpu_utilization,
        "throughput": throughput,
        "context_switches": context_switches,
        "total_time": total_time,
    }


def _build_step_timeline(processes, gantt, algo_label):
    """
    Build a 1-second step-by-step timeline from a non-preemptive Gantt chart
    so the UI can animate the Gantt chart and Remaining column second by second.
    """
    rem = {p["pid"]: p["burst"] for p in processes}
    prio = {p["pid"]: p.get("priority", 1) for p in processes}
    timeline = []
    gantt_so_far = []

    for pid, start, end in gantt:
        for t in range(start, end):
            _add_gantt_tick(gantt_so_far, pid, t)
            arrived_now = [p["pid"] for p in processes if p["arrival"] == t]
            events = []
            if arrived_now:
                events.append("Arrived: " + ", ".join(arrived_now))

            if pid == "IDLE":
                events.append("CPU Idle — no process in ready queue")
                ready_queue = []
            else:
                if t == start:
                    events.append(f"Dispatched {pid} ({algo_label})")
                rem[pid] -= 1
                if rem[pid] == 0:
                    events.append(f"{pid} completed at t={t + 1}")
                else:
                    events.append(f"Running {pid} (remaining={rem[pid]})")

                ready_queue = [
                    {"pid": p["pid"], "remaining": rem[p["pid"]], "priority": prio[p["pid"]]}
                    for p in processes
                    if p["arrival"] <= t and p["pid"] != pid and rem[p["pid"]] > 0
                ]

            timeline.append({
                "time": t,
                "end_time": t + 1,
                "running": pid,
                "remaining": dict(rem),
                "effective_priorities": dict(prio),
                "ready_queue": ready_queue,
                "event": " | ".join(events),
                "preempted": False,
                "gantt_so_far": [[b[0], b[1], b[2]] for b in gantt_so_far],
            })

    return timeline


# ==========================================
# 1. CPU Scheduling: FCFS (from OS_project.py)
# ==========================================
def run_fcfs(processes):
    if not processes:
        return build_result([], [], {}, {}, [])

    # Stable sort by arrival time (keeps input order for ties, e.g. Convoy Effect)
    procs = sorted([dict(p) for p in processes], key=lambda x: x["arrival"])
    t = 0
    gantt = []
    first_start = {}
    completion = {}

    for p in procs:
        if t < p["arrival"]:
            gantt.append(("IDLE", t, p["arrival"]))
            t = p["arrival"]

        start = t
        finish = t + p["burst"]
        first_start[p["pid"]] = start
        completion[p["pid"]] = finish
        gantt.append((p["pid"], start, finish))
        t = finish

    timeline = _build_step_timeline(processes, gantt, "FCFS — arrival order")
    return build_result(processes, gantt, completion, first_start, timeline)


# ==========================================
# 2. CPU Scheduling: Non-preemptive SJF
# ==========================================
def run_sjf(processes):
    if not processes:
        return build_result([], [], {}, {}, [])

    pending = [dict(p, _idx=i) for i, p in enumerate(processes)]
    t = 0
    gantt = []
    first_start = {}
    completion = {}

    while pending:
        # All processes that have arrived by time t
        ready = [p for p in pending if p["arrival"] <= t]

        if not ready:
            next_arrival = min(p["arrival"] for p in pending)
            gantt.append(("IDLE", t, next_arrival))
            t = next_arrival
            continue

        # Smallest burst wins; ties broken by FCFS (arrival time, then input order)
        chosen = min(ready, key=lambda p: (p["burst"], p["arrival"], p["_idx"]))
        pending.remove(chosen)

        start = t
        finish = t + chosen["burst"]
        first_start[chosen["pid"]] = start
        completion[chosen["pid"]] = finish
        gantt.append((chosen["pid"], start, finish))
        t = finish

    timeline = _build_step_timeline(processes, gantt, "SJF — shortest burst")
    return build_result(processes, gantt, completion, first_start, timeline)


# ==========================================
# 3. CPU Scheduling: Preemptive SJF (SRTF)
# ==========================================
def run_srtf(processes):
    if not processes:
        return build_result([], [], {}, {}, [])

    procs = [dict(p, _idx=i) for i, p in enumerate(processes)]
    rem = {p["pid"]: p["burst"] for p in procs}
    prio = {p["pid"]: p.get("priority", 1) for p in procs}
    first_start = {}
    completion = {}
    gantt = []
    timeline = []
    preemptions = []

    t = 0
    done = 0
    n = len(procs)
    current_pid = None

    while done < n:
        ready = [p for p in procs if p["arrival"] <= t and rem[p["pid"]] > 0]
        arrived_now = [p["pid"] for p in procs if p["arrival"] == t]

        if not ready:
            _add_gantt_tick(gantt, "IDLE", t)
            current_pid = None
            timeline.append({
                "time": t,
                "end_time": t + 1,
                "running": "IDLE",
                "remaining": dict(rem),
                "effective_priorities": dict(prio),
                "ready_queue": [],
                "event": "CPU Idle — waiting for next arrival",
                "preempted": False,
                "gantt_so_far": [[b[0], b[1], b[2]] for b in gantt],
            })
            t += 1
            continue

        # Shortest remaining time wins; keep running process on equal remaining time
        chosen = min(
            ready,
            key=lambda p: (
                rem[p["pid"]],
                0 if p["pid"] == current_pid else 1,
                p["arrival"],
                p["_idx"],
            ),
        )
        pid = chosen["pid"]

        events = []
        if arrived_now:
            events.append("Arrived: " + ", ".join(arrived_now))

        was_preempted = False
        if current_pid is not None and current_pid != pid and rem[current_pid] > 0:
            was_preempted = True
            events.append(
                f"Preempted {current_pid} (rem={rem[current_pid]}) by {pid} (rem={rem[pid]})"
            )
            preemptions.append({
                "time": t,
                "preempted_pid": current_pid,
                "preempted_rem": rem[current_pid],
                "by_pid": pid,
                "by_rem": rem[pid],
                "remaining_snapshot": dict(rem),
            })
        elif current_pid != pid:
            events.append(f"Selected {pid} (shortest remaining={rem[pid]})")

        current_pid = pid
        if pid not in first_start:
            first_start[pid] = t

        _add_gantt_tick(gantt, pid, t)
        rem[pid] -= 1

        if rem[pid] == 0:
            completion[pid] = t + 1
            done += 1
            events.append(f"{pid} completed at t={t + 1}")
        else:
            events.append(f"Running {pid} (remaining={rem[pid]})")

        waiting = sorted(
            [p for p in ready if p["pid"] != pid],
            key=lambda p: (rem[p["pid"]], p["arrival"], p["_idx"]),
        )
        timeline.append({
            "time": t,
            "end_time": t + 1,
            "running": pid,
            "remaining": dict(rem),
            "effective_priorities": dict(prio),
            "ready_queue": [
                {"pid": p["pid"], "remaining": rem[p["pid"]], "priority": prio[p["pid"]]}
                for p in waiting
            ],
            "event": " | ".join(events),
            "preempted": was_preempted,
            "gantt_so_far": [[b[0], b[1], b[2]] for b in gantt],
        })

        if rem[pid] == 0:
            current_pid = None
        t += 1

    return build_result(procs, gantt, completion, first_start, timeline, preemptions=preemptions)


# ==========================================
# 4. CPU Scheduling: Non-preemptive Priority (+ Optional Aging)
# ==========================================
def run_priority(processes, aging=False, aging_interval=2):
    """
    Non-preemptive Priority Scheduling:
    - Smallest priority number = highest priority (e.g., 1 is higher than 5).
    - Ties are broken by FCFS (arrival time, then input order).
    - When aging=True, every waiting process has its priority improved by 1
      (down to minimum 1) after every `aging_interval` time units spent waiting.
    """
    if not processes:
        return build_result([], [], {}, {}, [])

    procs = [dict(p, _idx=i) for i, p in enumerate(processes)]
    rem = {p["pid"]: p["burst"] for p in procs}
    eff_prio = {p["pid"]: p.get("priority", 1) for p in procs}
    wait_ticks = {p["pid"]: 0 for p in procs}
    first_start = {}
    completion = {}
    gantt = []
    timeline = []
    aging_log = []

    t = 0
    done = 0
    n = len(procs)
    current = None
    interval = max(1, int(aging_interval))

    while done < n:
        arrived_now = [p["pid"] for p in procs if p["arrival"] == t]
        events = []
        if arrived_now:
            events.append("Arrived: " + ", ".join(arrived_now))

        # Apply aging to processes that have been waiting in the ready queue
        if aging:
            for p in procs:
                pid = p["pid"]
                is_waiting = (
                    p["arrival"] < t
                    and rem[pid] > 0
                    and (current is None or current["pid"] != pid)
                )
                if is_waiting and wait_ticks[pid] > 0 and wait_ticks[pid] % interval == 0:
                    if eff_prio[pid] > 1:
                        old_p = eff_prio[pid]
                        eff_prio[pid] -= 1
                        msg = f"Aging boosted {pid}: P{old_p} → P{eff_prio[pid]} (waited {wait_ticks[pid]}t)"
                        events.append(msg)
                        aging_log.append({
                            "time": t,
                            "pid": pid,
                            "from_priority": old_p,
                            "to_priority": eff_prio[pid],
                            "waited": wait_ticks[pid],
                        })

        # Select next process only when CPU is free (non-preemptive)
        if current is None:
            ready = [p for p in procs if p["arrival"] <= t and rem[p["pid"]] > 0]
            if ready:
                current = min(
                    ready,
                    key=lambda p: (eff_prio[p["pid"]], p["arrival"], p["_idx"]),
                )
                first_start[current["pid"]] = t
                events.append(
                    f"Selected {current['pid']} (highest priority P={eff_prio[current['pid']]})"
                )

        if current is None:
            _add_gantt_tick(gantt, "IDLE", t)
            events.append("CPU Idle — waiting for next arrival")
            timeline.append({
                "time": t,
                "end_time": t + 1,
                "running": "IDLE",
                "remaining": dict(rem),
                "effective_priorities": dict(eff_prio),
                "ready_queue": [],
                "event": " | ".join(events),
                "preempted": False,
                "gantt_so_far": [[b[0], b[1], b[2]] for b in gantt],
            })
            t += 1
            continue

        pid = current["pid"]
        _add_gantt_tick(gantt, pid, t)
        rem[pid] -= 1

        # Increment wait counter for all other ready processes during tick [t, t+1]
        waiting = [
            p for p in procs
            if p["arrival"] <= t and rem[p["pid"]] > 0 and p["pid"] != pid
        ]
        for wp in waiting:
            wait_ticks[wp["pid"]] += 1

        if rem[pid] == 0:
            completion[pid] = t + 1
            done += 1
            events.append(f"{pid} completed at t={t + 1}")
            current = None
        else:
            events.append(f"Running {pid} (P={eff_prio[pid]}, remaining={rem[pid]})")

        waiting_sorted = sorted(
            waiting,
            key=lambda p: (eff_prio[p["pid"]], p["arrival"], p["_idx"]),
        )
        timeline.append({
            "time": t,
            "end_time": t + 1,
            "running": pid,
            "remaining": dict(rem),
            "effective_priorities": dict(eff_prio),
            "ready_queue": [
                {"pid": p["pid"], "remaining": rem[p["pid"]], "priority": eff_prio[p["pid"]]}
                for p in waiting_sorted
            ],
            "event": " | ".join(events),
            "preempted": False,
            "gantt_so_far": [[b[0], b[1], b[2]] for b in gantt],
        })
        t += 1

    return build_result(procs, gantt, completion, first_start, timeline, aging_log=aging_log)


def run_algorithm(name, processes, aging=False, aging_interval=2):
    if name == "FCFS":
        return run_fcfs(processes)
    if name == "Non-preemptive SJF":
        return run_sjf(processes)
    if name == "Preemptive SJF (SRTF)":
        return run_srtf(processes)
    if name == "Non-preemptive Priority":
        return run_priority(processes, aging=aging, aging_interval=aging_interval)
    raise ValueError(f"Unsupported algorithm: {name}")


def compare_all(processes, aging=False, aging_interval=2):
    """Run all 4 algorithms on the same input processes."""
    return {
        name: run_algorithm(name, processes, aging=aging, aging_interval=aging_interval)
        for name in ALGORITHMS
    }
