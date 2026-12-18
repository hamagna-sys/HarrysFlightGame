import './lab.css';
import {
  ArrowHelper,
  Box3,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import promptDoc from '../../docs/GEMINI_MODEL_PROMPT.md?raw';
import { bindAircraftModel } from '../aircraft/model/bindModel';
import type { AircraftModel, ModelReport } from '../aircraft/model/contract';
import { ModelAnimator } from '../aircraft/model/ModelAnimator';
import { MODELS } from '../aircraft/models';
import { AIRCRAFT } from '../aircraft/specs';
import { prototypeFighter } from '../aircraft/specs/prototypeFighter';
import type { AircraftSpec } from '../aircraft/types';
import { createInputs } from '../flight/FlightModel';
import { checkModel } from './checks';
import { type CustomPlane, deleteCustomPlane, loadCustomPlanes, saveCustomPlane } from './customPlanes';
import { compileModel, extractPrompt, type GeminiData, parseAnswer, slugify } from './geminiImport';
import { GROUPS, type PlaneStatus, planeStatuses } from './planeList';
import { autoBase, BASE_PLANES, buildSpec, climbRateOf, stallSpeedOf, topSpeedOf } from './specFromData';

/**
 * The Model Lab: paste an aircraft model made with Gemini, check it against the model contract,
 * look at it from outside and from the cockpit, turn its data into a flight model, and fly it.
 */

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ui = {
  planeName: $<HTMLInputElement>('plane-name'),
  copyPrompt: $<HTMLButtonElement>('copy-prompt'),
  copyStatus: $<HTMLElement>('copy-status'),
  answer: $<HTMLTextAreaElement>('answer'),
  build: $<HTMLButtonElement>('build'),
  status: $<HTMLElement>('status'),
  builtin: $<HTMLSelectElement>('builtin'),
  myPlanes: $<HTMLUListElement>('my-planes'),
  checks: $<HTMLUListElement>('checks'),
  askFix: $<HTMLButtonElement>('ask-fix'),
  name: $<HTMLInputElement>('name'),
  base: $<HTMLSelectElement>('base'),
  figures: $<HTMLTableElement>('figures'),
  notes: $<HTMLUListElement>('notes'),
  fly: $<HTMLButtonElement>('fly'),
  save: $<HTMLButtonElement>('save'),
  download: $<HTMLButtonElement>('download'),
  viewport: $<HTMLElement>('viewport'),
  listToggle: $<HTMLButtonElement>('list-toggle'),
  listCount: $<HTMLElement>('list-count'),
  list: $<HTMLElement>('plane-list'),
  listClose: $<HTMLButtonElement>('list-close'),
  listSummary: $<HTMLElement>('pl-summary'),
  listBody: $<HTMLElement>('pl-body'),
};

/** Which planes the "Planes to build" list shows. */
let listFilter: 'all' | 'to-build' | 'done' = 'all';

// ---------------------------------------------------------------- 3D view

const renderer = new WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
ui.viewport.appendChild(renderer.domElement);
const scene = new Scene();
scene.background = new Color(0xc6dcea);
const camera = new PerspectiveCamera(45, 1, 0.02, 500);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
scene.add(new HemisphereLight(0xeaf4ff, 0x5d6b4a, 1.6));
const sun = new DirectionalLight(0xffffff, 2.2);
sun.position.set(-6, 10, -4);
scene.add(sun);

const stage = new Group(); // grid, person and nose arrow, placed under each model
scene.add(stage);
const grid = new GridHelper(40, 40, 0x557088, 0x88a2b4);
stage.add(grid);
const person = makePerson();
stage.add(person);
const noseArrow = new ArrowHelper(new Vector3(0, 0, -1), new Vector3(), 1.5, 0xd33a2c, 0.4, 0.25);
stage.add(noseArrow);

function resize() {
  const w = ui.viewport.clientWidth;
  const h = ui.viewport.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / Math.max(h, 1);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- State

interface Shown {
  root: Group;
  model: AircraftModel;
  report: ModelReport;
  animator: ModelAnimator;
}
let shown: Shown | null = null;
/** The pasted plane currently in the Lab (null when showing a built-in one or nothing). */
let current: { code: string; data: GeminiData | null; answer: string } | null = null;
let currentSpec: AircraftSpec | null = null;
const toggles = { controls: false, prop: false, hits: false };
const hitMat = new MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.3, depthWrite: false });
const savedHitMats = new Map<Mesh, Material | Material[]>();

function show(root: Group, model: AircraftModel, report: ModelReport, spin: 1 | -1) {
  if (shown) {
    scene.remove(shown.root);
    dispose(shown.root);
  }
  savedHitMats.clear();
  shown = { root, model, report, animator: new ModelAnimator(model, spin) };
  scene.add(root);

  // Ground under the wheels, the person ahead of the far wingtip, the arrow ahead of the nose.
  const box = new Box3().setFromObject(model.exterior);
  const size = Math.max(model.size.length, model.size.wingspan, 4);
  stage.position.y = box.isEmpty() ? 0 : box.min.y;
  person.position.set(box.isEmpty() ? -3 : box.min.x + 0.6, 0, box.isEmpty() ? -2 : box.min.z - 0.6); // off the far wingtip
  noseArrow.position.set(0, (box.isEmpty() ? 0 : box.max.y - box.min.y) * 0.5, box.isEmpty() ? -3 : box.min.z - 0.4);

  orbit.target.set(0, 0, 0);
  camera.position.set(size * 1.0, size * 0.45, -size * 1.15);
  setView('outside');
  applyHits();
}

/** Empty the stage and the right-hand panel, ready for a new plane. */
function clearStage() {
  if (shown) {
    scene.remove(shown.root);
    dispose(shown.root);
  }
  shown = null;
  current = null;
  savedHitMats.clear();
  ui.checks.innerHTML = '<li class="muted">Build a model to check it.</li>';
  ui.askFix.hidden = true;
  updateSpec();
}

function setView(v: 'outside' | 'cockpit') {
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-view]')) b.classList.toggle('on', b.dataset.view === v);
  if (!shown) return;
  shown.animator.setView(v === 'cockpit' ? 'cockpit' : 'chase');
  stage.visible = v === 'outside';
  if (v === 'cockpit') {
    // Look around from the pilot's eye: orbit a point just ahead of it.
    const eye = shown.model.eye;
    camera.position.copy(eye);
    orbit.target.copy(eye).add(new Vector3(0, 0, -0.01));
    orbit.enableZoom = false;
    orbit.enablePan = false;
    camera.fov = 70;
  } else {
    const size = Math.max(shown.model.size.length, shown.model.size.wingspan, 4);
    orbit.target.set(0, 0, 0);
    camera.position.set(size * 1.0, size * 0.45, -size * 1.15);
    orbit.enableZoom = true;
    orbit.enablePan = true;
    camera.fov = 45;
  }
  camera.updateProjectionMatrix();
}

function applyHits() {
  if (!shown) return;
  for (const node of shown.model.hitZones.values()) {
    node.visible = toggles.hits;
    node.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      if (toggles.hits) {
        if (!savedHitMats.has(o)) savedHitMats.set(o, o.material);
        o.material = hitMat;
      } else if (savedHitMats.has(o)) {
        o.material = savedHitMats.get(o)!;
      }
    });
  }
}

const inputs = createInputs();
let last = performance.now();
function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (shown) {
    const t = now / 1000;
    inputs.pitch = toggles.controls ? Math.sin(t * 1.7) : 0;
    inputs.roll = toggles.controls ? Math.sin(t * 1.3) : 0;
    inputs.yaw = toggles.controls ? Math.sin(t * 0.9) : 0;
    shown.animator.animate(dt, { controls: inputs, throttle: toggles.prop ? 0.5 : 0, airbrake: toggles.controls ? 0.5 + 0.5 * Math.sin(t) : 0, gearDown: true });
    // Hold the propeller still when it isn't meant to spin.
    if (!toggles.prop) for (const p of shown.model.propellers) p.node.rotation.z = 0;
  }
  orbit.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- Building

function setStatus(text: string, kind: 'ok' | 'error' | '' = '') {
  ui.status.textContent = text;
  ui.status.className = `status ${kind}`;
}

function build() {
  const answer = ui.answer.value;
  const parsed = parseAnswer(answer);
  if (!parsed.code) {
    setStatus(parsed.problems.join('\n'), 'error');
    return;
  }
  let root: Group;
  try {
    root = compileModel(parsed.code)();
  } catch (e) {
    setStatus((e as Error).message, 'error');
    return;
  }
  const { model, report } = bindAircraftModel(root);
  current = { code: parsed.code, data: parsed.data, answer };
  const spin = (parsed.data?.propRotationFromCockpit ?? '').toLowerCase().startsWith('anti') ? -1 : 1;
  show(root, model, report, spin);
  renderChecks(model, report, parsed.data);
  ui.name.value = parsed.data?.name || ui.planeName.value || 'My plane';
  ui.base.value = 'auto';
  const lines = report.errors.length
    ? `Built, but it has ${report.errors.length} problem(s) to fix before it can fly (see the checklist).`
    : 'Built! Check it over, then fly it.';
  setStatus([lines, ...parsed.problems].join('\n'), report.errors.length ? 'error' : 'ok');
  updateSpec();
}

let fixList: string[] = [];

function renderChecks(model: AircraftModel, report: ModelReport, data: GeminiData | null) {
  const checks = checkModel(model, report, data);
  fixList = checks.filter((c) => c.level !== 'pass').map((c) => c.text);
  ui.askFix.hidden = !current || fixList.length === 0;
  ui.checks.replaceChildren(
    ...checks.map((c) => {
      const li = document.createElement('li');
      li.className = c.level;
      li.textContent = c.text;
      return li;
    }),
  );
}

/** Work out the flight model (with test flights), then fill in the figures table. */
function updateSpec() {
  currentSpec = null;
  setButtons();
  if (!shown || !current) {
    ui.figures.replaceChildren();
    ui.notes.innerHTML = shown ? '<li>This plane is already in the game. Paste a Gemini answer to make a new one.</li>' : '';
    ui.name.value = '';
    return;
  }
  ui.figures.innerHTML = '<tr><td class="muted">Test-flying it…</td></tr>';
  ui.notes.replaceChildren();
  const { model, report } = shown;
  const data = current.data;
  setTimeout(() => {
    const name = ui.name.value.trim() || 'My plane';
    const baseChoice = BASE_PLANES.find((b) => b.id === ui.base.value);
    const base = !baseChoice || baseChoice.id === 'auto' ? autoBase(data) : baseChoice.spec;
    const { spec, notes } = buildSpec({ data, model, id: `lab-${slugify(name)}`, name, base, calibrate: true });
    const top = topSpeedOf(spec) * 3.6;
    const climb = climbRateOf(spec);
    const stall = stallSpeedOf(spec) * 3.6;
    const row = (label: string, real: number | undefined, game: number, unit: string, digits = 0) =>
      `<tr><td>${label}</td><td>${real ? real.toFixed(digits) : '–'}</td><td>${game.toFixed(digits)}</td><td class="muted">${unit}</td></tr>`;
    ui.figures.innerHTML =
      '<thead><tr><th></th><th>Real</th><th>Game</th><th></th></tr></thead>' +
      row('Top speed', data?.topSpeed_kmh, top, 'km/h') +
      row('Stall speed', data?.stallSpeed_kmh, stall, 'km/h') +
      row('Climb', data?.climbRate_ms, climb, 'm/s', 1) +
      row('Mass', data?.loadedMass_kg, spec.mass, 'kg') +
      row('Guns', (data?.armament ?? []).reduce((t, a) => t + (a.count ?? 0), 0) || undefined, model.muzzles.length, '');
    if ((data?.topSpeedAltitude_m ?? 0) > 500) notes.unshift(`The real top speed was at ${Math.round(data!.topSpeedAltitude_m!)} m; the game's figure is at sea level.`);
    notes.push(`Handles like the ${base === prototypeFighter ? 'WW2-style test fighter' : base.name}.`);
    ui.notes.replaceChildren(
      ...notes.map((n) => {
        const li = document.createElement('li');
        li.textContent = n;
        return li;
      }),
    );
    currentSpec = report.errors.length ? null : spec;
    setButtons();
  }, 30);
}

function setButtons() {
  const ok = !!currentSpec && !!current;
  ui.fly.disabled = ui.save.disabled = ui.download.disabled = !ok;
}

function saveCurrent(): CustomPlane | null {
  if (!current || !currentSpec) return null;
  const plane: CustomPlane = {
    id: currentSpec.id,
    name: currentSpec.name,
    code: current.code,
    data: current.data,
    base: ui.base.value,
    spec: currentSpec,
    savedAt: Date.now(),
  };
  try {
    saveCustomPlane(plane);
  } catch (e) {
    setStatus(`Couldn't save: ${(e as Error).message}`, 'error');
    return null;
  }
  renderMyPlanes();
  return plane;
}

// ---------------------------------------------------------------- My planes & built-ins

function renderMyPlanes() {
  renderPlaneList();
  const list = loadCustomPlanes();
  if (list.length === 0) {
    ui.myPlanes.innerHTML = '<li class="muted">None yet.</li>';
    return;
  }
  ui.myPlanes.replaceChildren(
    ...list.map((p) => {
      const li = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = p.name;
      label.title = p.name;
      li.append(label, button('Open', () => openSaved(p)), button('Fly', () => fly(p.id)), button('Delete', () => {
        if (!confirm(`Delete "${p.name}" from your planes?`)) return;
        deleteCustomPlane(p.id);
        renderMyPlanes();
      }));
      return li;
    }),
  );
}

function openSaved(p: CustomPlane) {
  ui.answer.value = '```typescript\n' + p.code + '\n```\n\n' + (p.data ? '```json\n' + JSON.stringify(p.data, null, 2) + '\n```\n' : '');
  build();
  ui.name.value = p.name;
  ui.base.value = p.base;
  updateSpec();
}

function fly(id: string) {
  window.location.href = `./?plane=${encodeURIComponent(id)}&map=flat`;
}

function showBuiltin(modelId: string) {
  const factory = MODELS[modelId];
  if (!factory) return;
  const spec = [...AIRCRAFT, prototypeFighter].find((a) => a.modelId === modelId);
  const { model, report } = bindAircraftModel(factory());
  current = null;
  show(model.root, model, report, spec?.propeller?.rotation ?? 1);
  renderChecks(model, report, null);
  updateSpec();
  setStatus(`Showing the ${spec?.name ?? modelId}, already in the game.`);
}

for (const id of Object.keys(MODELS)) {
  const spec = [...AIRCRAFT, prototypeFighter].find((a) => a.modelId === id);
  const o = document.createElement('option');
  o.value = id;
  o.textContent = spec?.name ?? id;
  ui.builtin.appendChild(o);
}
for (const b of BASE_PLANES) {
  const o = document.createElement('option');
  o.value = b.id;
  o.textContent = b.label;
  ui.base.appendChild(o);
}

// ---------------------------------------------------------------- Prompt

/** The prompt text from docs/GEMINI_MODEL_PROMPT.md (the ```text block), for the chosen plane. */
function promptFor(plane: string): string {
  return extractPrompt(promptDoc).replaceAll('<AIRCRAFT>', plane || 'the aircraft I name next');
}

async function copyPrompt() {
  const text = promptFor(ui.planeName.value.trim());
  try {
    await navigator.clipboard.writeText(text);
    const lines = text.trimEnd().split('\n').length;
    ui.copyStatus.innerHTML =
      `Copied the whole prompt (${lines} lines, ending with <code>}</code>). ` +
      'Paste it into Gemini, then copy Gemini\'s <b>whole</b> answer into box 2.';
  } catch {
    // No clipboard access: put it in the box to copy by hand.
    ui.answer.value = text;
    ui.answer.select();
    ui.copyStatus.textContent = 'Press Ctrl+C to copy the prompt from box 2, then replace it with Gemini\'s answer.';
  }
}

// ---------------------------------------------------------------- Wiring

ui.copyPrompt.addEventListener('click', () => void copyPrompt());
ui.askFix.addEventListener('click', () => {
  const text =
    'A checker found these problems in the model. Please fix them and send the whole answer again ' +
    '(the complete ```typescript block, then the ```json block):\n' +
    fixList.map((f) => `- ${f}`).join('\n');
  navigator.clipboard.writeText(text).then(
    () => (ui.askFix.textContent = 'Copied! Paste it into Gemini'),
    () => window.prompt('Copy this and paste it into Gemini:', text),
  );
  setTimeout(() => (ui.askFix.textContent = 'Copy a fix request for Gemini'), 3000);
});
ui.build.addEventListener('click', build);
// Pasting a new plane's code replaces whatever was in the box and clears the stage. Pasting just a data
// block (Gemini's JSON, copied on its own) adds it to the code already there.
ui.answer.addEventListener('paste', (e) => {
  const text = e.clipboardData?.getData('text/plain') ?? '';
  if (/createAircraftModel|THREE\./.test(text)) {
    e.preventDefault();
    ui.answer.value = text;
    ui.answer.setSelectionRange(text.length, text.length);
    clearStage();
    setStatus(parseAnswer(text).data
      ? 'New plane pasted. Press "Build it".'
      : 'New plane pasted. Paste Gemini\'s data block under it too, then press "Build it".');
  } else if (text.trim()) {
    if (current) clearStage();
    // After the browser has pasted it in.
    setTimeout(() => {
      const parsed = parseAnswer(ui.answer.value);
      if (parsed.code && parsed.data) setStatus('Data block added. Press "Build it".');
    }, 0);
  }
});
ui.answer.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) build();
});
ui.builtin.addEventListener('change', () => {
  if (ui.builtin.value) showBuiltin(ui.builtin.value);
  ui.builtin.value = '';
});
ui.base.addEventListener('change', updateSpec);
ui.name.addEventListener('change', updateSpec);
ui.save.addEventListener('click', () => {
  if (saveCurrent()) setStatus(`Saved "${currentSpec!.name}". It's in the game's plane picker now.`, 'ok');
});
ui.fly.addEventListener('click', () => {
  const p = saveCurrent();
  if (p) fly(p.id);
});
ui.download.addEventListener('click', () => {
  if (!current || !currentSpec) return;
  const text =
    `# ${currentSpec.name}: a Model Lab plane for Harry's Flight Game\n\n` +
    // Always both blocks, even when the answer was pasted without its ``` fences.
    `## Gemini's answer\n\n\`\`\`typescript\n${current.code.trim()}\n\`\`\`\n\n` +
    (current.data ? `## Gemini's data\n\n\`\`\`json\n${JSON.stringify(current.data, null, 2)}\n\`\`\`\n\n` : '') +
    `## Flight model worked out by the Model Lab\n\n\`\`\`json\n${JSON.stringify(currentSpec, null, 2)}\n\`\`\`\n`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  a.download = `${currentSpec.id}.md`;
  a.click();
  URL.revokeObjectURL(a.href);
});
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-view]')) {
  b.addEventListener('click', () => setView(b.dataset.view as 'outside' | 'cockpit'));
}
for (const [id, key] of [['t-controls', 'controls'], ['t-prop', 'prop'], ['t-hits', 'hits']] as const) {
  const b = $<HTMLButtonElement>(id);
  b.addEventListener('click', () => {
    toggles[key] = !toggles[key];
    b.classList.toggle('on', toggles[key]);
    if (key === 'hits') applyHits();
  });
}

ui.listToggle.addEventListener('click', () => showPlaneList(ui.list.hidden !== false));
ui.listClose.addEventListener('click', () => showPlaneList(false));
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-filter]')) {
  b.addEventListener('click', () => {
    listFilter = b.dataset.filter as typeof listFilter;
    for (const o of document.querySelectorAll('[data-filter]')) o.classList.toggle('on', o === b);
    renderPlaneList();
  });
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !ui.list.hidden) showPlaneList(false);
});

renderMyPlanes();
showBuiltin('sopwith-camel');
setStatus('Showing the Sopwith Camel. Paste a Gemini answer and press "Build it" (or Ctrl+Enter).');
if (new URLSearchParams(location.search).has('test')) (window as unknown as { __lab: unknown }).__lab = { build, showBuiltin };

// ---------------------------------------------------------------- Planes to build

function showPlaneList(open: boolean) {
  ui.list.hidden = !open;
  ui.listToggle.classList.toggle('on', open);
}

/** The roadmap's list of planes, each marked: in the game, made in this Lab, to build, or needs a feature. */
function renderPlaneList() {
  const rows = planeStatuses(loadCustomPlanes().map((p) => p.name));
  const count = (st: PlaneStatus) => rows.filter((r) => r.status === st).length;
  const done = count('in-game') + count('mine');
  ui.listCount.textContent = `${done}/${rows.length}`;
  ui.listSummary.textContent =
    `${count('in-game')} in the game · ${count('mine')} made in your Lab · ${count('to-build')} to build · ` +
    `${count('needs-feature')} need a new feature`;

  const shown = rows.filter((r) =>
    listFilter === 'all' ? true : listFilter === 'done' ? r.status === 'in-game' || r.status === 'mine' : r.status === 'to-build');
  const parts: HTMLElement[] = [];
  for (const g of GROUPS) {
    const inGroup = shown.filter((r) => r.plane.group === g.id);
    if (!inGroup.length) continue;
    const h = document.createElement('h3');
    h.textContent = g.title;
    if (g.feature) {
      const sub = document.createElement('span');
      sub.className = 'muted';
      sub.textContent = ` · needs ${g.feature} in the game first`;
      h.append(sub);
    }
    parts.push(h);
    for (const { plane, status, saved } of inGroup) {
      const row = document.createElement('div');
      row.className = `pl-row ${status}`;
      const cell = (cls: string, text = '') => {
        const el = document.createElement('span');
        el.className = cls;
        el.textContent = text;
        return el;
      };
      const dot = cell(`pl-dot ${status}`);
      dot.title = { 'in-game': 'In the game', mine: 'Made in your Lab', 'to-build': 'To build', 'needs-feature': 'Needs a new feature' }[status];
      const name = cell('pl-name', plane.name);
      const note = cell('pl-note', plane.note + (status === 'mine' ? ` · in your Lab as "${saved.join('", "')}"` : ''));
      let action: HTMLElement;
      if (status === 'in-game') {
        const modelId = [...AIRCRAFT, prototypeFighter].find((a) => a.id === plane.builtIn)?.modelId;
        action = modelId ? button('Look', () => { showPlaneList(false); showBuiltin(modelId); }) : cell('pl-state', 'in the game');
      } else if (status === 'mine') {
        const p = loadCustomPlanes().find((c) => c.name === saved[0]);
        action = p ? button('Open', () => { showPlaneList(false); openSaved(p); }) : cell('pl-state');
      } else if (status === 'to-build') {
        action = button('Start', () => startPlane(plane.name));
      } else {
        action = cell('pl-state', 'later');
      }
      row.append(dot, name, cell('pl-country', plane.country), cell('pl-year', String(plane.year)), note, action);
      parts.push(row);
    }
  }
  if (!parts.length) parts.push(Object.assign(document.createElement('p'), { className: 'muted', textContent: 'Nothing here yet.' }));
  ui.listBody.replaceChildren(...parts);
}

/** Start on a plane from the list: put its name in step 1, ready to copy the prompt. */
function startPlane(name: string) {
  showPlaneList(false);
  ui.planeName.value = name;
  ui.planeName.dispatchEvent(new Event('input'));
  ui.copyPrompt.focus();
  ui.copyStatus.innerHTML = `Ready for the <b></b>. Press "Copy the prompt for Gemini".`;
  ui.copyStatus.querySelector('b')!.textContent = name;
}

// ---------------------------------------------------------------- Helpers

function button(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

/** A 1.8 m standing figure for scale. */
function makePerson(): Group {
  const g = new Group();
  const m = new MeshStandardMaterial({ color: 0x35506a, flatShading: true });
  const legs = new Mesh(new BoxGeometry(0.32, 0.85, 0.2), m);
  legs.position.y = 0.425;
  const body = new Mesh(new BoxGeometry(0.42, 0.62, 0.24), m);
  body.position.y = 1.16;
  const head = new Mesh(new SphereGeometry(0.11, 10, 8), new MeshStandardMaterial({ color: 0xe0b896 }));
  head.position.y = 1.69;
  const arm = new CylinderGeometry(0.05, 0.05, 0.6, 6);
  for (const s of [-1, 1]) {
    const a = new Mesh(arm, m);
    a.position.set(s * 0.27, 1.13, 0);
    g.add(a);
  }
  g.add(legs, body, head);
  return g;
}

function dispose(root: Object3D) {
  root.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) if (mat !== hitMat) mat.dispose();
    }
  });
}
