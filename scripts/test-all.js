#!/usr/bin/env node

/**
 * test-all.js - Full fast test suite for Citadel
 *
 * Runs both hook smoke tests and skill lint checks in sequence.
 * Fast (no network, no LLM calls). Suitable for CI and pre-commit.
 *
 * For execution-based scenario testing (requires claude CLI):
 *   node scripts/skill-bench.js --execute
 *
 * Usage:
 *   node scripts/test-all.js           # hooks + skills
 *   node scripts/test-all.js --strict  # treat skill WARNs as failures
 */

'use strict';

const assert = require('assert');
const { execFileSync, spawnSync } = require('child_process');
const path = require('path');

const PLUGIN_ROOT = path.resolve(__dirname, '..');
const SMOKE_TEST = path.join(PLUGIN_ROOT, 'hooks_src', 'smoke-test.js');
const SKILL_LINT = path.join(PLUGIN_ROOT, 'scripts', 'skill-lint.js');
const DEMO_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-demo.js');
const SECURITY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-security.js');
const RUNTIME_CONTRACT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-runtime-contracts.js');
const OPERATIONS_PROTOCOL_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-operations-protocol.js');
const APP_CONTRACT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-app-contracts.js');
const SUPERVISOR_CLIENT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-supervisor-client.js');
const HOOK_EVENT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-hook-events.js');
const OPENCODE_ADAPTER_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-opencode-adapter.js');
const OPENCODE_INSTALL_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-opencode-install.js');
const OPENCODE_SKILL_COMMAND_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-opencode-skill-command.js');
const RUNTIME_REGISTRY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-runtime-registry.js');
const RUNTIME_MATRIX_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-runtime-matrix.js');
const TELEMETRY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-telemetry-core.js');
const TELEMETRY_INTEGRITY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-telemetry-integrity.js');
const MEMORY_BLOCK_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-memory-blocks.js');
const REPOSITORY_MEMORY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-repository-memory.js');
const EVIDENCE_CONTRACT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-evidence-contracts.js');
const SANDBOX_PROVIDER_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-sandbox-provider.js');
const SKILL_PACKAGING_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-skill-packaging.js');
const MAP_SUBSTRATE_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-map-substrate.js');
const DELIVERY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-deliver.js');
const DELIVERY_PACKAGE_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-package-delivery.js');
const CONTINUE_ACTION_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-continue-action.js');
const NEXT_ACTION_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-next-action.js');
const ROUTE_PREVIEW_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-route-preview.js');
const LOOPS_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-loops.js');
const OPERATING_PROOF_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-operating-proof.js');
const USEFULNESS_TRIAL_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-usefulness-trial.js');
const OPERATOR_CONSOLE_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-operator-console.js');
const OPERATOR_JOURNEY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-operator-journey.js');
const FIRST_USE_OPERATOR_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-first-use-operator.js');
const VERIFICATION_PLAN_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-verification-plan.js');
const PR_READY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-pr-ready.js');
const STACK_PLAN_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-stack-plan.js');
const DEPLOY_STEWARD_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-deploy-steward.js');
const AGENTS_MD_ONLY_STEWARD_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-agents-md-only-steward.js');
const COORDINATION_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-coordination-core.js');
const COORDINATION_ATOMIC_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-coordination-claim-atomicity.js');
const HOOK_INSTALLER_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-hook-installers.js');
const CLAUDE_HOOK_INSTALLER_CONFORMANCE_TEST = path.join(
  PLUGIN_ROOT,
  'scripts',
  'test-claude-hook-installer-conformance.js'
);
const CAMPAIGN_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-campaign-core.js');
const DISCOVERY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-discovery-core.js');
const DISCOVERY_WRITER_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-discovery-writer.js');
const MOMENTUM_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-momentum-synthesizer.js');
const MOMENTUM_WATCHER_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-momentum-watcher.js');
const POLICY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-policy-core.js');
const CLAUDE_RUNTIME_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-claude-runtime.js');
const CODEX_RUNTIME_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-codex-runtime.js');
const CODEX_NATIVE_INTEGRATION_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-codex-native-integrations.js');
const CODEX_OPERATIONAL_IMPROVEMENT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-codex-operational-improvements.js');
const INSTALLER_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-installers.js');
const CLI_PACKAGE_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-cli-package.js');
const PROJECT_BOOTSTRAP_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-project-bootstrap.js');
const COMPAT_FIXTURE_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-compat-fixtures.js');
const BACKWARD_COMPAT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-backward-compat.js');
const COST_TRACKER_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-cost-tracker.js');
const DASHBOARD_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-dashboard.js');
const DOC_SYNC_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-doc-sync.js');
const FLEET_SESSION_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-fleet-session.js');
const WORKTREE_READINESS_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-worktree-readiness.js');
const POSTEDIT_TYPECHECK_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-postedit-typecheck.js');
const ROUTING_SYNC_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-routing-sync.js');
const WATCH_DEDUP_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-watch-dedup.js');
const TEAMMATE_REBALANCE_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-teammate-rebalance.js');
const DOC_SURFACES_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-doc-surfaces.js');
const SITE_STORY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-citadel-site-story.js');
const TELEMETRY_OTLP_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-telemetry-otlp.js');
const STATE_HYGIENE_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-state-hygiene.js');
const PERMISSION_AUDIT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-permission-audit.js');
const SECRETS_LENS_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-secrets-lens.js');
const QUALITY_GATE_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-quality-gate.js');
const DASHBOARD_WEB_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-dashboard-web.js');
const DASHBOARD_PERF_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-dashboard-perf.js');
const DASHBOARD_VISUAL_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-dashboard-visual.js');
const NOOP_DETECT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-noop-detect.js');
const RELEASE_INTEGRITY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-release-integrity.js');
const ACTIVATION_TELEMETRY_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-activation-telemetry.js');
const ACTIVATION_COHORT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-activation-cohort.js');
const GITHUB_TRAFFIC_SNAPSHOT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-github-traffic-snapshot.js');
const GOLDEN_PATH_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-golden-path.js');
const GOLDEN_PATH_MATRIX_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-golden-path-matrix.js');
const PRODUCT_BENCHMARK_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-product-benchmark.js');
const PRODUCT_PROOF_COHORT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-product-proof-cohort.js');
const SARIF_COORDINATES_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-sarif-coordinates.js');
const ECOSYSTEM_COMPAT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-ecosystem-compat.js');
const PRODUCT_PROOF_REPORT_TEST = path.join(PLUGIN_ROOT, 'scripts', 'test-product-proof-report.js');
const UNLOCK_TESTS = Object.freeze([
  ['Read-only PR inspection', 'test-inspect-pr.js'],
  ['Bounded loop supervision', 'test-loop-supervisor.js'],
  ['Atomic loop persistence', 'test-loop-persistence.js'],
  ['Conservative loop recovery', 'test-loop-recovery.js'],
  ['Session-end cleanup containment', 'test-session-end-cleanup.js'],
  ['Command approval hint safety', 'test-command-approvals.js'],
  ['Fleet integration admission', 'test-fleet-integration-queue.js'],
  ['Benchmark execution honesty', 'test-skill-bench-execution.js'],
  ['Timeout wrapper safety', 'test-run-with-timeout.js'],
  ['Codex consumer package closure', 'test-codex-package-closure.js'],
  ['Agent model projections', 'test-agent-projections.js'],
  ['Operations conformance', 'test-operations-conformance.js'],
  ['Operation Graph', 'test-operation-graph.js'],
  ['Operation Graph run', 'test-operation-graph-run.js'],
  ['Operation Graph effects', 'test-operation-graph-effects.js'],
  ['Operation Graph runner', 'test-operation-graph-runner.js'],
  ['Operation recovery', 'test-operation-recovery.js'],
  ['Operation receipts', 'test-operation-receipts.js'],
  ['Operation chaos', 'test-operation-chaos.js'],
  ['Operation Fork execution', 'test-operation-fork.js'],
  ['Operation Fork decisions', 'test-operation-fork-decision.js'],
  ['Operation Fork security', 'test-operation-fork-security.js'],
  ['Executor profiles', 'test-executor-profiles.js'],
  ['Account isolation', 'test-accounts.js'],
  ['Decision guidance', 'test-decision-guidance.js'],
  ['Scoped notification review', 'test-notification-read.js'],
  ['Notification HTTP integration', 'test-notification-http.js'],
  ['Private inbox host', 'test-github-inbox-host.js'],
  ['Development observations', 'test-observations.js'],
  ['Progress comparisons', 'test-progress.js'],
  ['Signed progress evidence', 'test-progress-receipts.js'],
  ['Account-bound checkpoints', 'test-work.js'],
  ['Operation Fork executors', 'test-operation-fork-executors.js'],
  ['Operation Fork proof report', 'test-operation-fork-proof.js'],
  ['Workflow compiler', 'test-workflow-compiler.js'],
  ['Pack platform', 'test-packs.js'],
  ['Signed Pack registry', 'test-pack-registry.js'],
  ['Pack journey', 'test-pack-journey.js'],
  ['GitHub verification Action', 'test-github-action.js'],
  ['External milestone gates', 'test-milestone-readiness.js'],
  ['Activation Discussion collector', 'test-activation-cohort-collect.js'],
  ['Context compress MCP confinement', 'test-context-compress.js'],
  ['Typed state MCP', 'test-citadel-state-mcp.js'],
  ['MCP handshake revision matrix', 'test-mcp-handshake-matrix.js'],
  ['MCP protocol adapter', 'test-mcp-protocol-adapter.js'],
  ['MCP server protocol conformance', 'test-mcp-server-protocols.js'],
  ['MCP external conformance provenance', 'test-mcp-conformance-pins.js'],
  ['MCP package closure', 'test-mcp-package-closure.js'],
  ['Package require closure', 'test-package-require-closure.js'],
  ['Mission Control interactions', 'test-dashboard-interactions.js'],
  ['Development dashboard', 'test-development-dashboard.js'],
  ['Team platform', 'test-team-platform.js'],
  ['Relay contract', 'test-relay-contract.js'],
  ['Reliability learning', 'test-reliability-learning.js'],
  ['Optimizer proof', 'test-optimizer.js'],
  ['Operation controller v2', 'test-operation-controller.js'],
  ['Operation controller prospective evidence', 'operation-control-prospective.js'],
  ['Application readiness benchmark', 'test-application-readiness.js'],
  ['Capability-profile benchmark', 'test-capability-profile-benchmark.js'],
  ['Representative operation pilot', 'test-representative-operation-pilot.js'],
  ['Representative operation pilot v2', 'test-representative-operation-pilot-v2.js'],
  ['V1 timeout sensitivity', 'sentient-readiness-sensitivity.js'],
  ['Freeze dependency closure', 'application-freeze-closure.js'],
  ['Local measurement arithmetic', 'local-measurement-audit.js'],
  ['Hosted site smoke contract', 'test-hosted-site-smoke-contract.js'],
  ['Public install path', 'test-public-install-path.js'],
  ['Site release source binding', 'site-release-manifest.js'],
  ['Application evidence manifest', 'test-application-evidence.js'],
  ['Application claim discipline', 'test-application-claim-discipline.js'],
  ['Application media contract', 'test-application-media.js'],
  ['Fresh-clone onboarding proof', 'fresh-clone-onboarding-proof.js'],
  ['Proof bundle', 'test-proof-bundle.js'],
  ['Governance contract kernel', 'test-governance-contracts.js'],
  ['Governance runtime authority', 'test-governance-runtime.js'],
  ['Versioned config policy', 'test-config-policy.js'],
  ['Progressive activation contract', 'test-config-activation.js'],
  ['Progressive activation consumers', 'test-config-consumers.js'],
  ['Hook product bundles', 'test-hook-bundles.js'],
  ['Governed adoption lifecycle', 'test-adoption-lifecycle.js'],
  ['Governed adoption evolution', 'test-adoption-evolution.js'],
  ['Governed unharness compatibility', 'test-unharness-governed.js'],
  ['Governance Port alpha', 'test-control-plane.js'],
  ['Governance Port stdio transport', 'test-control-plane-stdio.js'],
  ['Public contracts package', 'test-public-contracts-package.js'],
  ['Real User Proof v2', 'test-product-proof-v2.js'],
  ['Proof experiment contracts', 'test-experiment-contracts.js'],
  ['Recovery A/B experiment', 'test-experiment-operation-recovery.js'],
  ['Safety-gate A/B experiment', 'test-experiment-safety-gates.js'],
  ['JudgeEval experiment', 'test-experiment-judge-eval.js'],
  ['Fleet ablation experiment', 'test-experiment-fleet-ablation.js'],
  ['Deploy-steward A/B experiment', 'test-experiment-deploy-steward.js'],
  ['Live GitHub steward A/B harness', 'test-live-github-steward-ab-proof.js'],
  ['Package-bloat experiment', 'test-experiment-package-bloat.js'],
  ['Governed lifecycle real-use proof', 'test-governed-lifecycle-usecases.js'],
  ['Fail-honest orchestration semantics', 'test-orchestration-semantics.js'],
].map(([label, file]) => Object.freeze([label, path.join(PLUGIN_ROOT, 'scripts', file)])));

const STRICT = process.argv.includes('--strict');

function statusFromExitCode(status) {
  if (status === 0) return 'pass';
  if (status === 2) return 'advisory';
  return 'fail';
}

function dashboardPerfAccepted(status) {
  return status === 'pass' || status === 'advisory';
}

function aggregateExitCode(dashboardPerfStatus, requiredChecksPassed = true) {
  if (!requiredChecksPassed || dashboardPerfStatus === 'fail') return 1;
  if (dashboardPerfStatus === 'advisory') return 2;
  return dashboardPerfStatus === 'pass' ? 0 : 1;
}

function suiteSuccessMessage(dashboardPerfStatus) {
  return dashboardPerfStatus === 'advisory'
    ? 'All correctness checks passed; dashboard performance timing is INCONCLUSIVE (ADVISORY).\n'
    : 'All tests pass.\n';
}

const dashboardPerfStatusFixture = process.argv.find((argument) => argument.startsWith('--dashboard-perf-status-fixture='));
if (dashboardPerfStatusFixture) {
  const status = dashboardPerfStatusFixture.split('=', 2)[1];
  const requiredChecksPassed = !process.argv.includes('--dashboard-perf-other-failure');
  console.log(`Dashboard perf: ${String(status).toUpperCase()}`);
  if (requiredChecksPassed && dashboardPerfAccepted(status)) console.log(suiteSuccessMessage(status));
  process.exit(aggregateExitCode(status, requiredChecksPassed));
}

if (process.argv.includes('--test-dashboard-perf-status')) {
  const runAggregateFixture = (status, otherFailure = false) => spawnSync(process.execPath, [
    __filename,
    `--dashboard-perf-status-fixture=${status}`,
    ...(otherFailure ? ['--dashboard-perf-other-failure'] : []),
  ], { cwd: PLUGIN_ROOT, encoding: 'utf8' });
  const passingAggregate = runAggregateFixture('pass');
  const advisoryAggregate = runAggregateFixture('advisory');
  const failingAggregate = runAggregateFixture('fail');
  const mixedFailureAggregate = runAggregateFixture('advisory', true);
  assert.equal(statusFromExitCode(0), 'pass');
  assert.equal(statusFromExitCode(2), 'advisory');
  assert.equal(statusFromExitCode(1), 'fail');
  assert.equal(passingAggregate.status, 0, 'aggregate full pass must exit 0');
  assert.equal(advisoryAggregate.status, 2, 'aggregate advisory must remain machine-distinct with exit 2');
  assert.equal(failingAggregate.status, 1, 'aggregate timing failure must exit 1');
  assert.equal(mixedFailureAggregate.status, 1, 'ordinary failures must dominate an advisory and exit 1');
  assert(advisoryAggregate.stdout.includes('Dashboard perf: ADVISORY'));
  assert(advisoryAggregate.stdout.includes('INCONCLUSIVE (ADVISORY)'));
  assert(!advisoryAggregate.stdout.includes('Dashboard perf: PASS'));
  assert.equal(dashboardPerfAccepted('advisory'), true,
    'an advisory may reach the aggregate inconclusive exit instead of the ordinary failure path');
  assert(!suiteSuccessMessage('advisory').includes('All tests pass'),
    'advisory aggregate output must never claim every test passed');
  assert(suiteSuccessMessage('advisory').includes('ADVISORY'),
    'advisory aggregate output must preserve the unknown timing state');
  console.log('dashboard performance aggregate status contract passed');
  process.exit(0);
}

console.log('\nCitadel Full Test Suite\n' + '='.repeat(40));
console.log('Running: hook smoke test + security tests + runtime contract test + runtime registry test + runtime matrix test + hook event test + skill lint + demo routing check + telemetry core check + telemetry integrity check + memory block check + evidence contract check + sandbox provider check + skill packaging check + map substrate check + delivery preflight check + delivery package check + continue action check + next action check + route preview check + loop core check + operating proof check + usefulness trial check + operator console check + operator journey check + first-use operator check + verification plan check + PR readiness check + stack plan check + deploy steward check + AGENTS.md-only steward check + coordination core check + hook installer check + campaign core check + discovery core check + discovery writer check + momentum synthesizer check + policy core check + Claude runtime check + Codex runtime check + Codex native integration check + Codex operational improvement check + installer check + project bootstrap check + compat fixtures + backward compat + cost tracker + dashboard + doc-sync + fleet session + worktree readiness + post-edit typecheck + routing sync + watch dedup + teammate rebalance\n');

function run(label, scriptPath, extraArgs = []) {
  console.log(`\n> ${label}`);
  console.log('-'.repeat(40));

  try {
    execFileSync(process.execPath, [scriptPath, ...extraArgs], {
      cwd: PLUGIN_ROOT,
      stdio: 'inherit',
      encoding: 'utf8',
    });
    return true;
  } catch (_err) {
    return false;
  }
}

function runWithAdvisory(label, scriptPath, extraArgs = []) {
  console.log(`\n> ${label}`);
  console.log('-'.repeat(40));
  const result = spawnSync(process.execPath, [scriptPath, ...extraArgs], {
    cwd: PLUGIN_ROOT,
    stdio: 'inherit',
    encoding: 'utf8',
  });
  if (result.error) return 'fail';
  return statusFromExitCode(result.status);
}

const hooksPassed = run('Hook Smoke Test', SMOKE_TEST);
const securityPassed = run('Security Tests', SECURITY_TEST);
const contractsPassed = run('Runtime Contract Tests', RUNTIME_CONTRACT_TEST);
const operationsProtocolPassed = run('Operations Protocol Tests', OPERATIONS_PROTOCOL_TEST);
const appContractsPassed = run('App Contract Tests', APP_CONTRACT_TEST);
const supervisorClientPassed = run('Supervisor Client Tests', SUPERVISOR_CLIENT_TEST);
const runtimeRegistryPassed = run('Runtime Registry Tests', RUNTIME_REGISTRY_TEST);
const runtimeMatrixPassed = run('Runtime Matrix Tests', RUNTIME_MATRIX_TEST);
const hookEventsPassed = run('Hook Event Tests', HOOK_EVENT_TEST);
const opencodeAdapterPassed = run('opencode Adapter Tests', OPENCODE_ADAPTER_TEST);
const opencodeInstallPassed = run('opencode Install Tests', OPENCODE_INSTALL_TEST);
const opencodeSkillCommandPassed = run('opencode Skill Command Tests', OPENCODE_SKILL_COMMAND_TEST);
const lintArgs = STRICT ? ['--warn-as-fail'] : [];
const skillsPassed = run('Skill Lint', SKILL_LINT, lintArgs);
const demoPassed = run('Demo Routing Check', DEMO_TEST);
const telemetryPassed = run('Telemetry Core Check', TELEMETRY_TEST);
const telemetryIntegrityPassed = run('Telemetry Integrity Check', TELEMETRY_INTEGRITY_TEST);
const memoryBlockPassed = run('Memory Block Check', MEMORY_BLOCK_TEST);
const repositoryMemoryPassed = run('Cross-Clone Repository Memory', REPOSITORY_MEMORY_TEST);
const evidenceContractPassed = run('Evidence Contract Check', EVIDENCE_CONTRACT_TEST);
const sandboxProviderPassed = run('Sandbox Provider Check', SANDBOX_PROVIDER_TEST);
const skillPackagingPassed = run('Skill Packaging Check', SKILL_PACKAGING_TEST);
const mapSubstratePassed = run('Map Substrate Check', MAP_SUBSTRATE_TEST);
const deliveryPassed = run('Delivery Preflight Check', DELIVERY_TEST);
const deliveryPackagePassed = run('Delivery Package Check', DELIVERY_PACKAGE_TEST);
const continueActionPassed = run('Continue Action Check', CONTINUE_ACTION_TEST);
const nextActionPassed = run('Next Action Check', NEXT_ACTION_TEST);
const routePreviewPassed = run('Route Preview Check', ROUTE_PREVIEW_TEST);
const loopsPassed = run('Loop Core Check', LOOPS_TEST);
const operatingProofPassed = run('Operating Proof Check', OPERATING_PROOF_TEST);
const usefulnessTrialPassed = run('Usefulness Trial Check', USEFULNESS_TRIAL_TEST);
const operatorConsolePassed = run('Operator Console Check', OPERATOR_CONSOLE_TEST);
const operatorJourneyPassed = run('Operator Journey Check', OPERATOR_JOURNEY_TEST);
const firstUseOperatorPassed = run('First-Use Operator Check', FIRST_USE_OPERATOR_TEST);
const verificationPlanPassed = run('Verification Plan Check', VERIFICATION_PLAN_TEST);
const prReadyPassed = run('PR Readiness Check', PR_READY_TEST);
const stackPlanPassed = run('Stack Plan Check', STACK_PLAN_TEST);
const deployStewardPassed = run('Deploy Steward Check', DEPLOY_STEWARD_TEST);
const agentsMdOnlyStewardPassed = run('AGENTS.md-only Steward Check', AGENTS_MD_ONLY_STEWARD_TEST);
const coordinationPassed = run('Coordination Core Check', COORDINATION_TEST);
const coordinationAtomicPassed = run('Coordination Atomic Claims Check', COORDINATION_ATOMIC_TEST);
const hookInstallerBasePassed = run('Hook Installer Check', HOOK_INSTALLER_TEST);
const claudeHookInstallerConformancePassed = run(
  'Claude Hook Installer Conformance Check',
  CLAUDE_HOOK_INSTALLER_CONFORMANCE_TEST
);
const hookInstallerPassed = hookInstallerBasePassed && claudeHookInstallerConformancePassed;
const campaignPassed = run('Campaign Core Check', CAMPAIGN_TEST);
const discoveryPassed = run('Discovery Core Check', DISCOVERY_TEST);
const discoveryWriterPassed = run('Discovery Writer Check', DISCOVERY_WRITER_TEST);
const momentumPassed = run('Momentum Synthesizer Check', MOMENTUM_TEST);
const momentumWatcherPassed = run('Momentum Watcher Check', MOMENTUM_WATCHER_TEST);
const policyPassed = run('Policy Core Check', POLICY_TEST);
const claudeRuntimePassed = run('Claude Runtime Check', CLAUDE_RUNTIME_TEST);
const codexRuntimePassed = run('Codex Runtime Check', CODEX_RUNTIME_TEST);
const codexNativeIntegrationPassed = run('Codex Native Integration Check', CODEX_NATIVE_INTEGRATION_TEST);
const codexOperationalImprovementPassed = run('Codex Operational Improvement Check', CODEX_OPERATIONAL_IMPROVEMENT_TEST);
const installerPassed = run('Installer Check', INSTALLER_TEST);
const cliPackagePassed = run('CLI Package Check', CLI_PACKAGE_TEST);
const projectBootstrapPassed = run('Project Bootstrap Check', PROJECT_BOOTSTRAP_TEST);
const compatFixturePassed = STRICT ? run('Compatibility Fixtures', COMPAT_FIXTURE_TEST) : true;
const backwardCompatPassed = run('Backward Compatibility', BACKWARD_COMPAT_TEST);
const costTrackerPassed = run('Cost Tracker Tests', COST_TRACKER_TEST);
const dashboardPassed = run('Dashboard Tests', DASHBOARD_TEST);
const docSyncPassed = run('Doc Sync Tests', DOC_SYNC_TEST);
const agentsMdGuidancePassed = run('AGENTS.md Guidance Tests', path.join(PLUGIN_ROOT, 'scripts', 'test-agents-md-guidance.js'));
const fleetSessionPassed = run('Fleet Session Tests', FLEET_SESSION_TEST);
const upgradeSafetyPassed = run('Version Upgrade Safety Tests', path.join(PLUGIN_ROOT, 'scripts', 'test-version-upgrades.js'));
const sessionSafetyPassed = run('Session Safety Tests', path.join(PLUGIN_ROOT, 'scripts', 'test-session-safety.js'));
const unattendedSafetyPassed = run('Unattended Safety Tests', path.join(PLUGIN_ROOT, 'scripts', 'test-unattended-safety.js'));
const worktreeReadinessPassed = run('Worktree Readiness Tests', WORKTREE_READINESS_TEST);
const postEditTypecheckPassed = run('Post-Edit Typecheck Tests', POSTEDIT_TYPECHECK_TEST);
const routingSyncPassed = run('Routing Sync Check', ROUTING_SYNC_TEST);
const watchDedupPassed = run('Watch Dedup Tests', WATCH_DEDUP_TEST);
const teammateRebalancePassed = run('Teammate Rebalance Tests', TEAMMATE_REBALANCE_TEST);
const docSurfacesPassed = run('Doc Surfaces Check', DOC_SURFACES_TEST);
const siteStoryPassed = run('Citadel Site Story Contract', SITE_STORY_TEST);
const telemetryOtlpPassed = run('Telemetry OTLP Export Tests', TELEMETRY_OTLP_TEST);
const stateHygienePassed = run('State Hygiene Tests', STATE_HYGIENE_TEST);
const permissionAuditPassed = run('Permission Audit Tests', PERMISSION_AUDIT_TEST);
const secretsLensPassed = run('Secrets Lens Tests', SECRETS_LENS_TEST);
const qualityGatePassed = run('Quality Gate Tests', QUALITY_GATE_TEST);
const dashboardWebPassed = run('Dashboard Web Tests', DASHBOARD_WEB_TEST);
const dashboardPerfStatus = runWithAdvisory('Dashboard Performance Tests', DASHBOARD_PERF_TEST);
const dashboardPerfPassed = dashboardPerfAccepted(dashboardPerfStatus);
const dashboardVisualPassed = run('Dashboard Visual Contract Tests', DASHBOARD_VISUAL_TEST);
const noopDetectPassed = run('No-op Detector Calibration', NOOP_DETECT_TEST);
const releaseIntegrityPassed = run('Release Integrity Tests', RELEASE_INTEGRITY_TEST);
const activationTelemetryPassed = run('Activation Telemetry Tests', ACTIVATION_TELEMETRY_TEST);
const activationCohortPassed = run('Activation Cohort Tests', ACTIVATION_COHORT_TEST);
const githubTrafficSnapshotPassed = run('GitHub Traffic Snapshot Tests', GITHUB_TRAFFIC_SNAPSHOT_TEST);
const goldenPathPassed = run('Golden Path Fixture Tests', GOLDEN_PATH_TEST);
const goldenPathMatrixPassed = run('Golden Path Matrix Tests', GOLDEN_PATH_MATRIX_TEST);
const productBenchmarkPassed = run('Product Benchmark Tests', PRODUCT_BENCHMARK_TEST);
const productProofCohortPassed = run('Product Proof Cohort Tests', PRODUCT_PROOF_COHORT_TEST);
const sarifCoordinatesPassed = run('SARIF Coordinate Tests', SARIF_COORDINATES_TEST);
const ecosystemCompatPassed = run('Ecosystem Compatibility Tests', ECOSYSTEM_COMPAT_TEST);
const productProofReportPassed = run('Product Proof Report Tests', PRODUCT_PROOF_REPORT_TEST);
const unlockResults = UNLOCK_TESTS.map(([label, script]) => [label, run(label, script)]);
const unlockSuitePassed = unlockResults.every(([, passed]) => passed);

console.log('\n' + '='.repeat(40));
console.log('SUMMARY');
console.log(`  Hook smoke test:    ${hooksPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Security tests:     ${securityPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Runtime contracts:  ${contractsPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Operations protocol: ${operationsProtocolPassed ? 'PASS' : 'FAIL'}`);
console.log(`  App contracts:       ${appContractsPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Supervisor client:   ${supervisorClientPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Runtime registry:   ${runtimeRegistryPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Runtime matrix:     ${runtimeMatrixPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Hook events:        ${hookEventsPassed ? 'PASS' : 'FAIL'}`);
console.log(`  opencode adapter:   ${opencodeAdapterPassed ? 'PASS' : 'FAIL'}`);
console.log(`  opencode install:   ${opencodeInstallPassed ? 'PASS' : 'FAIL'}`);
console.log(`  opencode skill cmd: ${opencodeSkillCommandPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Skill lint:         ${skillsPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Demo routing check: ${demoPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Telemetry core:     ${telemetryPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Telemetry integrity: ${telemetryIntegrityPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Memory blocks:      ${memoryBlockPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Repository memory:  ${repositoryMemoryPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Evidence contracts: ${evidenceContractPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Sandbox provider:   ${sandboxProviderPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Skill packaging:    ${skillPackagingPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Map substrate:      ${mapSubstratePassed ? 'PASS' : 'FAIL'}`);
console.log(`  Delivery preflight: ${deliveryPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Delivery package:   ${deliveryPackagePassed ? 'PASS' : 'FAIL'}`);
console.log(`  Continue action:    ${continueActionPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Next action:        ${nextActionPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Route preview:      ${routePreviewPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Loop core:          ${loopsPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Operating proof:    ${operatingProofPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Usefulness trial:   ${usefulnessTrialPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Operator console:   ${operatorConsolePassed ? 'PASS' : 'FAIL'}`);
console.log(`  Operator journey:   ${operatorJourneyPassed ? 'PASS' : 'FAIL'}`);
console.log(`  First-use operator: ${firstUseOperatorPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Verification plan:  ${verificationPlanPassed ? 'PASS' : 'FAIL'}`);
console.log(`  PR readiness:       ${prReadyPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Stack plan:         ${stackPlanPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Deploy steward:     ${deployStewardPassed ? 'PASS' : 'FAIL'}`);
console.log(`  AGENTS.md-only:     ${agentsMdOnlyStewardPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Coordination core:  ${coordinationPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Atomic claims:      ${coordinationAtomicPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Hook installers:    ${hookInstallerPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Campaign core:      ${campaignPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Discovery core:     ${discoveryPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Discovery writer:   ${discoveryWriterPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Momentum synth:     ${momentumPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Momentum watcher:   ${momentumWatcherPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Policy core:        ${policyPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Claude runtime:     ${claudeRuntimePassed ? 'PASS' : 'FAIL'}`);
console.log(`  Codex runtime:      ${codexRuntimePassed ? 'PASS' : 'FAIL'}`);
console.log(`  Codex native:       ${codexNativeIntegrationPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Codex operational:  ${codexOperationalImprovementPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Installers:         ${installerPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Package CLI:        ${cliPackagePassed ? 'PASS' : 'FAIL'}`);
console.log(`  Project bootstrap:  ${projectBootstrapPassed ? 'PASS' : 'FAIL'}`);
if (STRICT) console.log(`  Compat fixtures:    ${compatFixturePassed ? 'PASS' : 'FAIL'}`);
console.log(`  Backward compat:    ${backwardCompatPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Cost tracker:       ${costTrackerPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Dashboard:          ${dashboardPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Doc sync:           ${docSyncPassed ? 'PASS' : 'FAIL'}`);
console.log(`  AGENTS.md guidance: ${agentsMdGuidancePassed ? 'PASS' : 'FAIL'}`);
console.log(`  Fleet session:      ${fleetSessionPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Session safety: ${sessionSafetyPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Unattended safety: ${unattendedSafetyPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Worktree readiness: ${worktreeReadinessPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Post-edit typecheck: ${postEditTypecheckPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Routing sync:       ${routingSyncPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Watch dedup:        ${watchDedupPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Teammate rebalance: ${teammateRebalancePassed ? 'PASS' : 'FAIL'}`);
console.log(`  Doc surfaces:       ${docSurfacesPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Site product story: ${siteStoryPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Telemetry OTLP:     ${telemetryOtlpPassed ? 'PASS' : 'FAIL'}`);
console.log(`  State hygiene:      ${stateHygienePassed ? 'PASS' : 'FAIL'}`);
console.log(`  Permission audit:   ${permissionAuditPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Secrets lens:       ${secretsLensPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Quality gate:       ${qualityGatePassed ? 'PASS' : 'FAIL'}`);
console.log(`  Dashboard web:      ${dashboardWebPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Dashboard perf:     ${dashboardPerfStatus.toUpperCase()}`);
console.log(`  Dashboard visual:   ${dashboardVisualPassed ? 'PASS' : 'FAIL'}`);
console.log(`  No-op detector:     ${noopDetectPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Release integrity:  ${releaseIntegrityPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Activation metrics: ${activationTelemetryPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Activation cohort:  ${activationCohortPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Acquisition history: ${githubTrafficSnapshotPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Golden path fixture: ${goldenPathPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Golden path matrix:  ${goldenPathMatrixPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Product benchmark:   ${productBenchmarkPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Product proof cohort: ${productProofCohortPassed ? 'PASS' : 'FAIL'}`);
console.log(`  SARIF coordinates:   ${sarifCoordinatesPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Ecosystem compat:    ${ecosystemCompatPassed ? 'PASS' : 'FAIL'}`);
console.log(`  Product proof report: ${productProofReportPassed ? 'PASS' : 'FAIL'}`);
for (const [label, passed] of unlockResults) {
  console.log(`  ${label}: ${passed ? 'PASS' : 'FAIL'}`);
}
console.log('');

if (hooksPassed && securityPassed && contractsPassed && operationsProtocolPassed && appContractsPassed && supervisorClientPassed && runtimeRegistryPassed && runtimeMatrixPassed && hookEventsPassed && opencodeAdapterPassed && opencodeInstallPassed && opencodeSkillCommandPassed && skillsPassed && demoPassed && telemetryPassed && telemetryIntegrityPassed && memoryBlockPassed && repositoryMemoryPassed && evidenceContractPassed && sandboxProviderPassed && skillPackagingPassed && mapSubstratePassed && deliveryPassed && deliveryPackagePassed && continueActionPassed && nextActionPassed && routePreviewPassed && loopsPassed && operatingProofPassed && usefulnessTrialPassed && operatorConsolePassed && operatorJourneyPassed && firstUseOperatorPassed && verificationPlanPassed && prReadyPassed && stackPlanPassed && deployStewardPassed && agentsMdOnlyStewardPassed && coordinationPassed && coordinationAtomicPassed && hookInstallerPassed && campaignPassed && discoveryPassed && discoveryWriterPassed && momentumPassed && momentumWatcherPassed && policyPassed && claudeRuntimePassed && codexRuntimePassed && codexNativeIntegrationPassed && codexOperationalImprovementPassed && installerPassed && cliPackagePassed && projectBootstrapPassed && compatFixturePassed && backwardCompatPassed && costTrackerPassed && dashboardPassed && docSyncPassed && agentsMdGuidancePassed && fleetSessionPassed && worktreeReadinessPassed && postEditTypecheckPassed && routingSyncPassed && watchDedupPassed && teammateRebalancePassed && docSurfacesPassed && siteStoryPassed && telemetryOtlpPassed && stateHygienePassed && permissionAuditPassed && secretsLensPassed && qualityGatePassed && dashboardWebPassed && dashboardPerfPassed && dashboardVisualPassed && noopDetectPassed && releaseIntegrityPassed && activationTelemetryPassed && activationCohortPassed && githubTrafficSnapshotPassed && goldenPathPassed && goldenPathMatrixPassed && productBenchmarkPassed && productProofCohortPassed && sarifCoordinatesPassed && ecosystemCompatPassed && productProofReportPassed && unlockSuitePassed && upgradeSafetyPassed && sessionSafetyPassed && unattendedSafetyPassed) {
  console.log(suiteSuccessMessage(dashboardPerfStatus));
  console.log('Next steps:');
  console.log('  node scripts/skill-bench.js --list      see benchmark scenarios');
  console.log('  node scripts/skill-bench.js             validate scenario files');
  console.log('  node scripts/skill-bench.js --execute   run against Claude CLI');
  console.log('  node scripts/skill-bench.js --execute --runtime codex-exec   run against Codex exec\n');
  process.exit(aggregateExitCode(dashboardPerfStatus));
}

const hookFail = !hooksPassed ? 1 : 0;
const securityFail = !securityPassed ? 2 : 0;
const contractFail = !contractsPassed ? 4 : 0;
const operationsProtocolFail = !operationsProtocolPassed ? 4 : 0;
const runtimeRegistryFail = !runtimeRegistryPassed ? 8 : 0;
const runtimeMatrixFail = !runtimeMatrixPassed ? 8 : 0;
const hookEventFail = !hookEventsPassed ? 16 : 0;
const skillFail = !skillsPassed ? 32 : 0;
const demoFail = !demoPassed ? 64 : 0;
const telemetryFail = !telemetryPassed ? 128 : 0;
const telemetryIntegrityFail = !telemetryIntegrityPassed ? 268435456 : 0;
const memoryBlockFail = !memoryBlockPassed ? 536870912 : 0;
const evidenceContractFail = !evidenceContractPassed ? 1073741824 : 0;
const sandboxProviderFail = !sandboxProviderPassed ? 2 : 0;
const skillPackagingFail = !skillPackagingPassed ? 4 : 0;
const mapSubstrateFail = !mapSubstratePassed ? 8 : 0;
const deliveryFail = !deliveryPassed ? 16 : 0;
const deliveryPackageFail = !deliveryPackagePassed ? 32 : 0;
const continueActionFail = !continueActionPassed ? 64 : 0;
const nextActionFail = !nextActionPassed ? 64 : 0;
const routePreviewFail = !routePreviewPassed ? 64 : 0;
const loopsFail = !loopsPassed ? 64 : 0;
const operatingProofFail = !operatingProofPassed ? 64 : 0;
const usefulnessTrialFail = !usefulnessTrialPassed ? 64 : 0;
const operatorConsoleFail = !operatorConsolePassed ? 128 : 0;
const operatorJourneyFail = !operatorJourneyPassed ? 128 : 0;
const firstUseOperatorFail = !firstUseOperatorPassed ? 128 : 0;
const verificationPlanFail = !verificationPlanPassed ? 128 : 0;
const prReadyFail = !prReadyPassed ? 128 : 0;
const stackPlanFail = !stackPlanPassed ? 128 : 0;
const deployStewardFail = !deployStewardPassed ? 128 : 0;
const agentsMdOnlyStewardFail = !agentsMdOnlyStewardPassed ? 128 : 0;
const coordinationFail = !coordinationPassed ? 256 : 0;
const hookInstallerFail = !hookInstallerPassed ? 512 : 0;
const campaignFail = !campaignPassed ? 1024 : 0;
const discoveryFail = !discoveryPassed ? 2048 : 0;
const discoveryWriterFail = !discoveryWriterPassed ? 4096 : 0;
const momentumFail = !momentumPassed ? 8192 : 0;
const momentumWatcherFail = !momentumWatcherPassed ? 16384 : 0;
const policyFail = !policyPassed ? 32768 : 0;
const claudeRuntimeFail = !claudeRuntimePassed ? 65536 : 0;
const codexRuntimeFail = !codexRuntimePassed ? 131072 : 0;
const codexNativeIntegrationFail = !codexNativeIntegrationPassed ? 262144 : 0;
const codexOperationalImprovementFail = !codexOperationalImprovementPassed ? 524288 : 0;
const installerFail = !installerPassed ? 1048576 : 0;
const cliPackageFail = !cliPackagePassed ? 1048576 : 0;
const projectBootstrapFail = !projectBootstrapPassed ? 2097152 : 0;
const compatFixtureFail = !compatFixturePassed ? 4194304 : 0;
const backwardCompatFail = !backwardCompatPassed ? 8388608 : 0;
const costTrackerFail = !costTrackerPassed ? 16777216 : 0;
const dashboardFail = !dashboardPassed ? 33554432 : 0;
const docSyncFail = !docSyncPassed ? 33554432 : 0;
const fleetSessionFail = !fleetSessionPassed ? 67108864 : 0;
const worktreeReadinessFail = !worktreeReadinessPassed ? 134217728 : 0;
const postEditTypecheckFail = !postEditTypecheckPassed ? 1 : 0;
const routingSyncFail = !routingSyncPassed ? 64 : 0;
const watchDedupFail = !watchDedupPassed ? 16384 : 0;
const teammateRebalanceFail = !teammateRebalancePassed ? 67108864 : 0;
const docSurfacesFail = !docSurfacesPassed ? 64 : 0;
const telemetryOtlpFail = !telemetryOtlpPassed ? 128 : 0;
const stateHygieneFail = !stateHygienePassed ? 512 : 0;
const permissionAuditFail = !permissionAuditPassed ? 2 : 0;
const secretsLensFail = !secretsLensPassed ? 2 : 0;
const qualityGateFail = !qualityGatePassed ? 2 : 0;
const dashboardWebFail = !dashboardWebPassed ? 4 : 0;
const noopDetectFail = !noopDetectPassed ? 8 : 0;
const releaseIntegrityFail = !releaseIntegrityPassed ? 16 : 0;
const activationTelemetryFail = !activationTelemetryPassed ? 32 : 0;
const githubTrafficSnapshotFail = !githubTrafficSnapshotPassed ? 64 : 0;
const goldenPathFail = !goldenPathPassed ? 128 : 0;
const goldenPathMatrixFail = !goldenPathMatrixPassed ? 128 : 0;
// Exit statuses are only eight bits on common platforms, so the historical
// diagnostic bitmask can truncate to zero when a high-order check is the only
// failure. The summary above carries the per-check detail; any failed check
// must produce one portable non-zero release-gate status.

if (!hooksPassed) console.log('Hook smoke test failed. Fix hook issues before proceeding.');
if (!securityPassed) console.log('Security tests failed. DO NOT SHIP - critical vulnerabilities present.');
if (!contractsPassed) console.log('Runtime contract tests failed. Fix the contract skeleton before proceeding.');
if (!operationsProtocolPassed) console.log('Operations protocol tests failed. Fix schemas, validation, transitions, or canonical identity before proceeding.');
if (!appContractsPassed) console.log('App contract tests failed. Fix entity allowlists, lifecycle transitions, schema parity, or browser-safe packaging before proceeding.');
if (!supervisorClientPassed) console.log('Supervisor client tests failed. Fix IPC envelopes, payload privacy, versioning, or event validation before proceeding.');
if (!runtimeRegistryPassed) console.log('Runtime registry tests failed. Fix runtime metadata and detection before proceeding.');
if (!runtimeMatrixPassed) console.log('Runtime matrix tests failed. Fix adapter levels or runtime tradeoff metadata before proceeding.');
if (!hookEventsPassed) console.log('Hook event tests failed. Fix event normalization before proceeding.');
if (!opencodeAdapterPassed) console.log('opencode adapter tests failed. Fix the plugin hook runner before proceeding.');
if (!opencodeInstallPassed) console.log('opencode install tests failed. Fix the installer or agent projection before proceeding.');
if (!opencodeSkillCommandPassed) console.log('opencode skill command tests failed. Fix slash-command interception in runtimes/opencode/plugin/skill-command.js before proceeding.');
if (!skillsPassed) console.log('Skill lint failed. Fix FAIL-level issues before shipping.');
if (!demoPassed) console.log('Demo routing check failed. Fix routing bugs in docs/index.html before shipping.');
if (!telemetryPassed) console.log('Telemetry core check failed. Fix telemetry regressions before shipping.');
if (!telemetryIntegrityPassed) console.log('Telemetry integrity check failed. Fix hashing, IDs, signing, or verifier behavior before shipping.');
if (!memoryBlockPassed) console.log('Memory block check failed. Fix memory compilation, source linting, or scoped load behavior before shipping.');
if (!repositoryMemoryPassed) console.log('Repository memory check failed. Fix cross-clone identity, SQLite storage, restore conflicts, or privacy boundaries before shipping.');
if (!evidenceContractPassed) console.log('Evidence contract check failed. Fix exit evidence parsing, validation, or repair task behavior before shipping.');
if (!sandboxProviderPassed) console.log('Sandbox provider check failed. Fix provider capabilities, worktree status, or unsupported-provider errors before shipping.');
if (!skillPackagingPassed) console.log('Skill packaging check failed. Fix metadata, catalog, or scaffold behavior before shipping.');
if (!mapSubstratePassed) console.log('Map substrate check failed. Fix map generation, scoped slices, or stale detection before shipping.');
if (!deliveryPassed) console.log('Delivery preflight check failed. Fix intake parsing, campaign scaffolding, or delivery evidence contracts before shipping.');
if (!deliveryPackagePassed) console.log('Delivery package check failed. Fix review package generation or campaign evidence updates before shipping.');
if (!continueActionPassed) console.log('Continue action check failed. Fix /do continue routing or local package execution before shipping.');
if (!nextActionPassed) console.log('Next action check failed. Fix operator routing or deterministic repair execution before shipping.');
if (!routePreviewPassed) console.log('Route preview check failed. Fix /do routing preview proportionality before shipping.');
if (!loopsPassed) console.log('Loop core check failed. Fix loop contracts, registry, templates, or runner behavior before shipping.');
if (!operatingProofPassed) console.log('Operating proof check failed. Fix setup/orient/route/verify/report proof generation before shipping.');
if (!usefulnessTrialPassed) console.log('Usefulness trial check failed. Fix first-use usefulness scoring before shipping.');
if (!operatorConsolePassed) console.log('Operator console check failed. Fix decision-first operator rendering before shipping.');
if (!operatorJourneyPassed) console.log('Operator journey check failed. Fix intake-to-package-to-archive operator flow before shipping.');
if (!firstUseOperatorPassed) console.log('First-use operator check failed. Fix fresh-project /do next behavior before shipping.');
if (!verificationPlanPassed) console.log('Verification plan check failed. Fix profile selection before shipping.');
if (!prReadyPassed) console.log('PR readiness check failed. Fix final readiness gates or report generation before shipping.');
if (!stackPlanPassed) console.log('Stack plan check failed. Fix PR readiness ordering or approval-boundary reporting before shipping.');
if (!deployStewardPassed) console.log('Deploy steward check failed. Fix queue, lease, merge, deploy, or repair-task behavior before shipping.');
if (!agentsMdOnlyStewardPassed) console.log('AGENTS.md-only steward check failed. Fix the standalone AGENTS.md bootstrap or 15-agent acceptance scenario before sending it.');
if (!coordinationPassed) console.log('Coordination core check failed. Fix coordination regressions before shipping.');
if (!coordinationAtomicPassed) console.log('Atomic coordination claim check failed. Fix concurrent ownership races before shipping.');
if (!hookInstallerPassed) console.log('Hook installer check failed. Fix runtime installer regressions before shipping.');
if (!campaignPassed) console.log('Campaign core check failed. Fix campaign regressions before shipping.');
if (!discoveryPassed) console.log('Discovery core check failed. Fix discovery relay regressions before shipping.');
if (!discoveryWriterPassed) console.log('Discovery writer check failed. Fix discovery-writer regressions before shipping.');
if (!momentumPassed) console.log('Momentum synthesizer check failed. Fix momentum synthesizer before shipping.');
if (!momentumWatcherPassed) console.log('Momentum watcher check failed. Fix momentum watcher before shipping.');
if (!policyPassed) console.log('Policy core check failed. Fix policy regressions before shipping.');
if (!claudeRuntimePassed) console.log('Claude runtime check failed. Fix runtime adapter regressions before shipping.');
if (!codexRuntimePassed) console.log('Codex runtime check failed. Fix runtime adapter regressions before shipping.');
if (!codexNativeIntegrationPassed) console.log('Codex native integration check failed. Fix Codex bridge scripts, MCP, plugin, or docs before shipping.');
if (!codexOperationalImprovementPassed) console.log('Codex operational improvement check failed. Fix readiness, review ingestion, artifacts, or app-server event summarization before shipping.');
if (!installerPassed) console.log('Installer check failed. Fix Claude/Codex installer regressions before shipping.');
if (!cliPackagePassed) console.log('CLI package check failed. Fix command routing, package contents, or executable packaging before shipping.');
if (!projectBootstrapPassed) console.log('Project bootstrap check failed. Fix canonical guidance bootstrap before shipping.');
if (!compatFixturePassed) console.log('Compatibility fixture check failed. Run: node scripts/generate-fixtures.js --write');
if (!backwardCompatPassed) console.log('Backward compatibility check failed. Legacy data formats may be broken.');
if (!costTrackerPassed) console.log('Cost tracker tests failed. Fix cost-tracker.js behavior before shipping.');
if (!dashboardPassed) console.log('Dashboard tests failed. Fix dashboard rendering before shipping.');
if (!docSyncPassed) console.log('Doc-sync tests failed. Fix queue processing or report generation before shipping.');
if (!fleetSessionPassed) console.log('Fleet session tests failed. Fix Fleet work queue parsing or steward behavior before shipping.');
if (!worktreeReadinessPassed) console.log('Worktree readiness tests failed. Fix readiness profile checks before shipping.');
if (!postEditTypecheckPassed) console.log('Post-edit typecheck tests failed. Fix tsc resolution or outcome reporting in post-edit.js before shipping.');
if (!routingSyncPassed) console.log('Routing sync check failed. Run: node scripts/generate-routing.js, then commit the regenerated surfaces.');
if (!watchDedupPassed) console.log('Watch dedup tests failed. Fix marker hashing, intake dedup, or locking in scripts/watch.js before shipping.');
if (!teammateRebalancePassed) console.log('Teammate rebalance tests failed. Fix the TeammateIdle rebalance append in teammate-idle.js before shipping.');
if (!docSurfacesPassed) console.log('Doc surfaces check failed. Run: node scripts/generate-doc-surfaces.js, then commit the regenerated docs.');
if (!siteStoryPassed) console.log('Citadel site story contract failed. Fix the public operating journey before shipping.');
if (!telemetryOtlpPassed) console.log('Telemetry OTLP export tests failed. Fix mapping or state handling in telemetry-otlp-export.js before shipping.');
if (!stateHygienePassed) console.log('State hygiene tests failed. Fix expired-state sweeping in state-hygiene.js before shipping.');
if (!permissionAuditPassed) console.log('Permission audit tests failed. Fix permission-events logging or report rendering before shipping.');
if (!secretsLensPassed) console.log('Secrets lens tests failed. Fix the quality-gate secrets sweep before shipping.');
if (!qualityGatePassed) console.log('Quality gate tests failed. Fix inline suppression or lens dispatch before shipping.');
if (!dashboardWebPassed) console.log('Dashboard web tests failed. Fix scripts/dashboard-server.js or the dashboard/ UI before shipping.');
if (dashboardPerfStatus === 'fail') console.log('Dashboard performance tests failed. Fix the measured dashboard regression before shipping.');
if (dashboardPerfStatus === 'advisory') console.log('Dashboard performance timing is ADVISORY. Re-run on a quiet host before treating the budget as verified.');
if (!noopDetectPassed) console.log('No-op detector calibration failed. The detector regressed against core/skills/noop-calibration.json. Fix core/skills/noop-detect.js before shipping.');
if (!releaseIntegrityPassed) console.log('Release integrity tests failed. Fix deterministic packaging, verification, update, or rollback behavior before shipping.');
if (!activationTelemetryPassed) console.log('Activation telemetry tests failed. Fix local-only schema, privacy, migration, opt-out, or reporting behavior before shipping.');
if (!activationCohortPassed) console.log('Activation cohort tests failed. Fix opt-in sharing, privacy, cohort denominators, or milestone gates before shipping.');
if (!githubTrafficSnapshotPassed) console.log('GitHub traffic snapshot tests failed. Fix API normalization, credential redaction, or append-only history behavior before shipping.');
if (!goldenPathPassed) console.log('Golden path fixture tests failed. Fix installer, setup, route, handoff, resume, failure recovery, or rollback behavior before shipping.');
if (!goldenPathMatrixPassed) console.log('Golden path matrix tests failed. Fix real-platform aggregation, completeness, percentile, or threshold behavior before shipping.');
if (!productBenchmarkPassed) console.log('Product benchmark tests failed. Fix scenario symmetry, runner containment, evidence, or utility-gate behavior before shipping.');
if (!productProofCohortPassed) console.log('Product-proof cohort tests failed. Fix privacy, evidence identity, timing, comprehension, or retention gates before shipping.');
if (!sarifCoordinatesPassed) console.log('SARIF coordinate tests failed. Fix scanner diagnostic redaction before shipping.');
if (!ecosystemCompatPassed) console.log('Ecosystem compatibility tests failed. Fix metadata drift or external-skill compatibility before shipping.');
if (!productProofReportPassed) console.log('Product proof report tests failed. Fix scorecard completeness or evidence claims before shipping.');
if (!unlockSuitePassed) console.log('Twelve-month unlock suite failed. Fix the named operation, Pack, proof, control, team, Relay, or reliability check before shipping.');
console.log('');
process.exit(1);
