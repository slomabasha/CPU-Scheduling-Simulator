# CPU Scheduling Simulator (OS Project 1)

An interactive, minimalist **CPU Scheduling Simulator** built with Python (standard library only) and a clean HTML/CSS/JS frontend connected via a local JSON API — **100% offline, zero external dependencies**.

## Included Algorithms
1. **FCFS (Non-preemptive)** — Built directly on the clean FCFS logic from `OS_project.py`, plus a dedicated **Convoy Effect** demo (`P1=24, P2=3, P3=3` → Avg WT `17.00` vs `3.00`).
2. **Non-preemptive SJF** — Picks the ready process with the smallest burst time; ties broken by FCFS.
3. **Preemptive SJF (SRTF)** — Preempts whenever a newly arrived process has a shorter burst than the running process's remaining time, with a live **Remaining** column and preemption log.
4. **Non-preemptive Priority** — Smallest number = highest priority, with optional **Aging** and a dedicated **Starvation & Aging** demo.

## Features
- Step-by-step interactive **Gantt Chart** builder (`Play / Pause`, `Prev`, `Next`, `Finish`, speed control).
- Per-process metrics table (`Arrival`, `Burst`, `Priority`, live `Remaining`, `Completion`, `TAT`, `WT`, `RT`) + averages.
- **Scheduling Criteria Panel**: CPU Utilization, Throughput, Avg TAT, Avg WT, Avg RT, and Context Switches.
- **Compare Mode**: Side-by-side table and bar charts comparing all 4 algorithms on `Avg WT`, `Avg TAT`, and `Context Switches`.
- **Convoy Effect Demo**: Side-by-side comparison of the lecture's two FCFS arrival orders.
- **Starvation & Aging Demo**: Side-by-side Priority scheduling without aging vs. with aging, including priority boost events.
- **Lecture Test Cases**: Automated PASS/FAIL verification against expected lecture answers with one-click loading.

## Quick Start
```bash
python main.py
```
Your default browser will open automatically at `http://127.0.0.1:8000` (or the next free port).

## Local API Endpoints
| Endpoint | Method | Purpose |
| :--- | :---: | :--- |
| `/api/simulate` | `POST` | Runs the chosen algorithm and compares all 4 on the same process list |
| `/api/convoy` | `GET` | Runs both FCFS Convoy Effect lecture cases (`Avg WT 17` vs `3`) |
| `/api/aging` | `POST` | Runs the Starvation vs. Aging demo with configurable aging interval |
| `/api/tests` | `GET` | Runs all lecture test cases and validates results against expected answers |
