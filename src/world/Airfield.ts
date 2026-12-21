import { BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';

export type AirfieldRole = 'fighter' | 'attack' | 'bomber';

/** A grass landing strip. Headings are radians clockwise from north (-Z). */
export interface Airfield {
  name: string;
  /** Centre of the strip. */
  x: number;
  z: number;
  /** Take-off direction. */
  heading: number;
  length: number;
  width: number;
  /** Which side owns the field (defaults to friendly/player if omitted). */
  team?: 'player' | 'enemy';
  /** Intended aircraft class for role-based runway spawning and visual scale. */
  role?: AirfieldRole;
}

/** The field you start at: a WWI-style grass strip in the open lowland near the south coast. */
export const HOME_FIELD: Airfield = {
  name: 'Home Field',
  x: -6500,
  z: 10500,
  heading: Math.PI / 2, // east
  length: 900,
  width: 120,
};

/** World position `along` metres down the strip from its centre (negative = towards the start), `across` to the right. */
export function fieldPoint(f: Airfield, along: number, across = 0): { x: number; z: number } {
  const dx = Math.sin(f.heading);
  const dz = -Math.cos(f.heading);
  return { x: f.x + dx * along - dz * across, z: f.z + dz * along + dx * across };
}

const mat = (color: number, extra: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) =>
  new MeshStandardMaterial({ color, flatShading: true, roughness: 0.95, metalness: 0, ...extra });

/**
 * Mown strip, edge markers, a landing "T", canvas hangars (scaled by role) and a windsock.
 * Built in field coordinates (strip along -Z), then rotated into place.
 */
export function createAirfield(f: Airfield, elevation: number, style: 'grass' | 'worn' = 'grass'): Group {
  const root = new Group();
  root.name = `airfield-${f.name}`;
  root.position.set(f.x, elevation, f.z);
  root.rotation.y = -f.heading;

  const role = f.role ?? 'fighter';
  const isBomber = role === 'bomber';
  const isAttack = role === 'attack';

  // Mown stripes across the strip; polygon offset keeps them from flickering against the terrain.
  const bands = isBomber ? 13 : 9;
  const bandLength = f.length / bands;
  const light = mat(style === 'worn' ? (isBomber ? 0x807f52 : 0x857f55) : 0x7aa84e, {
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
  const dark = mat(style === 'worn' ? (isBomber ? 0x6d6c45 : 0x736d47) : 0x6a9744, {
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
  for (let i = 0; i < bands; i++) {
    const band = new Mesh(new PlaneGeometry(f.width, bandLength).rotateX(-Math.PI / 2), i % 2 ? light : dark);
    band.position.set(0, 0.05, f.length / 2 - bandLength * (i + 0.5));
    band.receiveShadow = true;
    root.add(band);
  }

  // White edge markers every 100 m (150 m on long heavy bomber fields).
  const white = mat(0xf2f0e6);
  const markerStep = isBomber ? 150 : 100;
  for (let d = -f.length / 2; d <= f.length / 2 + 1; d += markerStep) {
    for (const side of [-1, 1]) {
      const m = new Mesh(new BoxGeometry(1.4, 0.45, 3.4), white);
      m.position.set((side * f.width) / 2, 0.22, -d);
      root.add(m);
    }
  }

  // Landing "T" near the start of the strip, off to the left: you land along its stem.
  const t = new Group();
  t.add(new Mesh(new BoxGeometry(14, 0.15, 3), white));
  const stem = new Mesh(new BoxGeometry(3, 0.15, 14), white);
  stem.position.z = 8.5;
  t.add(stem);
  t.position.set(-f.width / 2 + 16, 0.08, f.length / 2 - 80);
  root.add(t);

  // Canvas (Bessonneau) hangars scaled by role: 2 for fighter strips, 3 for corps/attack, 4 large for heavy bombers.
  const canvas = mat(f.team === 'enemy' ? 0xb8af96 : 0xcfc29b);
  const canvasDark = mat(f.team === 'enemy' ? 0x76705d : 0x8f8466);
  const hangarCount = isBomber ? 4 : isAttack ? 3 : 2;
  const hW = isBomber ? 28 : 20;
  const hL = isBomber ? 36 : 24;
  const hH = isBomber ? 7.2 : isAttack ? 5.4 : 4.5;
  const spacing = isBomber ? 50 : 34;

  // Hardpacked dirt apron beneath the hangar row.
  const apronLen = hangarCount * spacing + 26;
  const apron = new Mesh(
    new PlaneGeometry(hW + 34, apronLen).rotateX(-Math.PI / 2),
    mat(0x6e644f, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -5 }),
  );
  apron.position.set(-f.width / 2 - 38, 0.03, f.length / 2 - 220 - ((hangarCount - 1) * spacing) / 2);
  apron.receiveShadow = true;
  root.add(apron);

  for (let i = 0; i < hangarCount; i++) {
    const hangar = new Group();
    hangar.add(new Mesh(new BoxGeometry(hL, hH, hW), canvas).translateY(hH / 2));
    const roof = new Mesh(
      new CylinderGeometry(0.01, hW / Math.SQRT2, hL, 4, 1).rotateZ(Math.PI / 2).rotateX(Math.PI / 4),
      canvas,
    );
    roof.scale.set(1, 0.42, 1);
    roof.position.y = hH;
    hangar.add(roof);
    const door = new Mesh(new BoxGeometry(hL * 0.8, hH * 0.85, 0.2), canvasDark);
    door.position.set(0, (hH * 0.85) / 2, hW / 2 + 0.05);
    hangar.add(door);
    hangar.position.set(-f.width / 2 - (isBomber ? 52 : 45), 0, f.length / 2 - 220 - i * spacing);
    hangar.rotation.y = -Math.PI / 2; // doors face the strip (+X in field space)
    hangar.traverse((o) => {
      if (o instanceof Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    root.add(hangar);
  }

  // Windsock, pointing down the strip as if the wind blows straight along it.
  const pole = new Mesh(new CylinderGeometry(0.08, 0.1, 8, 6), mat(0xe9e6dc));
  pole.position.set(-f.width / 2 - 20, 4, f.length / 2 - 160);
  root.add(pole);
  const sock = new Mesh(
    new ConeGeometry(0.6, 3.2, 8, 1, true).rotateX(-Math.PI / 2),
    mat(0xe0662a, { side: DoubleSide }),
  );
  sock.position.set(pole.position.x, 7.5, pole.position.z + 1.6); // tail streams towards the start
  sock.rotation.x = Math.PI;
  root.add(sock);

  return root;
}
