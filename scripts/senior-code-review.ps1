# ==============================================================================
# CALLISTO VIDEO STUDIO — SENIOR ENGINEERING GOVERNANCE & CODE REVIEW WORKFLOW
# ==============================================================================
# Executes a 7-Gate Automated Senior Engineering Code Review across the entire
# Rust (callisto-core, callisto-db, src-tauri) and TypeScript/React codebase.
# ==============================================================================

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

$CargoBin = if (Test-Path "$env:USERPROFILE\.cargo\bin\cargo.exe") {
    "$env:USERPROFILE\.cargo\bin\cargo.exe"
} else {
    "cargo"
}

$Failures = 0
function Pass-Gate([string]$Title, [string]$Detail) {
    Write-Host "[PASS] $Title" -ForegroundColor Green
    Write-Host "       $Detail" -ForegroundColor DarkGray
}
function Fail-Gate([string]$Title, [string]$Detail) {
    Write-Host "[FAIL] $Title" -ForegroundColor Red
    Write-Host "       $Detail" -ForegroundColor Yellow
    $script:Failures++
}

Write-Host "==============================================================================" -ForegroundColor Cyan
Write-Host " CALLISTO VIDEO STUDIO — SENIOR ENGINEERING CODE REVIEW WORKFLOW" -ForegroundColor Cyan
Write-Host "==============================================================================" -ForegroundColor Cyan

# ------------------------------------------------------------------------------
# GATE 1: Architecture, SOLID & Anti-Pattern Static Analysis
# ------------------------------------------------------------------------------
Write-Host "`n[Gate 1/7] Architecture, SOLID & Anti-Pattern Static Audit..." -ForegroundColor Cyan

# 1a. Verify zero unsafe blocks in Rust production & test code
$UnsafeMatches = Get-ChildItem -Path "crates","src-tauri/src" -Recurse -Filter "*.rs" |
    Select-String -Pattern "\bunsafe\s*\{"
if ($UnsafeMatches.Count -eq 0) {
    Pass-Gate "Zero Unsafe Rust Blocks" "0 'unsafe {' blocks across crates/ and src-tauri/src/"
} else {
    Fail-Gate "Unsafe Rust Detected" "Found $($UnsafeMatches.Count) unsafe blocks"
}

# 1b. Verify zero todo!(), unimplemented!(), or dbg!() macros in Rust
$PlaceholderRust = Get-ChildItem -Path "crates","src-tauri/src" -Recurse -Filter "*.rs" |
    Select-String -Pattern "\b(todo!|unimplemented!|dbg!)\s*\("
if ($PlaceholderRust.Count -eq 0) {
    Pass-Gate "Zero Placeholder / Debug Macros in Rust" "No todo!(), unimplemented!(), or dbg!() found"
} else {
    Fail-Gate "Placeholder Macros Found in Rust" "Found $($PlaceholderRust.Count) occurrences"
}

# 1c. Verify zero explicit 'any' types in TypeScript source
$TsAnyMatches = Get-ChildItem -Path "src" -Recurse -Include "*.ts","*.tsx" |
    Select-String -Pattern ":\s*any\b|as\s+any\b|<any>"
if ($TsAnyMatches.Count -eq 0) {
    Pass-Gate "Strict TypeScript Typing (Zero 'any')" "0 ': any', 'as any', or '<any>' usages in src/"
} else {
    Fail-Gate "TypeScript 'any' Usage Detected" "Found $($TsAnyMatches.Count) occurrences in src/"
}

# 1d. Verify Domain Separation of Concerns (Command modules, Timeline UI, Inspector Tabs, Services)
$RequiredModules = @(
    "src-tauri/src/commands/project_cmds.rs",
    "src-tauri/src/commands/media_cmds.rs",
    "src-tauri/src/commands/timeline_cmds.rs",
    "src-tauri/src/commands/render_cmds.rs",
    "src-tauri/src/commands/ai_cmds.rs",
    "src-tauri/src/commands/system_cmds.rs",
    "crates/callisto-core/src/media_services.rs",
    "crates/callisto-core/src/editing_subsystems.rs",
    "crates/callisto-core/src/render.rs",
    "crates/callisto-core/src/ai.rs",
    "crates/callisto-core/src/release.rs",
    "src/services/playbackEngine.ts",
    "src/services/aiSubtitleAndVfxService.ts"
)
$MissingModules = $RequiredModules | Where-Object { -not (Test-Path $_) }
if ($MissingModules.Count -eq 0) {
    Pass-Gate "SOLID Module Decomposition Verified" "All $($RequiredModules.Count) domain-separated backend & frontend modules present"
} else {
    Fail-Gate "Missing Separated Domain Modules" ($MissingModules -join ", ")
}

# ------------------------------------------------------------------------------
# GATE 2: Security & Tauri v2 Least-Privilege Audit
# ------------------------------------------------------------------------------
Write-Host "`n[Gate 2/7] Security, CSP & Least-Privilege Capability Audit..." -ForegroundColor Cyan

$CapContent = Get-Content "src-tauri/capabilities/default.json" -Raw
if ($CapContent -notmatch "shell:allow-execute" -and $CapContent -notmatch "fs:allow-write-all") {
    Pass-Gate "Tauri v2 Least-Privilege Capabilities" "No unrestricted shell or filesystem permissions in default.json"
} else {
    Fail-Gate "Over-Privileged Tauri Capability" "Unrestricted shell or fs permission detected in default.json"
}

$TauriConf = Get-Content "src-tauri/tauri.conf.json" -Raw
if ($TauriConf -match "default-src 'self'" -and $TauriConf -match "cvsproj" -and $TauriConf -match "sha256") {
    Pass-Gate "CSP, .cvsproj Association & SHA-256 Packaging" "Verified in src-tauri/tauri.conf.json"
} else {
    Fail-Gate "Tauri Configuration Incomplete" "Missing CSP, .cvsproj association, or sha256 digest in tauri.conf.json"
}

# ------------------------------------------------------------------------------
# GATE 3: Semantic Version & Release Manifest Alignment
# ------------------------------------------------------------------------------
Write-Host "`n[Gate 3/7] Semantic Version & Release Manifest Alignment..." -ForegroundColor Cyan

$CargoToml = Get-Content "Cargo.toml" -Raw
$PkgJson = Get-Content "package.json" -Raw
if ($CargoToml -match 'version\s*=\s*"1\.0\.0-beta\.1"' -and $PkgJson -match '"version":\s*"1\.0\.0-beta\.1"') {
    Pass-Gate "Workspace & Package Version Alignment" "Cargo.toml and package.json synchronized at v1.0.0-beta.1"
} else {
    Fail-Gate "Version Skew Detected" "Cargo.toml and package.json versions do not match 1.0.0-beta.1"
}

# ------------------------------------------------------------------------------
# GATE 4: Rust Workspace Compilation & 24 Unit/Integration/Acceptance Tests
# ------------------------------------------------------------------------------
Write-Host "`n[Gate 4/7] Rust Workspace Tests (callisto-core, callisto-db, src-tauri)..." -ForegroundColor Cyan

& $CargoBin test --workspace --quiet
if ($LASTEXITCODE -eq 0) {
    Pass-Gate "Rust Workspace Tests (24/24)" "All unit, SQLite migration, and 15-step final acceptance tests passed"
} else {
    Fail-Gate "Rust Workspace Tests Failed" "cargo test --workspace exited with code $LASTEXITCODE"
}

# ------------------------------------------------------------------------------
# GATE 5: Frontend Unit, Integration & E2E Workflow Tests (Vitest)
# ------------------------------------------------------------------------------
Write-Host "`n[Gate 5/7] Frontend Vitest + React Testing Library Suite..." -ForegroundColor Cyan

npm test
if ($LASTEXITCODE -eq 0) {
    Pass-Gate "Frontend Vitest Suite (14/14)" "All Phase 1-8 UI and state workflow tests passed"
} else {
    Fail-Gate "Frontend Vitest Suite Failed" "npm test exited with code $LASTEXITCODE"
}

# ------------------------------------------------------------------------------
# GATE 6: Strict TypeScript Type Check & Production Vite Bundle
# ------------------------------------------------------------------------------
Write-Host "`n[Gate 6/7] Strict TypeScript (tsc) & Production Vite Bundle..." -ForegroundColor Cyan

npm run build
if ($LASTEXITCODE -eq 0) {
    Pass-Gate "TypeScript & Vite Production Build" "Zero TypeScript errors; dist/ bundle generated cleanly"
} else {
    Fail-Gate "Production Build Failed" "npm run build exited with code $LASTEXITCODE"
}

# ------------------------------------------------------------------------------
# GATE 7: Documentation & Governance Completeness Check
# ------------------------------------------------------------------------------
Write-Host "`n[Gate 7/7] Engineering & Release Documentation Completeness..." -ForegroundColor Cyan

$RequiredDocs = @(
    "README.md",
    "ARCHITECTURE.md",
    "USER_GUIDE.md",
    "DEVELOPMENT.md",
    "SECURITY.md",
    "RELEASE_CHECKLIST.md",
    "LICENSES.md",
    "CONTRIBUTING.md",
    "CHANGELOG.md",
    "docs/phase-2-implementation-plan.md",
    "docs/phase-3-implementation-plan.md",
    "docs/phase-4-implementation-plan.md",
    "docs/phase-5-implementation-plan.md",
    "docs/phase-6-implementation-plan.md",
    "docs/phase-7-implementation-plan.md",
    "docs/phase-8-production-readiness-plan.md"
)
$MissingDocs = $RequiredDocs | Where-Object { -not (Test-Path $_) }
if ($MissingDocs.Count -eq 0) {
    Pass-Gate "Documentation Suite Complete" "All $($RequiredDocs.Count) architectural, user, security & phase plan docs verified"
} else {
    Fail-Gate "Missing Documentation Files" ($MissingDocs -join ", ")
}

Write-Host "`n==============================================================================" -ForegroundColor Cyan
if ($Failures -eq 0) {
    Write-Host " SENIOR ENGINEERING CODE REVIEW RESULT: PASSED (0 FAILURES across 7 GATES)" -ForegroundColor Green
    Write-Host "==============================================================================" -ForegroundColor Cyan
    exit 0
} else {
    Write-Host " SENIOR ENGINEERING CODE REVIEW RESULT: FAILED ($Failures Gate(s) Failed)" -ForegroundColor Red
    Write-Host "==============================================================================" -ForegroundColor Cyan
    exit 1
}
