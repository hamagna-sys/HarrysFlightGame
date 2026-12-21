import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

export const SKY_COLORS = {
  zenith: new Color(0x3d7cc9),
  horizon: new Color(0xbcd6ea),
  ground: new Color(0x6f8796),
};

export interface SkyPalette {
  zenith: Color | number;
  horizon: Color | number;
  ground: Color | number;
  sunGlow?: Color | number;
}

/** Gradient sky dome with a sun glow. Follows the camera. */
export class Sky {
  readonly mesh: Mesh;

  constructor(sunDirection: Vector3, palette: SkyPalette = SKY_COLORS) {
    const material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        zenith: { value: new Color(palette.zenith) },
        horizon: { value: new Color(palette.horizon) },
        ground: { value: new Color(palette.ground) },
        sunGlow: { value: new Color(palette.sunGlow ?? 0xffebb8) },
        sunDir: { value: sunDirection.clone().normalize() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 zenith;
        uniform vec3 horizon;
        uniform vec3 ground;
        uniform vec3 sunGlow;
        uniform vec3 sunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = h > 0.0
            ? mix(horizon, zenith, pow(h, 0.55))
            : mix(horizon, ground, pow(min(-h * 4.0, 1.0), 0.6));
          float s = max(dot(d, sunDir), 0.0);
          col += sunGlow * (pow(s, 900.0) * 2.0 + pow(s, 12.0) * 0.18);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.mesh = new Mesh(new SphereGeometry(1000, 32, 16), material);
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
  }
}
