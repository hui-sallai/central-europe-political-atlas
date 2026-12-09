// Exact-hash UI/governance amendments for the source-closure checkpoint
// (docs/legal-security/ui_governance_amendments.json). Only listed presentation files with their exact sha256 may differ
// from the checkpoint baseline; data, model, engine, political-store, package and release files can never be amended.

import { approvedNewsFiles } from './news-refresh-amendments.mjs';
import { approvedDataRefreshFiles } from './data-refresh-amendments.mjs';
import { approvedPoliticalAdmissionFiles, approvedGermanyExtensionFiles } from './political-admission-amendments.mjs';
export const UI_AMENDMENTS_FILE = 'docs/legal-security/ui_governance_amendments.json';
export const UI_CLASSIFICATIONS = ['LEGAL_NOTICE', 'PRIVACY_NOTICE', 'SOURCE_ATTRIBUTION_UI', 'METHODOLOGY_PRESENTATION', 'DATA_PRESENTATION', 'SECURITY_PRESENTATION'];
const FALSE_FLAGS = ['canonical_data_change_allowed', 'public_research_data_change_allowed', 'political_data_change_allowed', 'model_change_allowed', 'release_change_allowed'];
const AMENDABLE = /^src\/(app|components|lib)\//;
// Owner usability brief 2026-11-14: register the dedicated German page in existing locale navigation.
// Exact file only, still subject to the same SHA-256 record and all five false flags.
const LOCALE_ROUTE_FILE = 'src/i18n/config.ts';
const NEVER_AMENDABLE = [/^src\/lib\/atlasModels\//, /^src\/app\/atlas-model-data\//, /^src\/app\/var-registered-inputs\.json\//, /^src\/data\//, /^public\/research-data\//, /^package\.json$/, /^pnpm-lock\.yaml$/, /(^|\/)release\.json$/, /^src\/lib\/[^/]*Engine\.ts$/, /^src\/lib\/timeSeriesTransforms\.ts$/];
const WILDCARD = /[*?[\]{}]/;
// Next route names are literal repository paths, not glob patterns. Exact two-file scope only.
const COUNTRY_PROFILE_ROUTES = new Set(['src/app/(zh)/countries/[slug]/page.tsx', 'src/app/(english)/en/countries/[slug]/page.tsx']);
const hasWildcard = (file) => WILDCARD.test(file) && !COUNTRY_PROFILE_ROUTES.has(file);

export function amendablePath(file) {
  return (AMENDABLE.test(file) || file === LOCALE_ROUTE_FILE) && !NEVER_AMENDABLE.some((re) => re.test(file)) && !hasWildcard(file);
}

// Returns the approved {path -> sha256} map, or problems that invalidate the record (fail closed).
export function approvedUiFiles(amendments) {
  const approved = new Map(), problems = [];
  for (const a of amendments ?? []) {
    if (a.status !== 'owner_approved') continue;
    for (const flag of FALSE_FLAGS) if (a[flag] !== false) problems.push(`${a.amendment_id}: ${flag} must be false`);
    if (!a.baseline || !/^[0-9a-f]{40}$/.test(a.baseline)) problems.push(`${a.amendment_id}: baseline must be a full commit sha`);
    for (const f of a.files ?? []) {
      if (!f.path || hasWildcard(f.path)) problems.push(`${a.amendment_id}: wildcard or empty path ${f.path}`);
      else if (!amendablePath(f.path)) problems.push(`${a.amendment_id}: ${f.path} is not an amendable UI path`);
      if (!/^[0-9a-f]{64}$/.test(f.sha256 ?? '')) problems.push(`${a.amendment_id}: ${f.path} missing exact sha256`);
      if (!UI_CLASSIFICATIONS.includes(f.classification)) problems.push(`${a.amendment_id}: ${f.path} classification ${f.classification} not a UI/governance class`);
      approved.set(f.path, f.sha256);
    }
  }
  return { approved, problems };
}

// Owner-approved (2026-10-05): the research package zip is a gitignored build artifact created after the checkpoint runs;
// it is validated by the package build, not as a pre-existing repository file. Exact path only, and only while the path
// is untracked and gitignored — a tracked or non-ignored file at this path stays fully frozen.
// deployment_provenance.json is the per-build provenance split out of the committed release manifest (same rule: exact
// path, untracked and gitignored only).
export const BUILD_ARTIFACT_EXCLUSIONS = ['public/research-data/research-data-v2.0.zip', 'public/research-data/deployment_provenance.json'];

// Owner-approved export mirror syncs (docs/legal-security/export_mirror_sync_records.json): exact-hash public mirrors that
// research-export:check proves are regenerated from already-committed canonical src/data. Never src/data, never political
// stores, never the zip; each file pinned to its exact sha256.
export const MIRROR_SYNC_FILE = 'docs/legal-security/export_mirror_sync_records.json';
const MIRROR_FALSE_FLAGS = ['canonical_data_change_allowed', 'political_data_change_allowed', 'model_change_allowed', 'release_version_change_allowed', 'new_research_decision'];
export function mirrorSyncPath(file) {
  return /^public\/research-data\/[^*?[\]{}]+\.(json|csv)$/.test(file) && !/^public\/research-data\/political\//.test(file);
}
export function approvedMirrorFiles(records) {
  const approved = new Map(), problems = [];
  for (const r of records ?? []) {
    if (r.status !== 'owner_approved') continue;
    for (const flag of MIRROR_FALSE_FLAGS) if (r[flag] !== false) problems.push(`${r.sync_id}: ${flag} must be false`);
    if (r.verification !== 'research-export:check') problems.push(`${r.sync_id}: verification must be research-export:check`);
    for (const f of r.files ?? []) {
      if (!mirrorSyncPath(f.path ?? '')) problems.push(`${r.sync_id}: ${f.path} is not a syncable public mirror`);
      if (!/^[0-9a-f]{64}$/.test(f.sha256 ?? '')) problems.push(`${r.sync_id}: ${f.path} missing exact sha256`);
      approved.set(f.path, f.sha256);
    }
  }
  return { approved, problems };
}

// First inward-FATS publication is scoped to the separately reviewed normalized bytes.
export const fatsFirstMirror = Object.freeze({
  source: 'src/data/fats/fats_observations.json',
  mirror: 'public/research-data/fats_observations.json',
  sha256: '3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a',
  run: 'eurostat-fats-20261130',
  sync: 'eurostat-fats-first-normalized-mirror',
});

export function firstFatsMirrorApproved(mirrorSyncs, dataRefreshes, actualSource) {
  const { source, mirror, sha256, run, sync } = fatsFirstMirror;
  const publication = mirrorSyncs.filter(r => r.sync_id === sync);
  const admission = dataRefreshes.filter(r => r.run_id === run);
  if (actualSource !== sha256 || admission.length !== 1 || publication.length !== 1 ||
      publication[0].files?.length !== 1) return false;
  const sourcePins = approvedDataRefreshFiles(admission);
  const mirrorPins = approvedMirrorFiles(publication);
  return sourcePins.problems.length === 0 && mirrorPins.problems.length === 0 &&
    sourcePins.added.get(source) === sha256 && mirrorPins.approved.get(mirror) === sha256;
}

// First product-trade publication (owner approval 2026-12-01, "批准公开镜像"): the byte-identical admitted store plus one
// attribution file derived from the admitted manifest, because the store itself carries no Eurostat citation.
export const tradeFirstMirror = Object.freeze({
  source: 'src/data/trade/trade_product_observations.json',
  sourceSha256: 'f53285707e7b6386027952285e840c9d1df4fafc68f3d9ddf65af1a350d096c6',
  manifest: 'src/data/trade/trade_manifest.json',
  manifestSha256: '5be4708328fd6f5769c023c575bb1694a308770aca6701aaa9d46efad320d60b',
  mirror: 'public/research-data/trade_product_observations.json',
  attribution: 'public/research-data/trade_product_attribution.json',
  attributionSha256: 'f945b0725dc63b94701d4e6aa44a3a51df0d91ce14bf440dd025ea18ed837227',
  run: 'eurostat-comext-products-20261201',
  sync: 'eurostat-comext-products-first-mirror',
});

export function firstTradeMirrorApproved(mirrorSyncs, dataRefreshes, actualSource, actualManifest) {
  const t = tradeFirstMirror;
  const publication = mirrorSyncs.filter(r => r.sync_id === t.sync);
  const admission = dataRefreshes.filter(r => r.run_id === t.run);
  if (actualSource !== t.sourceSha256 || actualManifest !== t.manifestSha256 || admission.length !== 1 ||
      publication.length !== 1 || publication[0].files?.length !== 2) return false;
  const sourcePins = approvedDataRefreshFiles(admission);
  const mirrorPins = approvedMirrorFiles(publication);
  return sourcePins.problems.length === 0 && mirrorPins.problems.length === 0 &&
    sourcePins.added.get(t.source) === t.sourceSha256 && sourcePins.added.get(t.manifest) === t.manifestSha256 &&
    mirrorPins.approved.get(t.mirror) === t.sourceSha256 && mirrorPins.approved.get(t.attribution) === t.attributionSha256;
}

// First FIGARO value-added publication (owner approval 2026-12-02 of item B of docs/research-gvc/admission_proposal.json):
// the byte-identical admitted store plus one attribution file derived from the admitted manifest.
export const gvcFirstMirror = Object.freeze({
  source: 'src/data/gvc/gvc_figaro_observations.json',
  sourceSha256: '598e05465d5a6b8db6b2d4a5a0ab8861ef6b866906eb45c8f3c32488aae721fe',
  manifest: 'src/data/gvc/gvc_manifest.json',
  manifestSha256: '522437e70c9064c2184f53aa4d69b07af3035dd67e61c6fa230931568ea3312b',
  mirror: 'public/research-data/gvc_figaro_observations.json',
  attribution: 'public/research-data/gvc_figaro_attribution.json',
  attributionSha256: 'fec4691e1ad969e3a9baa43b534c9fca32bed4210cec0192e337d6a482099a76',
  run: 'eurostat-figaro-gvc-20261202',
  sync: 'eurostat-figaro-gvc-first-mirror',
});

export function firstGvcMirrorApproved(mirrorSyncs, dataRefreshes, actualSource, actualManifest) {
  const t = gvcFirstMirror;
  const publication = mirrorSyncs.filter(r => r.sync_id === t.sync);
  const admission = dataRefreshes.filter(r => r.run_id === t.run);
  if (actualSource !== t.sourceSha256 || actualManifest !== t.manifestSha256 || admission.length !== 1 ||
      publication.length !== 1 || publication[0].files?.length !== 2) return false;
  const sourcePins = approvedDataRefreshFiles(admission);
  const mirrorPins = approvedMirrorFiles(publication);
  return sourcePins.problems.length === 0 && mirrorPins.problems.length === 0 &&
    sourcePins.added.get(t.source) === t.sourceSha256 && sourcePins.added.get(t.manifest) === t.manifestSha256 &&
    mirrorPins.approved.get(t.mirror) === t.sourceSha256 && mirrorPins.approved.get(t.attribution) === t.attributionSha256;
}

// First energy and EU-funding publication (owner approval 2026-12-03, "批准公开镜像", of item B of
// docs/research-energy-funding/admission_proposal.json): the two byte-identical admitted stores plus one attribution file
// derived from both admitted manifests.
export const energyFundingFirstMirror = Object.freeze({
  sources: Object.freeze({
    'src/data/energy/energy_observations.json': '71ef601f1e4ac63af7499b0fd8721d7a6309e9f86ebd86668474e24a786f78d0',
    'src/data/energy/energy_manifest.json': '1c4b60f17c5d4d409e09cbed3542f8ed1947e8407df10df5c83b8d46d708ead0',
    'src/data/eu-funding/eu_funding_observations.json': '9f270f675fa6692e98811f094044cf825c397bad441afca70e709ac770118c38',
    'src/data/eu-funding/eu_funding_manifest.json': '61bbdac6f2aa8c92ee0738e8f6d9ab2524338e6e60b22e2375462623e942d00b',
  }),
  mirrors: Object.freeze({
    'public/research-data/energy_observations.json': 'src/data/energy/energy_observations.json',
    'public/research-data/eu_funding_observations.json': 'src/data/eu-funding/eu_funding_observations.json',
  }),
  attribution: 'public/research-data/energy_funding_attribution.json',
  attributionSha256: '5f1d0e04ddd4c883c61e186f5c07ef7f4ad2b0ef326f0b99717266c0bff58056',
  runs: Object.freeze(['eurostat-energy-20261202', 'eu-funding-20261202']),
  sync: 'energy-eu-funding-first-mirror',
});

// actualSources: {canonical path -> sha256 of the current bytes}.
export function firstEnergyFundingMirrorApproved(mirrorSyncs, dataRefreshes, actualSources) {
  const t = energyFundingFirstMirror;
  const publication = mirrorSyncs.filter(r => r.sync_id === t.sync);
  const admission = dataRefreshes.filter(r => t.runs.includes(r.run_id));
  if (Object.entries(t.sources).some(([p, h]) => actualSources[p] !== h) || admission.length !== t.runs.length ||
      publication.length !== 1 || publication[0].files?.length !== 3) return false;
  const sourcePins = approvedDataRefreshFiles(admission);
  const mirrorPins = approvedMirrorFiles(publication);
  return sourcePins.problems.length === 0 && mirrorPins.problems.length === 0 &&
    Object.entries(t.sources).every(([p, h]) => sourcePins.added.get(p) === h) &&
    Object.entries(t.mirrors).every(([m, s]) => mirrorPins.approved.get(m) === t.sources[s]) &&
    mirrorPins.approved.get(t.attribution) === t.attributionSha256;
}

// The four analytical files require the separate, bounded annual-panel decision.
const annualPanelFiles = new Set([
  'src/app/exploratory-annual-panel.json/route.ts', 'src/lib/exploratoryPanel.ts',
  'src/lib/exploratoryAnnualSample.server.ts', 'src/lib/exploratoryStructure.server.ts',
]);
const calendarLagFile = 'src/lib/exploratoryPanelLags.ts';
// Model implementations, static input projections and the adapters that select the
// vintage or apply the zero-shock rule need a decision independent of UI approvals.
export const workspaceModelFiles = [
  'src/app/atlas-model-data/electricity-cost.json/route.ts',
  'src/app/atlas-model-data/growth-unemployment.json/route.ts',
  'src/app/var-registered-inputs.json/route.ts',
  'src/components/VarWorkbench.tsx',
  'src/lib/atlasModels/attribution.ts',
  'src/lib/atlasModels/catalog.ts',
  'src/lib/atlasModels/electricity.ts',
  'src/lib/atlasModels/growthEmployment.ts',
  'src/lib/atlasModels/index.ts',
  'src/lib/atlasModels/scenarioAlternatives.ts',
  'src/lib/householdResearchPresentation.ts',
  'src/lib/liveScenario.ts',
  'src/lib/transparentModelResearch.ts',
];
const workspaceModelPaths = new Set(workspaceModelFiles);
function matchesWorkspaceDecision(decision, current, hashOf) {
  const files = decision?.implementation_files;
  if (decision?.status !== 'owner_approved' || decision.scope !== 'unified_workspace_models_v1' ||
      decision.baseline !== 'e663b8beb0c65877ab06b3b59b9649fe1b608c35' ||
      decision.formal_input_change_allowed !== false || decision.source_store_change_allowed !== false ||
      decision.var_response_publication_allowed !== false || decision.release_authorized !== false ||
      !Array.isArray(files) || files.length !== workspaceModelPaths.size) return false;
  const pins = new Map(files.map(file => [file?.path, file?.sha256]));
  return workspaceModelFiles.every(file => current.has(file) &&
    /^[a-f0-9]{64}$/.test(pins.get(file) ?? '') && pins.get(file) === hashOf(file));
}

// baselineFiles: {path -> sha256}; currentFiles: [path]; hashOf(path) -> sha256; lockfileApproved(): boolean;
// isUntrackedIgnored(path): boolean (git state of an excluded build artifact).
export function checkFrozenFiles({ baselineFiles, currentFiles, hashOf, amendments, lockfileApproved = () => false, isUntrackedIgnored = () => false, mirrorSyncs = [], newsRefreshes = [], dataRefreshes = [], politicalAdmissions = [], germanyExtensions = [], annualPanelApproval = null, calendarLagApproval = null, workspaceModelApproval = null }) {
  const { approved, problems } = approvedUiFiles(amendments);
  const mirrors = approvedMirrorFiles(mirrorSyncs);
  const news = approvedNewsFiles(newsRefreshes);
  const refreshes = approvedDataRefreshFiles(dataRefreshes);
  const admissions = approvedPoliticalAdmissionFiles(politicalAdmissions, hashOf);
  const germany = approvedGermanyExtensionFiles(germanyExtensions, hashOf);
  const failures = [...problems, ...mirrors.problems, ...news.problems, ...refreshes.problems, ...admissions.problems, ...germany.problems], amended = [];
  if (failures.length) return { ok: false, failures, amended };
  const excluded = new Set(BUILD_ARTIFACT_EXCLUSIONS.filter((p) => isUntrackedIgnored(p)));
  baselineFiles = Object.fromEntries(Object.entries(baselineFiles).filter(([p]) => !excluded.has(p)));
  currentFiles = currentFiles.filter((p) => !excluded.has(p));
  const current = new Set(currentFiles);
  if (annualPanelApproval || currentFiles.some(file => annualPanelFiles.has(file))) {
    const decision = annualPanelApproval;
    const pins = new Map((decision?.implementation_files ?? []).map(f => [f.path, f.sha256]));
    if (decision?.status !== 'owner_approved' || decision.scope !== 'exploratory_annual_panel_v1' ||
        decision.formal_input_change_allowed !== false || decision.source_store_change_allowed !== false ||
        pins.size !== annualPanelFiles.size || [...annualPanelFiles].some(f => !current.has(f) || pins.get(f) !== hashOf(f))) {
      failures.push('Annual exploratory panel requires its own approved scope and four exact implementation files');
    }
  }
  if (calendarLagApproval || current.has(calendarLagFile)) {
    const decision = calendarLagApproval;
    const pins = decision?.implementation_files;
    if (decision?.status !== 'owner_approved' || decision.scope !== 'exploratory_annual_panel_calendar_lags_v1' ||
        decision.formal_input_change_allowed !== false || decision.source_store_change_allowed !== false ||
        !Array.isArray(pins) || pins.length !== 1 || pins[0]?.path !== calendarLagFile ||
        !current.has(calendarLagFile) || pins[0].sha256 !== hashOf(calendarLagFile)) {
      failures.push('Calendar-year panel lags require their own approved scope and exact implementation hash');
    }
  }
  if (workspaceModelApproval || currentFiles.some(file => workspaceModelPaths.has(file))) {
    if (!matchesWorkspaceDecision(workspaceModelApproval, current, hashOf)) {
      failures.push('Unified workspace models and data routes require a bounded owner decision and exact implementation hashes');
    }
  }
  for (const name of Object.keys(baselineFiles)) if (!current.has(name)) failures.push(`Frozen file removed: ${name}`);
  for (const name of currentFiles) {
    if (annualPanelFiles.has(name) || name === calendarLagFile || workspaceModelPaths.has(name)) continue; // Independently checked against the bounded decision above.
    const baseHash = baselineFiles[name];
    if (name === fatsFirstMirror.mirror) {
      const source = fatsFirstMirror.source;
      const ok = current.has(source) && hashOf(name) === fatsFirstMirror.sha256 &&
        firstFatsMirrorApproved(mirrorSyncs, dataRefreshes, hashOf(source));
      if (!ok) failures.push('Inward FATS mirror needs its own approval and exact admitted source bytes');
      else if (baseHash !== fatsFirstMirror.sha256) amended.push(name);
      continue;
    }
    if (name === tradeFirstMirror.mirror || name === tradeFirstMirror.attribution) {
      const t = tradeFirstMirror, expected = name === t.mirror ? t.sourceSha256 : t.attributionSha256;
      const ok = current.has(t.source) && current.has(t.manifest) && hashOf(name) === expected &&
        firstTradeMirrorApproved(mirrorSyncs, dataRefreshes, hashOf(t.source), hashOf(t.manifest));
      if (!ok) failures.push('Product-trade mirror needs its own approval and exact admitted source bytes');
      else if (baseHash !== expected) amended.push(name);
      continue;
    }
    if (name === gvcFirstMirror.mirror || name === gvcFirstMirror.attribution) {
      const t = gvcFirstMirror, expected = name === t.mirror ? t.sourceSha256 : t.attributionSha256;
      const ok = current.has(t.source) && current.has(t.manifest) && hashOf(name) === expected &&
        firstGvcMirrorApproved(mirrorSyncs, dataRefreshes, hashOf(t.source), hashOf(t.manifest));
      if (!ok) failures.push('FIGARO value-added mirror needs its own approval and exact admitted source bytes');
      else if (baseHash !== expected) amended.push(name);
      continue;
    }
    if (name in energyFundingFirstMirror.mirrors || name === energyFundingFirstMirror.attribution) {
      const t = energyFundingFirstMirror, expected = name === t.attribution ? t.attributionSha256 : t.sources[t.mirrors[name]];
      const sources = Object.fromEntries(Object.keys(t.sources).map(p => [p, current.has(p) ? hashOf(p) : null]));
      const ok = hashOf(name) === expected && firstEnergyFundingMirrorApproved(mirrorSyncs, dataRefreshes, sources);
      if (!ok) failures.push('Energy and EU-funding mirror needs its own approval and exact admitted source bytes');
      else if (baseHash !== expected) amended.push(name);
      continue;
    }
    if (name === 'package.json' && baseHash) continue; // compared field-by-field by the checkpoint
    const actual = hashOf(name);
    if (baseHash && actual === baseHash) continue;
    if (name === 'pnpm-lock.yaml' && lockfileApproved()) continue;
    if (news.approved.get(name) === actual) { amended.push(name); continue; }
    // Owner-approved descriptive data refresh run: existing baseline files only, exact hashes.
    if (baseHash && refreshes.approved.get(name) === actual) { amended.push(name); continue; }
    // Owner-approved (2026-11-10) descriptive data run that declares new files: scoped new paths only, exact hashes.
    if (!baseHash && refreshes.added?.get(name) === actual) { amended.push(name); continue; }
    // Owner-approved political admission: new non-German political files only, exact hashes.
    if (!baseHash && admissions.approved.get(name) === actual) { amended.push(name); continue; }
    // Owner-approved Germany extension (1990–1998): existing Germany store/export files only, exact hashes.
    if (germany.approved.get(name) === actual) { amended.push(name); continue; }
    if (approved.has(name) && amendablePath(name) && approved.get(name) === actual) { amended.push(name); continue; }
    // First publication of the admitted FDI store requires both exact pins and identical source bytes.
    const fdiSource = 'src/data/fdi/fdi_observations.json';
    if (!baseHash && name === 'public/research-data/fdi_observations.json' && current.has(fdiSource)
        && mirrors.approved.get(name) === actual && refreshes.added.get(fdiSource) === actual && hashOf(fdiSource) === actual) {
      amended.push(name);
      continue;
    }
    if (baseHash && mirrors.approved.has(name) && mirrorSyncPath(name) && mirrors.approved.get(name) === actual) { amended.push(name); continue; }
    failures.push(baseHash ? `Frozen file changed: ${name}` : `No new production, public, UI, model or economic files permitted: ${name}`);
  }
  return { ok: failures.length === 0, failures, amended };
}

// Owner-approved (2026-10-05): private publisher evidence lives only in the gitignored local-evidence/ folder and is
// never committed. Where the file is present (owner machine) its sha256 is verified exactly; in a clean checkout (CI)
// the record must still point into local-evidence/, be gitignored, untracked and carry a well-formed sha256.
// Returns 'verified' | 'absent_private_evidence'; throws on any violation.
export function checkPrivateEvidence({ archivePath, sha256, exists, hashOf, isUntrackedIgnored }) {
  if (!/^local-evidence\/[0-9a-f]{64}\.raw$/.test(archivePath ?? '')) throw new Error(`evidence path must be local-evidence/<sha256>.raw: ${archivePath}`);
  if (!/^[0-9a-f]{64}$/.test(sha256 ?? '')) throw new Error(`evidence sha256 malformed for ${archivePath}`);
  if (!isUntrackedIgnored(archivePath)) throw new Error(`private evidence must be gitignored and untracked: ${archivePath}`);
  if (exists(archivePath)) {
    if (hashOf(archivePath) !== sha256) throw new Error(`private evidence hash mismatch: ${archivePath}`);
    return 'verified';
  }
  return 'absent_private_evidence';
}
