import * as THREE from 'three';

interface TrailSample {
  base: THREE.Vector3;
  tip: THREE.Vector3;
  age: number;
}

export class WeaponTrail {
  public readonly mesh: THREE.Mesh;
  private readonly maxSamples = 16;
  private readonly maxAge = 0.2;
  private readonly samples: TrailSample[] = [];
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly geometry: THREE.BufferGeometry;
  private readonly baseColor: THREE.Color;
  public active = false;

  constructor(colorHex: number) {
    this.baseColor = new THREE.Color(colorHex);
    const maxVerts = (this.maxSamples - 1) * 6;
    this.positions = new Float32Array(maxVerts * 3);
    this.colors = new Float32Array(maxVerts * 3);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setDrawRange(0, 0);

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.mesh = new THREE.Mesh(this.geometry, mat);
    this.mesh.frustumCulled = false;
  }

  public clear(): void {
    this.samples.length = 0;
    this.geometry.setDrawRange(0, 0);
  }

  public update(dt: number, basePos: THREE.Vector3, tipPos: THREE.Vector3): void {
    for (let i = this.samples.length - 1; i >= 0; i--) {
      this.samples[i].age += dt;
      if (this.samples[i].age > this.maxAge) {
        this.samples.splice(i, 1);
      }
    }

    if (this.active) {
      this.samples.unshift({
        base: basePos.clone(),
        tip: tipPos.clone(),
        age: 0,
      });
      if (this.samples.length > this.maxSamples) {
        this.samples.pop();
      }
    }

    if (this.samples.length < 2) {
      this.geometry.setDrawRange(0, 0);
      return;
    }

    let vIdx = 0;
    for (let i = 0; i < this.samples.length - 1; i++) {
      const s0 = this.samples[i];
      const s1 = this.samples[i + 1];
      const i0 = Math.max(0, 1 - s0.age / this.maxAge);
      const i1 = Math.max(0, 1 - s1.age / this.maxAge);

      // Quad as 2 triangles: (s0.base, s0.tip, s1.tip) and (s0.base, s1.tip, s1.base)
      vIdx = this.writeVertex(vIdx, s0.base, i0 * 0.45);
      vIdx = this.writeVertex(vIdx, s0.tip, i0 * 1.35);
      vIdx = this.writeVertex(vIdx, s1.tip, i1 * 1.35);

      vIdx = this.writeVertex(vIdx, s0.base, i0 * 0.45);
      vIdx = this.writeVertex(vIdx, s1.tip, i1 * 1.35);
      vIdx = this.writeVertex(vIdx, s1.base, i1 * 0.45);
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.setDrawRange(0, vIdx);
  }

  private writeVertex(idx: number, pos: THREE.Vector3, intensity: number): number {
    const o = idx * 3;
    this.positions[o] = pos.x;
    this.positions[o + 1] = pos.y;
    this.positions[o + 2] = pos.z;

    this.colors[o] = this.baseColor.r * intensity;
    this.colors[o + 1] = this.baseColor.g * intensity;
    this.colors[o + 2] = this.baseColor.b * intensity;
    return idx + 1;
  }
}

