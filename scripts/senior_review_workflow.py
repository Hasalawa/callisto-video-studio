# ==============================================================================
# Callisto Video Studio — Multi-Agent Senior Code Review Workflow (run_workflow)
# ==============================================================================
# Fan-out orchestration script for Antigravity's `run_workflow` tool.
# Launches 4 specialized senior reviewer agents in parallel across:
#   1. Rust Core Architecture & SOLID Compliance (crates/callisto-core)
#   2. SQLite Persistence & Tauri IPC Security (crates/callisto-db & src-tauri)
#   3. React/TypeScript Frontend & State Separation (src/)
#   4. Release Readiness, Performance & Documentation Audit
# ==============================================================================

REVIEW_ANGLES = [
    {
        "role": "Principal Rust Architect",
        "target": "crates/callisto-core/src",
        "focus": (
            "Audit crates/callisto-core/src for SOLID compliance, rational integer frame timing, "
            "design pattern implementation (Command, Strategy, Factory, Builder, FSM), "
            "memory-bounded media probing, and zero unsafe/todo!/unwrap anti-patterns."
        ),
    },
    {
        "role": "Senior Security & Persistence Engineer",
        "target": "crates/callisto-db/src and src-tauri",
        "focus": (
            "Audit crates/callisto-db/src and src-tauri for SQLite WAL transactional safety, "
            "schema migrations V1-V3, interrupted export recovery, Tauri v2 least-privilege capabilities, "
            "path traversal guards, subprocess argument isolation, and signed auto-update rollback."
        ),
    },
    {
        "role": "Senior React & TypeScript Engineer",
        "target": "src/",
        "focus": (
            "Audit src/ for strict TypeScript typing (zero 'any'), component decomposition "
            "(virtualized timeline subcomponents, 6 modular Inspector tabs, separated playbackEngine "
            "and aiSubtitleAndVfxService), and non-blocking UI responsiveness."
        ),
    },
    {
        "role": "Senior QA & Release Engineer",
        "target": "tests and documentation",
        "focus": (
            "Audit crates/callisto-core/src/lib.rs tests, src/test/App.test.tsx, and root documentation "
            "(ARCHITECTURE.md, USER_GUIDE.md, SECURITY.md, RELEASE_CHECKLIST.md) for end-to-end "
            "coverage and honest disclosure of known limitations."
        ),
    },
]

RESULT_SCHEMA = {
    "type": "object",
    "properties": {
        "angle": {"type": "string"},
        "passed": {"type": "boolean"},
        "score_out_of_10": {"type": "number"},
        "strengths": {"type": "array", "items": {"type": "string"}},
        "findings": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["angle", "passed", "score_out_of_10", "strengths", "findings"],
}

phase("Parallel Senior Engineering Audit")
results = await parallel(
    REVIEW_ANGLES,
    lambda item: agent(
        prompt=(
            f"You are acting as {item['role']} reviewing Callisto Video Studio.\n"
            f"Target scope: {item['target']}\n"
            f"Assignment: {item['focus']}\n"
            "Inspect the relevant files in the workspace and return your structured assessment."
        ),
        schema=RESULT_SCHEMA,
        role=item["role"],
        type_name="research",
    ),
)

phase("Aggregate Senior Review Verdict")
all_passed = all(r["passed"] for r in results)
avg_score = sum(r["score_out_of_10"] for r in results) / max(1, len(results))
log(f"Overall Senior Review Passed: {all_passed} (Average Score: {avg_score:.1f}/10)")
for r in results:
    log(f"[{r['angle']}] Score: {r['score_out_of_10']}/10 | Passed: {r['passed']}")
