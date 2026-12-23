"""
Built-in Lecture Test Cases & Demos
====================================
Includes the lecture's official examples with expected answers to verify
the simulator's accuracy, plus the Convoy Effect and Starvation/Aging demos.
"""

from scheduler import run_algorithm, run_fcfs, run_priority


LECTURE_TEST_CASES = [
    {
        "id": "fcfs_convoy_1",
        "title": "FCFS — Convoy Effect (Order: P1, P2, P3)",
        "algorithm": "FCFS",
        "description": "Long job P1 (24) arrives first ahead of short jobs P2 (3) and P3 (3), creating a severe convoy effect.",
        "processes": [
            {"pid": "P1", "arrival": 0, "burst": 24, "priority": 1},
            {"pid": "P2", "arrival": 0, "burst": 3, "priority": 2},
            {"pid": "P3", "arrival": 0, "burst": 3, "priority": 3},
        ],
        "expected": {"avg_wt": 17.0, "avg_tat": 27.0},
    },
    {
        "id": "fcfs_convoy_2",
        "title": "FCFS — Convoy Effect Reversed (Order: P2, P3, P1)",
        "algorithm": "FCFS",
        "description": "Same processes as above, but short jobs P2 and P3 arrive first — cutting Avg WT from 17 to 3.",
        "processes": [
            {"pid": "P2", "arrival": 0, "burst": 3, "priority": 2},
            {"pid": "P3", "arrival": 0, "burst": 3, "priority": 3},
            {"pid": "P1", "arrival": 0, "burst": 24, "priority": 1},
        ],
        "expected": {"avg_wt": 3.0, "avg_tat": 13.0},
    },
    {
        "id": "fcfs_staggered",
        "title": "FCFS — Staggered Arrivals (OS_project.py Sample)",
        "algorithm": "FCFS",
        "description": "Classic staggered arrivals P1(0,5), P2(1,3), P3(2,8) from the original script.",
        "processes": [
            {"pid": "P1", "arrival": 0, "burst": 5, "priority": 2},
            {"pid": "P2", "arrival": 1, "burst": 3, "priority": 1},
            {"pid": "P3", "arrival": 2, "burst": 8, "priority": 3},
        ],
        "expected": {"avg_wt": 3.33, "avg_tat": 8.67},
    },
    {
        "id": "sjf_lecture",
        "title": "Non-preemptive SJF — Lecture Example",
        "algorithm": "Non-preemptive SJF",
        "description": "Four processes arriving at t=0 (bursts 6, 8, 7, 3). SJF runs P4 → P1 → P3 → P2.",
        "processes": [
            {"pid": "P1", "arrival": 0, "burst": 6, "priority": 2},
            {"pid": "P2", "arrival": 0, "burst": 8, "priority": 3},
            {"pid": "P3", "arrival": 0, "burst": 7, "priority": 1},
            {"pid": "P4", "arrival": 0, "burst": 3, "priority": 4},
        ],
        "expected": {"avg_wt": 7.0, "avg_tat": 13.0},
    },
    {
        "id": "srtf_lecture",
        "title": "Preemptive SJF (SRTF) — Lecture Example",
        "algorithm": "Preemptive SJF (SRTF)",
        "description": "P1 starts at t=0 (burst 8), gets preempted at t=1 by P2 (burst 4). Demonstrates live Remaining updates.",
        "processes": [
            {"pid": "P1", "arrival": 0, "burst": 8, "priority": 2},
            {"pid": "P2", "arrival": 1, "burst": 4, "priority": 1},
            {"pid": "P3", "arrival": 2, "burst": 9, "priority": 4},
            {"pid": "P4", "arrival": 3, "burst": 5, "priority": 3},
        ],
        "expected": {"avg_wt": 6.5, "avg_tat": 13.0},
    },
    {
        "id": "priority_lecture",
        "title": "Non-preemptive Priority — Lecture Example",
        "algorithm": "Non-preemptive Priority",
        "description": "Five processes at t=0 with priorities 3, 1, 4, 5, 2 (smallest number = highest priority).",
        "processes": [
            {"pid": "P1", "arrival": 0, "burst": 10, "priority": 3},
            {"pid": "P2", "arrival": 0, "burst": 1, "priority": 1},
            {"pid": "P3", "arrival": 0, "burst": 2, "priority": 4},
            {"pid": "P4", "arrival": 0, "burst": 1, "priority": 5},
            {"pid": "P5", "arrival": 0, "burst": 5, "priority": 2},
        ],
        "expected": {"avg_wt": 8.2, "avg_tat": 12.0},
    },
]


def run_lecture_tests():
    """Execute every lecture test case and verify actual results against expected values."""
    results = []
    passed_count = 0

    for tc in LECTURE_TEST_CASES:
        actual = run_algorithm(tc["algorithm"], tc["processes"])
        exp_wt = tc["expected"]["avg_wt"]
        exp_tat = tc["expected"]["avg_tat"]
        passed = (
            abs(actual["avg_wt"] - exp_wt) < 0.01
            and abs(actual["avg_tat"] - exp_tat) < 0.01
        )
        if passed:
            passed_count += 1

        results.append({
            "id": tc["id"],
            "title": tc["title"],
            "algorithm": tc["algorithm"],
            "description": tc["description"],
            "processes": tc["processes"],
            "expected_wt": exp_wt,
            "actual_wt": actual["avg_wt"],
            "expected_tat": exp_tat,
            "actual_tat": actual["avg_tat"],
            "gantt": actual["gantt"],
            "passed": passed,
        })

    return {
        "passed": passed_count,
        "total": len(results),
        "cases": results,
    }


def run_convoy_demo():
    """Run the lecture's two FCFS Convoy Effect cases side by side."""
    case_1_procs = [
        {"pid": "P1", "arrival": 0, "burst": 24, "priority": 1},
        {"pid": "P2", "arrival": 0, "burst": 3, "priority": 2},
        {"pid": "P3", "arrival": 0, "burst": 3, "priority": 3},
    ]
    case_2_procs = [
        {"pid": "P2", "arrival": 0, "burst": 3, "priority": 2},
        {"pid": "P3", "arrival": 0, "burst": 3, "priority": 3},
        {"pid": "P1", "arrival": 0, "burst": 24, "priority": 1},
    ]
    return {
        "case1": {
            "label": "Case 1: P1 (24), P2 (3), P3 (3)",
            "processes": case_1_procs,
            "result": run_fcfs(case_1_procs),
        },
        "case2": {
            "label": "Case 2: P2 (3), P3 (3), P1 (24)",
            "processes": case_2_procs,
            "result": run_fcfs(case_2_procs),
        },
    }


def run_starvation_aging_demo(aging_interval=2):
    """
    Demonstrate Starvation in Non-preemptive Priority scheduling and how Aging solves it.
    P_LOW arrives early (t=1) with low priority (P=4) while high-priority jobs (P=1)
    keep arriving continuously.
    """
    processes = [
        {"pid": "P1", "arrival": 0, "burst": 4, "priority": 1},
        {"pid": "P_LOW", "arrival": 1, "burst": 3, "priority": 4},
        {"pid": "P2", "arrival": 2, "burst": 4, "priority": 1},
        {"pid": "P3", "arrival": 5, "burst": 4, "priority": 1},
        {"pid": "P4", "arrival": 9, "burst": 4, "priority": 1},
        {"pid": "P5", "arrival": 13, "burst": 4, "priority": 1},
    ]
    without_aging = run_priority(processes, aging=False)
    with_aging = run_priority(processes, aging=True, aging_interval=aging_interval)

    low_before = next(r for r in without_aging["rows"] if r["pid"] == "P_LOW")
    low_after = next(r for r in with_aging["rows"] if r["pid"] == "P_LOW")

    return {
        "processes": processes,
        "aging_interval": aging_interval,
        "without_aging": without_aging,
        "with_aging": with_aging,
        "summary": {
            "target_pid": "P_LOW",
            "initial_priority": 4,
            "wait_without_aging": low_before["wt"],
            "wait_with_aging": low_after["wt"],
            "start_without_aging": low_before["start"],
            "start_with_aging": low_after["start"],
            "wait_saved": low_before["wt"] - low_after["wt"],
        },
    }
