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
import type { BalloonSite } from '../combat/GroundTargets';
import type { GroundProvider } from '../flight/FlightModel';
import { type Airfield, createAirfield } from './Airfield';
import { createClouds } from './Clouds';
import { Sky, SKY_COLORS } from './Sky';
import { createSommeLandmarks, SOMME_GERMAN_BALLOON_SITES } from './Somme';
import type { MapDef } from './maps';
import { Terrain } from './Terrain';

export const WATER_LEVEL = 0;

export class World implements GroundProvider {
  readonly terrain: Terrain;
  readonly sky: Sky;
  readonly sun: DirectionalLight;
  readonly sunDirection = new Vector3(-0.45, 0.75, -0.5).normalize();
  readonly airfields: readonly Airfield[];
  /** Ground height of each airfield, same order as `airfields`. */
  readonly airfieldElevations: readonly number[];

  constructor(
    scene: Scene,
    readonly map: MapDef,
    options: { includeGermanBalloons?: boolean } = {},
  ) {
    this.airfields = map.airfields;
    scene.fog = new Fog(SKY_COLORS.horizon, 3000, 26000);

    this.sky = new Sky(this.sunDirection);
    scene.add(this.sky.mesh);

    // Ground bounce: a warm, fairly bright grey-green, so aircraft undersides aren't murky.
    scene.add(new HemisphereLight(0xcfe3ff, 0x8f9474, 1.3));

    this.sun = new DirectionalLight(0xfff0d8, 2.6);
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
      this.airfields.map((f) => ({ x: f.x, z: f.z, heading: f.heading, halfLength: f.length / 2, halfWidth: f.width / 2, blend: 350 })),
      map.terrain,
    );
    scene.add(this.terrain.mesh);
    this.airfieldElevations = this.terrain.flatElevations;
    this.airfields.forEach((f, i) => scene.add(createAirfield(f, this.airfieldElevations[i])));
    if (map.terrain === 'somme') {
      scene.add(createSommeLandmarks((x, z) => this.terrain.heightAt(x, z), options.includeGermanBalloons ?? true));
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

    scene.add(createClouds());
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

  /** Three enemy observation balloon sites for Balloon Busting mode on this map. */
  balloonSites(): readonly BalloonSite[] {
    if (this.map.terrain === 'somme') return SOMME_GERMAN_BALLOON_SITES;
    if (this.map.terrain === 'flat') {
      return [
        { x: -1600, z: 400, agl: 360, name: 'West Balloon' },
        { x: 0, z: -200, agl: 400, name: 'Centre Balloon' },
        { x: 1600, z: 400, agl: 380, name: 'East Balloon' },
      ];
    }
    // Island: 3 dry sites spaced ~2.2 km apart across the central valley & ridges.
    return [
      { x: -1600, z: -900, agl: 360, name: 'West Ridge Balloon' },
      { x: 300, z: -1500, agl: 390, name: 'North Valley Balloon' },
      { x: 1800, z: -200, agl: 370, name: 'East Ridge Balloon' },
    ];
  }

  /** Opposing friendly & enemy base sites for Base Assault mode on this map. */
  baseSites(): { friendly: { x: number; z: number; name: string }; enemy: { x: number; z: number; name: string } } {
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

  /** Keep the sky centred on the camera and the shadow box on the player. */
  update(cameraPosition: Vector3, focus: Vector3): void {
    this.sky.mesh.position.copy(cameraPosition);
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.sunDirection, 1500);
  }
}
