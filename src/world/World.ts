import {
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  Vector3,
} from 'three';
import type { BalloonSite, BaseSite, FrontlineLayout } from '../combat/GroundTargets';
import type { GroundProvider } from '../flight/FlightModel';
import { type Airfield, createAirfield } from './Airfield';
import { createClouds } from './Clouds';
import { Sky, SKY_COLORS } from './Sky';
import { createSommeLandmarks, SOMME_GERMAN_BALLOON_SITES } from './Somme';
import {
  createWesternFrontLandmarks,
  WF_ALLIED_BASE,
  WF_FRONTLINE_LAYOUT,
  WF_GERMAN_BALLOON_SITES,
  WF_GERMAN_BASE,
  type WesternFrontLandmarks,
} from './WesternFront';
import type { MapDef } from './maps';
import type { FrontlineSide } from './modes';
import { Terrain } from './Terrain';

export const WATER_LEVEL = 0;

function flipTeam(team: 'player' | 'enemy'): 'player' | 'enemy' {
  return team === 'player' ? 'enemy' : 'player';
}

function swapFrontlineSides(layout: FrontlineLayout): FrontlineLayout {
  return {
    friendlyBase: layout.enemyBase,
    enemyBase: layout.friendlyBase,
    friendlyBases: layout.enemyBases,
    enemyBases: layout.friendlyBases,
    balloons: layout.balloons.map((b) => ({ ...b, team: flipTeam(b.team ?? 'enemy') })),
    artillery: layout.artillery.map((a) => ({ ...a, team: flipTeam(a.team) })),
    depots: layout.depots.map((d) => ({ ...d, team: flipTeam(d.team) })),
    aaPits: layout.aaPits.map((p) => ({ ...p, team: flipTeam(p.team) })),
    lanes: layout.lanes.map((lane) => ({
      ...lane,
      waypoints: [...lane.waypoints].reverse(),
    })),
  };
}

export interface WorldOptions {
  includeGermanBalloons?: boolean;
  playerSide?: FrontlineSide;
}

export class World implements GroundProvider {
  readonly terrain: Terrain;
  readonly sky: Sky;
  readonly sun: DirectionalLight;
  readonly sunDirection: Vector3;
  readonly airfields: readonly Airfield[];
  /** Ground height of each airfield, same order as `airfields`. */
  readonly airfieldElevations: readonly number[];
  readonly playerSide: FrontlineSide;
  private readonly westernFrontLandmarks: WesternFrontLandmarks | null = null;

  constructor(
    scene: Scene,
    readonly map: MapDef,
    options: WorldOptions = {},
  ) {
    this.playerSide = options.playerSide ?? 'allies';
    this.airfields =
      this.playerSide === 'central'
        ? map.airfields.map((f) => ({ ...f, team: f.team ? flipTeam(f.team) : f.team }))
        : map.airfields;
    const atmo = map.atmosphere;
    this.sunDirection = atmo
      ? new Vector3(...atmo.sun.direction).normalize()
      : new Vector3(-0.45, 0.75, -0.5).normalize();

    scene.fog = atmo
      ? new Fog(atmo.fog.color, atmo.fog.near, atmo.fog.far)
      : new Fog(SKY_COLORS.horizon, 3000, 26000);

    this.sky = new Sky(this.sunDirection, atmo?.sky);
    scene.add(this.sky.mesh);

    // Ground bounce: a warm, fairly bright grey-green (or muted ochre on autumn maps), so aircraft undersides aren't murky.
    scene.add(
      new HemisphereLight(
        atmo?.hemisphere.sky ?? 0xcfe3ff,
        atmo?.hemisphere.ground ?? 0x8f9474,
        atmo?.hemisphere.intensity ?? 1.3,
      ),
    );

    this.sun = new DirectionalLight(atmo?.sun.color ?? 0xfff0d8, atmo?.sun.intensity ?? 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -30;
    cam.right = cam.top = 30;
    cam.near = 1;
    cam.far = 3000;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.05;
    scene.add(this.sun, this.sun.target);

    this.terrain = new Terrain(
      7,
      32000,
      220,
      this.airfields.map((f) => ({
        x: f.x,
        z: f.z,
        heading: f.heading,
        halfLength: f.length / 2,
        halfWidth: f.width / 2,
        blend: map.terrain === 'western-front' ? 420 : 350,
      })),
      map.terrain,
    );
    scene.add(this.terrain.mesh);
    this.airfieldElevations = this.terrain.flatElevations;
    this.airfields.forEach((f, i) => scene.add(createAirfield(f, this.airfieldElevations[i], atmo?.airfieldStyle ?? 'grass')));
    if (map.terrain === 'somme') {
      scene.add(createSommeLandmarks((x, z) => this.terrain.heightAt(x, z), options.includeGermanBalloons ?? true));
    } else if (map.terrain === 'western-front') {
      this.westernFrontLandmarks = createWesternFrontLandmarks(
        (x, z) => this.terrain.heightAt(x, z),
        options.includeGermanBalloons ?? true,
      );
      scene.add(this.westernFrontLandmarks.group);
    }

    const water = new Mesh(
      new PlaneGeometry(400000, 400000).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({
        color: 0x2b6c8f,
        roughness: 0.35,
        metalness: 0.1,
        transparent: true,
        opacity: 0.9,
      }),
    );
    water.position.y = WATER_LEVEL;
    water.receiveShadow = true;
    scene.add(water);

    scene.add(createClouds(42, 90, 15000, atmo?.clouds));
  }

  /** Friendly airfield matching an aircraft type (Bomber -> heavy field, Fighter-Recon/Army Coop/Ground Attack/Recon -> corps field, Scout/Fighter -> forward strip). */
  friendlyAirfieldFor(planeType?: string, ww1Role?: string): Airfield | undefined {
    const friendly = this.airfields.filter((f) => f.team !== 'enemy');
    if (friendly.length === 0) return this.airfields[0];
    const desired =
      ww1Role === 'Bomber' || planeType === 'Bomber'
        ? 'bomber'
        : ww1Role === 'Fighter-Recon' ||
            ww1Role === 'Army Cooperation' ||
            ww1Role === 'Ground Attack' ||
            planeType === 'Attack' ||
            planeType === 'Recon'
          ? 'attack'
          : 'fighter';
    return friendly.find((f) => f.role === desired) ?? friendly[0];
  }

  /** Nearest friendly airfield for rearm/repair service after landing. */
  nearestFriendlyAirfield(x: number, z: number): Airfield | undefined {
    const friendly = this.airfields.filter((f) => f.team !== 'enemy');
    if (friendly.length === 0) return undefined;
    let best = friendly[0];
    let bestD = Math.hypot(x - best.x, z - best.z);
    for (let i = 1; i < friendly.length; i++) {
      const f = friendly[i];
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < bestD) {
        best = f;
        bestD = d;
      }
    }
    return best;
  }

  /** Height of whatever is underneath (terrain or the sea surface). */
  groundHeight(x: number, z: number): number {
    return Math.max(this.terrain.heightAt(x, z), WATER_LEVEL);
  }

  heightAt(x: number, z: number): number {
    return this.groundHeight(x, z);
  }

  isWater(x: number, z: number): boolean {
    return this.terrain.heightAt(x, z) < WATER_LEVEL;
  }

  private ensureDrySite(x: number, z: number, fallbackX: number, fallbackZ: number): [number, number] {
    if (this.terrain.heightAt(x, z) > 2) return [x, z];
    for (let step = 1; step <= 8; step++) {
      const t = step / 8;
      const nx = x + (fallbackX - x) * t;
      const nz = z + (fallbackZ - z) * t;
      if (this.terrain.heightAt(nx, nz) > 2) return [Math.round(nx), Math.round(nz)];
    }
    return [fallbackX, fallbackZ];
  }

  /** Enemy observation balloon sites for Balloon Busting mode on this map (supports 2..5 sites). */
  balloonSites(count?: number): readonly BalloonSite[] {
    let base: readonly BalloonSite[];
    let extras: readonly BalloonSite[];
    if (this.map.terrain === 'western-front') {
      base = WF_GERMAN_BALLOON_SITES;
      extras = [
        { x: 2450, z: -2950, agl: 405, name: 'Lys East Balloon', team: 'enemy' },
        { x: 2350, z: 2620, agl: 395, name: 'South Sector East Balloon', team: 'enemy' },
      ];
    } else if (this.map.terrain === 'somme') {
      base = SOMME_GERMAN_BALLOON_SITES;
      const p0 = base[0];
      const p1 = base[1];
      const p2 = base[2];
      const [nX, nZ] = this.ensureDrySite(p0.x - (p1.x - p0.x), p0.z - (p1.z - p0.z), p0.x, p0.z - 1200);
      const [sX, sZ] = this.ensureDrySite(p2.x + (p2.x - p1.x), p2.z + (p2.z - p1.z), p2.x, p2.z + 1200);
      extras = [
        { x: nX, z: nZ, agl: 400, name: 'Ancre North Balloon', team: 'enemy' },
        { x: sX, z: sZ, agl: 390, name: 'Fricourt East Balloon', team: 'enemy' },
      ];
    } else if (this.map.terrain === 'flat') {
      base = [
        { x: -1600, z: 400, agl: 360, name: 'West Balloon' },
        { x: 0, z: -200, agl: 400, name: 'Centre Balloon' },
        { x: 1600, z: 400, agl: 380, name: 'East Balloon' },
      ];
      extras = [
        { x: -2900, z: 950, agl: 375, name: 'Far West Balloon' },
        { x: 2900, z: 950, agl: 385, name: 'Far East Balloon' },
      ];
    } else {
      // Island: dry sites spaced across the central valley & ridges.
      base = [
        { x: -1600, z: -900, agl: 360, name: 'West Ridge Balloon' },
        { x: 300, z: -1500, agl: 390, name: 'North Valley Balloon' },
        { x: 1800, z: -200, agl: 370, name: 'East Ridge Balloon' },
      ];
      const [wX, wZ] = this.ensureDrySite(-950, -1750, -1200, -1000);
      const [eX, eZ] = this.ensureDrySite(1250, -1250, 950, -900);
      extras = [
        { x: wX, z: wZ, agl: 375, name: 'NW Bluff Balloon' },
        { x: eX, z: eZ, agl: 380, name: 'NE Ridge Balloon' },
      ];
    }

    if (count === undefined || count === base.length) return base;
    if (count <= 1) return [base[1] ?? base[0]];
    if (count === 2) return [base[0], base[2]];
    return [...base, ...extras.slice(0, count - base.length)];
  }

  private baseSitesAllied(): { friendly: BaseSite; enemy: BaseSite } {
    if (this.map.terrain === 'western-front') {
      return { friendly: WF_ALLIED_BASE, enemy: WF_GERMAN_BASE };
    }
    if (this.map.terrain === 'somme') {
      return {
        friendly: { x: -3200, z: 1100, name: 'Allied Base' },
        enemy: { x: 3000, z: -600, name: 'German Base' },
      };
    }
    if (this.map.terrain === 'flat') {
      return {
        friendly: { x: 0, z: 3000, name: 'Allied Base' },
        enemy: { x: 0, z: -3000, name: 'Enemy Base' },
      };
    }
    // Island: dry opposing sectors across the island (~4.6 km apart).
    return {
      friendly: { x: -1900, z: 1800, name: 'Allied Base' },
      enemy: { x: 1800, z: -1500, name: 'Enemy Base' },
    };
  }

  /** Opposing friendly & enemy base sites for Base Assault / Raid / Intercept / Frontline modes on this map. */
  baseSites(): { friendly: BaseSite; enemy: BaseSite } {
    const sites = this.baseSitesAllied();
    return this.playerSide === 'central'
      ? { friendly: sites.enemy, enemy: sites.friendly }
      : sites;
  }

  /** Full two-sided WW1 Frontline battlefield layout (bases, balloons, artillery, depots, AA pits, lanes). */
  frontlineLayout(): FrontlineLayout {
    const raw = this.frontlineLayoutAllied();
    return this.playerSide === 'central' ? swapFrontlineSides(raw) : raw;
  }

  private frontlineLayoutAllied(): FrontlineLayout {
    if (this.map.terrain === 'western-front') return WF_FRONTLINE_LAYOUT;
    const bases = this.baseSitesAllied();

    if (this.map.terrain === 'somme') {
      // Anchored near the Spring 1916 Somme front line (Ovillers / La Boisselle / Fricourt) and D929 road on dry Picardy ground.
      return {
        friendlyBase: bases.friendly,
        enemyBase: bases.enemy,
        friendlyBases: [
          bases.friendly,
          { x: bases.friendly.x - 250, z: -1200, name: 'Allied North Ammo Dump' },
          { x: bases.friendly.x - 200, z: 2250, name: 'Allied South Fuel Depot' },
        ],
        enemyBases: [
          bases.enemy,
          { x: bases.enemy.x + 250, z: -2150, name: 'German North Ammo Dump' },
          { x: bases.enemy.x + 250, z: 1250, name: 'German South Fuel Depot' },
        ],
        balloons: [
          { x: -2300, z: -1600, agl: 390, name: 'Allied North Balloon', team: 'player' },
          { x: -1900, z: 1600, agl: 380, name: 'Allied South Balloon', team: 'player' },
          { x: 2400, z: -2400, agl: 410, name: 'Thiepval Balloon', team: 'enemy' },
          { x: 3100, z: 350, agl: 400, name: 'Pozières Balloon', team: 'enemy' },
        ],
        artillery: [
          { x: -1850, z: -1850, team: 'player', name: 'Allied Battery Alpha', targetX: 800, targetZ: -1550 },
          { x: -1750, z: -150, team: 'player', name: 'Allied Battery Bravo', targetX: 1050, targetZ: -100 },
          { x: -1450, z: 1450, team: 'player', name: 'Allied Battery Charlie', targetX: 1250, targetZ: 1250 },
          { x: 1450, z: -1950, team: 'enemy', name: 'German Battery 1', targetX: -1050, targetZ: -1600 },
          { x: 1650, z: -350, team: 'enemy', name: 'German Battery 2', targetX: -1000, targetZ: -150 },
          { x: 1850, z: 1150, team: 'enemy', name: 'German Battery 3', targetX: -900, targetZ: 1200 },
        ],
        depots: [
          { x: -2600, z: -300, team: 'player', name: 'Allied North Depot' },
          { x: -2300, z: 1950, team: 'player', name: 'Allied South Depot' },
          { x: 2250, z: -1550, team: 'enemy', name: 'German North Depot' },
          { x: 2550, z: 750, team: 'enemy', name: 'German South Depot' },
        ],
        aaPits: [
          { x: -1100, z: -1050, team: 'player' },
          { x: -950, z: 1050, team: 'player' },
          { x: 1000, z: -1000, team: 'enemy' },
          { x: 1150, z: 1050, team: 'enemy' },
        ],
        lanes: [
          {
            id: 'somme-assault-north',
            name: 'Ovillers Sector',
            kind: 'assault',
            frontCenter: [-316, -903],
            waypoints: [
              [-2500, -1100],
              [-1400, -1100],
              [-300, -900],
              [900, -850],
              [2100, -750],
            ],
          },
          {
            id: 'somme-assault-south',
            name: 'Fricourt Sector',
            kind: 'assault',
            frontCenter: [370, 779],
            waypoints: [
              [-2400, 1100],
              [-1100, 950],
              [200, 800],
              [1400, 650],
              [2400, 450],
            ],
          },
          {
            id: 'somme-convoy-north',
            name: 'Albert–Pozières Road',
            kind: 'convoy',
            waypoints: [
              [-3050, 850],
              [-2600, -300],
              [-1200, -300],
              [43, -623],
              [1400, -1200],
              [2250, -1550],
              [2900, -650],
            ],
          },
          {
            id: 'somme-convoy-south',
            name: 'South Supply Road',
            kind: 'convoy',
            waypoints: [
              [-3050, 1180],
              [-2300, 1950],
              [-900, 1750],
              [600, 1500],
              [1800, 1100],
              [2550, 750],
              [2900, -450],
            ],
          },
        ],
      };
    }

    if (this.map.terrain === 'flat') {
      return {
        friendlyBase: bases.friendly,
        enemyBase: bases.enemy,
        friendlyBases: [
          bases.friendly,
          { x: -1650, z: bases.friendly.z + 200, name: 'Allied West Ammo Dump' },
          { x: 1650, z: bases.friendly.z + 200, name: 'Allied East Fuel Depot' },
        ],
        enemyBases: [
          bases.enemy,
          { x: -1650, z: bases.enemy.z - 200, name: 'Enemy West Ammo Dump' },
          { x: 1650, z: bases.enemy.z - 200, name: 'Enemy East Fuel Depot' },
        ],
        balloons: [
          { x: -1500, z: 1750, agl: 380, name: 'Allied West Balloon', team: 'player' },
          { x: 1500, z: 1750, agl: 380, name: 'Allied East Balloon', team: 'player' },
          { x: -1500, z: -1750, agl: 380, name: 'Enemy West Balloon', team: 'enemy' },
          { x: 1500, z: -1750, agl: 380, name: 'Enemy East Balloon', team: 'enemy' },
        ],
        artillery: [
          { x: -1200, z: 1400, team: 'player', name: 'Allied Battery West', targetX: -1050, targetZ: -900 },
          { x: 0, z: 1400, team: 'player', name: 'Allied Battery Centre', targetX: 0, targetZ: -900 },
          { x: 1200, z: 1400, team: 'player', name: 'Allied Battery East', targetX: 1050, targetZ: -900 },
          { x: -1200, z: -1400, team: 'enemy', name: 'Enemy Battery West', targetX: -1050, targetZ: 900 },
          { x: 0, z: -1400, team: 'enemy', name: 'Enemy Battery Centre', targetX: 0, targetZ: 900 },
          { x: 1200, z: -1400, team: 'enemy', name: 'Enemy Battery East', targetX: 1050, targetZ: 900 },
        ],
        depots: [
          { x: -950, z: 2150, team: 'player', name: 'Allied West Depot' },
          { x: 950, z: 2150, team: 'player', name: 'Allied East Depot' },
          { x: -950, z: -2150, team: 'enemy', name: 'Enemy West Depot' },
          { x: 950, z: -2150, team: 'enemy', name: 'Enemy East Depot' },
        ],
        aaPits: [
          { x: -750, z: 900, team: 'player' },
          { x: 750, z: 900, team: 'player' },
          { x: -750, z: -900, team: 'enemy' },
          { x: 750, z: -900, team: 'enemy' },
        ],
        lanes: [
          {
            id: 'flat-assault-west',
            name: 'West Salient',
            kind: 'assault',
            waypoints: [
              [-900, 2600],
              [-750, 1200],
              [-650, 0],
              [-750, -1200],
              [-900, -2600],
            ],
          },
          {
            id: 'flat-assault-east',
            name: 'East Salient',
            kind: 'assault',
            waypoints: [
              [900, 2600],
              [750, 1200],
              [650, 0],
              [750, -1200],
              [900, -2600],
            ],
          },
          {
            id: 'flat-convoy-west',
            name: 'West Supply Road',
            kind: 'convoy',
            waypoints: [
              [-250, 2900],
              [-950, 2150],
              [-1450, 1000],
              [-1450, -1000],
              [-950, -2150],
              [-250, -2900],
            ],
          },
          {
            id: 'flat-convoy-east',
            name: 'East Supply Road',
            kind: 'convoy',
            waypoints: [
              [250, 2900],
              [950, 2150],
              [1450, 1000],
              [1450, -1000],
              [950, -2150],
              [250, -2900],
            ],
          },
        ],
      };
    }

    // Island: dry corridor between Allied (-1900, 1800) and Enemy (1800, -1500), avoiding eastern bay.
    return {
      friendlyBase: bases.friendly,
      enemyBase: bases.enemy,
      balloons: [
        { x: -1850, z: 700, agl: 380, name: 'Allied West Balloon', team: 'player' },
        { x: -500, z: 1550, agl: 370, name: 'Allied South Balloon', team: 'player' },
        { x: 350, z: -1450, agl: 390, name: 'Enemy North Balloon', team: 'enemy' },
        { x: 1450, z: -450, agl: 375, name: 'Enemy East Balloon', team: 'enemy' },
      ],
      artillery: [
        { x: -1500, z: 950, team: 'player', name: 'Allied Battery Alpha', targetX: 150, targetZ: -650 },
        { x: -950, z: 1100, team: 'player', name: 'Allied Battery Bravo', targetX: 550, targetZ: -350 },
        { x: -450, z: 1350, team: 'player', name: 'Allied Battery Charlie', targetX: 900, targetZ: -100 },
        { x: 350, z: -1050, team: 'enemy', name: 'Enemy Battery 1', targetX: -1150, targetZ: 600 },
        { x: 850, z: -850, team: 'enemy', name: 'Enemy Battery 2', targetX: -750, targetZ: 850 },
        { x: 1200, z: -550, team: 'enemy', name: 'Enemy Battery 3', targetX: -400, targetZ: 1050 },
      ],
      depots: [
        { x: -1450, z: 1450, team: 'player', name: 'Allied West Depot' },
        { x: -950, z: 1650, team: 'player', name: 'Allied South Depot' },
        { x: 950, z: -1350, team: 'enemy', name: 'Enemy North Depot' },
        { x: 1400, z: -950, team: 'enemy', name: 'Enemy East Depot' },
      ],
      aaPits: [
        { x: -850, z: 500, team: 'player' },
        { x: -300, z: 850, team: 'player' },
        { x: 300, z: -550, team: 'enemy' },
        { x: 850, z: -250, team: 'enemy' },
      ],
      lanes: [
        {
          id: 'island-assault-west',
          name: 'West Ridge Road',
          kind: 'assault',
          waypoints: [
            [-1600, 1450],
            [-1150, 550],
            [-450, -150],
            [350, -850],
            [1300, -1350],
          ],
        },
        {
          id: 'island-assault-east',
          name: 'Central Valley Road',
          kind: 'assault',
          waypoints: [
            [-1300, 1650],
            [-450, 950],
            [200, 350],
            [850, -400],
            [1500, -1200],
          ],
        },
        {
          id: 'island-convoy',
          name: 'Supply Track',
          kind: 'convoy',
          waypoints: [
            [-1700, 1600],
            [-1450, 1450],
            [-950, 1650],
            [-100, 750],
            [500, -100],
            [950, -1350],
            [1600, -1450],
          ],
        },
      ],
    };
  }

  /** Keep the sky centred on the camera, the shadow box on the player, and animate ambient landmarks. */
  update(cameraPosition: Vector3, focus: Vector3, dt = 0): void {
    this.sky.mesh.position.copy(cameraPosition);
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.sunDirection, 1500);
    this.westernFrontLandmarks?.update(dt);
  }
}
