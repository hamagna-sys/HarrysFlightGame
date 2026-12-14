/** A pretend Gemini answer: chatter, a TypeScript model block and a JSON data block. */
export const GEMINI_ANSWER = `Here is your low-poly SE5a!

\`\`\`typescript
import * as THREE from 'three';

function box(w: number, h: number, d: number, color: number): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, flatShading: true }));
}

function pivot(name: string, x: number, y: number, z: number, mesh: THREE.Mesh): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  mesh.position.z = 0.15;
  g.add(mesh);
  return g;
}

export function createAircraftModel(): THREE.Group {
  const root = new THREE.Group();
  const exterior = new THREE.Group();
  exterior.name = 'exterior';
  root.add(exterior);
  const fuselage = box(0.8, 0.9, 6.2, 0x55603a);
  fuselage.position.z = 0.9;
  exterior.add(fuselage);
  for (const y of [-0.45, 1.05]) {
    const wing = box(8.1, 0.08, 1.5, 0x55603a);
    wing.position.set(0, y, 0);
    exterior.add(wing);
  }
  exterior.add(pivot('aileron_L', -3, 1.05, 0.75, box(2, 0.05, 0.3, 0x55603a)));
  exterior.add(pivot('aileron_R', 3, 1.05, 0.75, box(2, 0.05, 0.3, 0x55603a)));
  exterior.add(pivot('elevator', 0, 0.2, 3.7, box(2.6, 0.05, 0.3, 0x55603a)));
  const rudder = new THREE.Group();
  rudder.name = 'rudder';
  rudder.position.set(0, 0.3, 4.0);
  const r = box(0.04, 1.0, 0.5, 0xffffff);
  r.position.set(0, 0.4, 0.25);
  rudder.add(r);
  exterior.add(rudder);
  const prop = new THREE.Group();
  prop.name = 'propeller';
  prop.position.set(0, 0.05, -2.35);
  prop.userData.spin = 1;
  prop.add(box(0.15, 2.6, 0.05, 0x6b4a2a));
  exterior.add(prop);
  for (const s of [-1, 1]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.1, 12).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    wheel.position.set(s * 0.8, -1.15, -0.6);
    exterior.add(wheel);
    const muzzle = new THREE.Object3D();
    muzzle.name = 'muzzle_mg_' + (s < 0 ? 1 : 2);
    muzzle.position.set(s * 0.15, 0.5, -1.8);
    exterior.add(muzzle);
  }
  const skid = box(0.05, 0.5, 0.05, 0x333333);
  skid.position.set(0, -0.55, 3.6);
  exterior.add(skid);
  const cockpit = new THREE.Group();
  cockpit.name = 'cockpit';
  cockpit.add(box(0.6, 0.3, 0.03, 0x7b5530));
  root.add(cockpit);
  const eye = new THREE.Object3D();
  eye.name = 'eye';
  eye.position.set(0, 0.85, 0.9);
  root.add(eye);
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const zones: [string, number, number, number][] = [
    ['engine', 0, 0, -1.8], ['pilot', 0, 0.4, 0.9], ['fuel', 0, 0, -0.5], ['wing_L', -2.5, 0.3, 0],
    ['wing_R', 2.5, 0.3, 0], ['tail', 0, 0.4, 3.6], ['fuselage', 0, 0, 1.5],
  ];
  for (const [zone, x, y, z] of zones) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), hidden);
    m.name = 'hit_' + zone;
    m.position.set(x, y, z);
    root.add(m);
  }
  return root;
}
\`\`\`

And the data:

\`\`\`json
{
  "name": "Royal Aircraft Factory S.E.5a", "country": "United Kingdom", "year": 1917, "role": "fighter",
  "crew": 1, "engines": 1, "engineType": "inline V8", "gearType": "taildragger", "wings": 2,
  "length_m": 6.38, "wingspan_m": 8.11, "height_m": 2.9, "wingArea_m2": 22.8,
  "emptyMass_kg": 639, "loadedMass_kg": 880,
  "enginePowerPerEngine_kW": 150, "jetThrustPerEngine_kN": 0,
  "propRotationFromCockpit": "anticlockwise",
  "wep": { "available": false, "powerBoostPercent": 0, "maxMinutes": 0 },
  "airbrakes": { "available": false, "type": "none" },
  "topSpeed_kmh": 222, "topSpeedAltitude_m": 0, "stallSpeed_kmh": 80, "neverExceedSpeed_kmh_IAS": 320,
  "climbRate_ms": 5.5, "serviceCeiling_m": 5185, "rollRate_degs": 70,
  "armament": [{ "weapon": "Vickers", "count": 1, "calibre_mm": 7.7, "roundsPerGun": 400 },
               { "weapon": "Lewis", "count": 1, "calibre_mm": 7.7, "roundsPerGun": 388 },],
  "sources": "Wikipedia; stall speed is an estimate"
}
\`\`\`
Let me know if you want changes!`;
