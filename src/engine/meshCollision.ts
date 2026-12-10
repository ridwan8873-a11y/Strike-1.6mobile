import * as THREE from 'three';

export interface SpatialTri {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  cx: number;
  cy: number;
  cz: number;
  nx: number;
  ny: number;
  nz: number;
  absNy: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

const CELL_SIZE = 3.0;
const CELL_STRIDE = 4096;
const CELL_OFFSET = 2048;

function cellKey(ix: number, iz: number): number {
  return (ix + CELL_OFFSET) * CELL_STRIDE + (iz + CELL_OFFSET);
}

/**
 * Clips a 3D triangle against the horizontal slab [yMin, yMax] and returns
 * the 2D XZ polygon vertices (up to 7 vertices) via flat pre-allocated buffers.
 */
const _polyA_x = new Float64Array(8);
const _polyA_y = new Float64Array(8);
const _polyA_z = new Float64Array(8);
const _polyB_x = new Float64Array(8);
const _polyB_y = new Float64Array(8);
const _polyB_z = new Float64Array(8);

function clipTriToYSlab(
  t: SpatialTri,
  yMin: number,
  yMax: number,
  outX: Float64Array,
  outZ: Float64Array
): number {
  _polyA_x[0] = t.ax;
  _polyA_y[0] = t.ay;
  _polyA_z[0] = t.az;
  _polyA_x[1] = t.bx;
  _polyA_y[1] = t.by;
  _polyA_z[1] = t.bz;
  _polyA_x[2] = t.cx;
  _polyA_y[2] = t.cy;
  _polyA_z[2] = t.cz;

  // Clip against Y >= yMin
  let nB = 0;
  let px = _polyA_x[2];
  let py = _polyA_y[2];
  let pz = _polyA_z[2];
  let pIn = py >= yMin;
  for (let i = 0; i < 3; i++) {
    const cx = _polyA_x[i];
    const cy = _polyA_y[i];
    const cz = _polyA_z[i];
    const cIn = cy >= yMin;
    if (cIn !== pIn) {
      const denom = cy - py;
      const u = Math.abs(denom) > 1e-8 ? (yMin - py) / denom : 0;
      _polyB_x[nB] = px + (cx - px) * u;
      _polyB_y[nB] = yMin;
      _polyB_z[nB] = pz + (cz - pz) * u;
      nB++;
    }
    if (cIn) {
      _polyB_x[nB] = cx;
      _polyB_y[nB] = cy;
      _polyB_z[nB] = cz;
      nB++;
    }
    px = cx;
    py = cy;
    pz = cz;
    pIn = cIn;
  }
  if (nB < 3) return 0;

  // Clip against Y <= yMax
  let nOut = 0;
  px = _polyB_x[nB - 1];
  py = _polyB_y[nB - 1];
  pz = _polyB_z[nB - 1];
  pIn = py <= yMax;
  for (let i = 0; i < nB; i++) {
    const cx = _polyB_x[i];
    const cy = _polyB_y[i];
    const cz = _polyB_z[i];
    const cIn = cy <= yMax;
    if (cIn !== pIn) {
      const denom = cy - py;
      const u = Math.abs(denom) > 1e-8 ? (yMax - py) / denom : 0;
      outX[nOut] = px + (cx - px) * u;
      outZ[nOut] = pz + (cz - pz) * u;
      nOut++;
    }
    if (cIn) {
      outX[nOut] = cx;
      outZ[nOut] = cz;
      nOut++;
    }
    px = cx;
    py = cy;
    pz = cz;
    pIn = cIn;
  }
  return nOut >= 3 ? nOut : 0;
}

const _slabX = new Float64Array(8);
const _slabZ = new Float64Array(8);

function pointInConvexPoly2D(
  px: number,
  pz: number,
  polyX: Float64Array,
  polyZ: Float64Array,
  count: number
): boolean {
  let pos = false;
  let neg = false;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const cross =
      (polyX[j] - polyX[i]) * (pz - polyZ[i]) - (polyZ[j] - polyZ[i]) * (px - polyX[i]);
    if (cross > 1e-7) pos = true;
    else if (cross < -1e-7) neg = true;
    if (pos && neg) return false;
  }
  return pos || neg;
}

function closestPointOnPoly2D(
  px: number,
  pz: number,
  polyX: Float64Array,
  polyZ: Float64Array,
  count: number
): { cx: number; cz: number; distSq: number; inside: boolean } {
  const inside = pointInConvexPoly2D(px, pz, polyX, polyZ, count);
  let bestDistSq = Infinity;
  let bestX = px;
  let bestZ = pz;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const ax = polyX[i];
    const az = polyZ[i];
    const bx = polyX[j];
    const bz = polyZ[j];
    const abx = bx - ax;
    const abz = bz - az;
    const abLenSq = abx * abx + abz * abz;
    let t = 0;
    if (abLenSq > 1e-10) {
      t = ((px - ax) * abx + (pz - az) * abz) / abLenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }
    const qx = ax + abx * t;
    const qz = az + abz * t;
    const dx = px - qx;
    const dz = pz - qz;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = qx;
      bestZ = qz;
    }
  }
  return { cx: bestX, cz: bestZ, distSq: bestDistSq, inside };
}

function intersectRayTriTwoSided(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  t: SpatialTri,
  maxDist: number
): number {
  const e1x = t.bx - t.ax;
  const e1y = t.by - t.ay;
  const e1z = t.bz - t.az;
  const e2x = t.cx - t.ax;
  const e2y = t.cy - t.ay;
  const e2z = t.cz - t.az;

  const px = dy * e2z - dz * e2y;
  const py = dz * e2x - dx * e2z;
  const pz = dx * e2y - dy * e2x;

  const det = e1x * px + e1y * py + e1z * pz;
  if (det > -1e-7 && det < 1e-7) return -1;
  const invDet = 1 / det;

  const tx = ox - t.ax;
  const ty = oy - t.ay;
  const tz = oz - t.az;

  const u = (tx * px + ty * py + tz * pz) * invDet;
  if (u < -1e-4 || u > 1 + 1e-4) return -1;

  const qx = ty * e1z - tz * e1y;
  const qy = tz * e1x - tx * e1z;
  const qz = tx * e1y - ty * e1x;

  const v = (dx * qx + dy * qy + dz * qz) * invDet;
  if (v < -1e-4 || u + v > 1 + 1e-4) return -1;

  const dist = (e2x * qx + e2y * qy + e2z * qz) * invDet;
  if (dist > 1e-4 && dist <= maxDist) return dist;
  return -1;
}

export class MeshCollisionIndex {
  readonly floorTris: SpatialTri[] = [];
  readonly wallTris: SpatialTri[] = [];
  readonly allTris: SpatialTri[] = [];
  private readonly floorGrid = new Map<number, number[]>();
  private readonly wallGrid = new Map<number, number[]>();
  private readonly allGrid = new Map<number, number[]>();
  private readonly visitedStamp: Int32Array;
  private stampCounter = 1;
  private readonly fallbackFloorY: number;

  constructor(root: THREE.Object3D, fallbackFloorY = 0) {
    this.fallbackFloorY = fallbackFloorY;
    root.updateMatrixWorld(true);

    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vC = new THREE.Vector3();
    const uVec = new THREE.Vector3();
    const vVec = new THREE.Vector3();
    const nVec = new THREE.Vector3();

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const geo = mesh.geometry;
      const posAttr = geo.attributes.position;
      if (!posAttr) return;
      const idxAttr = geo.index;
      const mat = mesh.matrixWorld;
      const vertCount = idxAttr ? idxAttr.count : posAttr.count;

      for (let i = 0; i + 2 < vertCount; i += 3) {
        const i0 = idxAttr ? idxAttr.getX(i) : i;
        const i1 = idxAttr ? idxAttr.getX(i + 1) : i + 1;
        const i2 = idxAttr ? idxAttr.getX(i + 2) : i + 2;

        vA.fromBufferAttribute(posAttr, i0).applyMatrix4(mat);
        vB.fromBufferAttribute(posAttr, i1).applyMatrix4(mat);
        vC.fromBufferAttribute(posAttr, i2).applyMatrix4(mat);

        uVec.subVectors(vB, vA);
        vVec.subVectors(vC, vA);
        nVec.crossVectors(uVec, vVec);
        const len = nVec.length();
        if (len < 1e-7) continue;
        nVec.divideScalar(len);

        const tri: SpatialTri = {
          ax: vA.x,
          ay: vA.y,
          az: vA.z,
          bx: vB.x,
          by: vB.y,
          bz: vB.z,
          cx: vC.x,
          cy: vC.y,
          cz: vC.z,
          nx: nVec.x,
          ny: nVec.y,
          nz: nVec.z,
          absNy: Math.abs(nVec.y),
          minX: Math.min(vA.x, vB.x, vC.x),
          maxX: Math.max(vA.x, vB.x, vC.x),
          minY: Math.min(vA.y, vB.y, vC.y),
          maxY: Math.max(vA.y, vB.y, vC.y),
          minZ: Math.min(vA.z, vB.z, vC.z),
          maxZ: Math.max(vA.z, vB.z, vC.z),
        };

        const allIdx = this.allTris.length;
        this.allTris.push(tri);
        this.insertIntoGrid(this.allGrid, tri, allIdx);

        if (tri.absNy >= 0.52) {
          const fIdx = this.floorTris.length;
          this.floorTris.push(tri);
          this.insertIntoGrid(this.floorGrid, tri, fIdx);
        } else {
          const wIdx = this.wallTris.length;
          this.wallTris.push(tri);
          this.insertIntoGrid(this.wallGrid, tri, wIdx);
        }
      }
    });

    this.visitedStamp = new Int32Array(Math.max(1, this.allTris.length));
  }

  private insertIntoGrid(grid: Map<number, number[]>, tri: SpatialTri, idx: number): void {
    const ix0 = Math.floor(tri.minX / CELL_SIZE);
    const ix1 = Math.floor(tri.maxX / CELL_SIZE);
    const iz0 = Math.floor(tri.minZ / CELL_SIZE);
    const iz1 = Math.floor(tri.maxZ / CELL_SIZE);
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const key = cellKey(ix, iz);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(idx);
      }
    }
  }

  private nextStamp(): number {
    this.stampCounter++;
    if (this.stampCounter > 2_000_000_000) {
      this.visitedStamp.fill(0);
      this.stampCounter = 1;
    }
    return this.stampCounter;
  }

  getFloorHeightAt(x: number, z: number, currentY?: number, maxStepUp = 0.68): number {
    const ix = Math.floor(x / CELL_SIZE);
    const iz = Math.floor(z / CELL_SIZE);
    const bucket = this.floorGrid.get(cellKey(ix, iz));
    if (!bucket || bucket.length === 0) return this.fallbackFloorY;

    let bestH = currentY === undefined ? Infinity : -Infinity;
    let found = false;

    for (let i = 0; i < bucket.length; i++) {
      const t = this.floorTris[bucket[i]];
      if (x < t.minX - 1e-3 || x > t.maxX + 1e-3 || z < t.minZ - 1e-3 || z > t.maxZ + 1e-3) {
        continue;
      }
      const det = (t.bz - t.cz) * (t.ax - t.cx) + (t.cx - t.bx) * (t.az - t.cz);
      if (Math.abs(det) < 1e-9) continue;
      const l1 = ((t.bz - t.cz) * (x - t.cx) + (t.cx - t.bx) * (z - t.cz)) / det;
      const l2 = ((t.cz - t.az) * (x - t.cx) + (t.ax - t.cx) * (z - t.cz)) / det;
      const l3 = 1 - l1 - l2;
      if (l1 >= -1e-3 && l2 >= -1e-3 && l3 >= -1e-3) {
        const h = l1 * t.ay + l2 * t.by + l3 * t.cy;
        if (currentY === undefined) {
          // Lowest walkable floor prevents enclosed tunnels (Upper B, Long Doors) from spawning on roof
          if (h < bestH) {
            bestH = h;
            found = true;
          }
        } else if (h <= currentY + maxStepUp && h > bestH) {
          bestH = h;
          found = true;
        }
      }
    }

    if (found) return bestH;

    // Fallback when standing slightly off floor edge or above a high roof drop
    if (currentY !== undefined) {
      let lowest = Infinity;
      for (let i = 0; i < bucket.length; i++) {
        const t = this.floorTris[bucket[i]];
        if (x < t.minX - 1e-3 || x > t.maxX + 1e-3 || z < t.minZ - 1e-3 || z > t.maxZ + 1e-3) {
          continue;
        }
        const det = (t.bz - t.cz) * (t.ax - t.cx) + (t.cx - t.bx) * (t.az - t.cz);
        if (Math.abs(det) < 1e-9) continue;
        const l1 = ((t.bz - t.cz) * (x - t.cx) + (t.cx - t.bx) * (z - t.cz)) / det;
        const l2 = ((t.cz - t.az) * (x - t.cx) + (t.ax - t.cx) * (z - t.cz)) / det;
        const l3 = 1 - l1 - l2;
        if (l1 >= -1e-3 && l2 >= -1e-3 && l3 >= -1e-3) {
          const h = l1 * t.ay + l2 * t.by + l3 * t.cy;
          if (h < lowest) {
            lowest = h;
            found = true;
          }
        }
      }
      if (found) return lowest;
    }

    return this.fallbackFloorY;
  }

  getCeilingHeightAt(x: number, z: number, feetY: number): number {
    const ix = Math.floor(x / CELL_SIZE);
    const iz = Math.floor(z / CELL_SIZE);
    const bucket = this.floorGrid.get(cellKey(ix, iz));
    if (!bucket || bucket.length === 0) return Infinity;

    let lowestCeil = Infinity;
    for (let i = 0; i < bucket.length; i++) {
      const t = this.floorTris[bucket[i]];
      if (x < t.minX - 1e-3 || x > t.maxX + 1e-3 || z < t.minZ - 1e-3 || z > t.maxZ + 1e-3) {
        continue;
      }
      const det = (t.bz - t.cz) * (t.ax - t.cx) + (t.cx - t.bx) * (t.az - t.cz);
      if (Math.abs(det) < 1e-9) continue;
      const l1 = ((t.bz - t.cz) * (x - t.cx) + (t.cx - t.bx) * (z - t.cz)) / det;
      const l2 = ((t.cz - t.az) * (x - t.cx) + (t.ax - t.cx) * (z - t.cz)) / det;
      const l3 = 1 - l1 - l2;
      if (l1 >= -1e-3 && l2 >= -1e-3 && l3 >= -1e-3) {
        const h = l1 * t.ay + l2 * t.by + l3 * t.cy;
        if (h > feetY + 0.85 && h < lowestCeil) {
          lowestCeil = h;
        }
      }
    }
    return lowestCeil;
  }

  collidesCylinder(
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number,
    stepHeight = 0.40
  ): boolean {
    const yMin = y + stepHeight;
    const yMax = y + height - 0.06;
    const pad = radius + 0.08;
    const ix0 = Math.floor((x - pad) / CELL_SIZE);
    const ix1 = Math.floor((x + pad) / CELL_SIZE);
    const iz0 = Math.floor((z - pad) / CELL_SIZE);
    const iz1 = Math.floor((z + pad) / CELL_SIZE);
    const rSq = radius * radius;
    const stamp = this.nextStamp();

    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const bucket = this.wallGrid.get(cellKey(ix, iz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const idx = bucket[i];
          if (this.visitedStamp[idx] === stamp) continue;
          this.visitedStamp[idx] = stamp;

          const t = this.wallTris[idx];
          if (t.maxY <= yMin || t.minY >= yMax) continue;
          if (t.maxX < x - pad || t.minX > x + pad || t.maxZ < z - pad || t.minZ > z + pad) {
            continue;
          }

          const nVerts = clipTriToYSlab(t, yMin, yMax, _slabX, _slabZ);
          if (nVerts < 3) continue;
          const cp = closestPointOnPoly2D(x, z, _slabX, _slabZ, nVerts);
          if (cp.inside || cp.distSq < rSq) {
            return true;
          }
        }
      }
    }
    return false;
  }

  resolveCylinder(
    startX: number,
    y: number,
    startZ: number,
    radius: number,
    height: number,
    stepHeight = 0.40,
    iterations = 4,
    prevX?: number,
    prevZ?: number
  ): { x: number; z: number; collided: boolean } {
    let x = startX;
    let z = startZ;
    let collided = false;
    const yMin = y + stepHeight;
    const yMax = y + height - 0.06;
    const rSq = radius * radius;
    const refX = prevX ?? startX;
    const refZ = prevZ ?? startZ;

    for (let iter = 0; iter < iterations; iter++) {
      let pushed = false;
      const pad = radius + 0.14;
      const ix0 = Math.floor((x - pad) / CELL_SIZE);
      const ix1 = Math.floor((x + pad) / CELL_SIZE);
      const iz0 = Math.floor((z - pad) / CELL_SIZE);
      const iz1 = Math.floor((z + pad) / CELL_SIZE);
      const stamp = this.nextStamp();

      for (let ix = ix0; ix <= ix1; ix++) {
        for (let iz = iz0; iz <= iz1; iz++) {
          const bucket = this.wallGrid.get(cellKey(ix, iz));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const idx = bucket[i];
            if (this.visitedStamp[idx] === stamp) continue;
            this.visitedStamp[idx] = stamp;

            const t = this.wallTris[idx];
            if (t.maxY <= yMin || t.minY >= yMax) continue;
            if (t.maxX < x - pad || t.minX > x + pad || t.maxZ < z - pad || t.minZ > z + pad) {
              continue;
            }

            const nVerts = clipTriToYSlab(t, yMin, yMax, _slabX, _slabZ);
            if (nVerts < 3) continue;
            const cp = closestPointOnPoly2D(x, z, _slabX, _slabZ, nVerts);

            if (cp.inside || cp.distSq < rSq) {
              collided = true;
              pushed = true;
              const dist = Math.sqrt(cp.distSq);
              if (dist > 1e-5) {
                const push = cp.inside ? radius + dist : radius - dist;
                const sign = cp.inside ? -1 : 1;
                const invD = 1 / dist;
                x += (x - cp.cx) * invD * push * sign;
                z += (z - cp.cz) * invD * push * sign;
              } else {
                // Degenerate center on wall plane: push back toward previous position along normal
                const nLen = Math.hypot(t.nx, t.nz);
                if (nLen > 1e-5) {
                  let nx = t.nx / nLen;
                  let nz = t.nz / nLen;
                  const backDot = nx * (refX - x) + nz * (refZ - z);
                  if (backDot < 0) {
                    nx = -nx;
                    nz = -nz;
                  }
                  x += nx * radius;
                  z += nz * radius;
                }
              }
            }
          }
        }
      }
      if (!pushed) break;
    }

    return { x, z, collided };
  }

  /**
   * Checks if a horizontal segment intersects any wall triangle (prevents high-speed tunneling
   * across thin zero-thickness double-sided walls).
   */
  isSegmentBlocked(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number
  ): boolean {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-5) return false;
    const inv = 1 / len;
    const ndx = dx * inv;
    const ndy = dy * inv;
    const ndz = dz * inv;

    const minX = Math.min(x0, x1) - 0.1;
    const maxX = Math.max(x0, x1) + 0.1;
    const minZ = Math.min(z0, z1) - 0.1;
    const maxZ = Math.max(z0, z1) + 0.1;
    const minY = Math.min(y0, y1) - 0.1;
    const maxY = Math.max(y0, y1) + 0.1;

    const ix0 = Math.floor(minX / CELL_SIZE);
    const ix1 = Math.floor(maxX / CELL_SIZE);
    const iz0 = Math.floor(minZ / CELL_SIZE);
    const iz1 = Math.floor(maxZ / CELL_SIZE);
    const stamp = this.nextStamp();

    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const bucket = this.wallGrid.get(cellKey(ix, iz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const idx = bucket[i];
          if (this.visitedStamp[idx] === stamp) continue;
          this.visitedStamp[idx] = stamp;

          const t = this.wallTris[idx];
          if (
            t.maxY < minY ||
            t.minY > maxY ||
            t.maxX < minX ||
            t.minX > maxX ||
            t.maxZ < minZ ||
            t.minZ > maxZ
          ) {
            continue;
          }
          const d = intersectRayTriTwoSided(x0, y0, z0, ndx, ndy, ndz, t, len);
          if (d >= 0) return true;
        }
      }
    }
    return false;
  }

  /**
   * Fast spatial-grid raycast against ALL triangles (two-sided) for bullets & AI LOS.
   */
  raycast(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number
  ): number {
    let bestDist = Infinity;
    const stamp = this.nextStamp();

    // 2D DDA grid traversal in XZ
    const endX = ox + dx * maxDist;
    const endZ = oz + dz * maxDist;
    let ix = Math.floor(ox / CELL_SIZE);
    let iz = Math.floor(oz / CELL_SIZE);
    const endIx = Math.floor(endX / CELL_SIZE);
    const endIz = Math.floor(endZ / CELL_SIZE);

    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

    const tDeltaX = Math.abs(dx) > 1e-8 ? CELL_SIZE / Math.abs(dx) : Infinity;
    const tDeltaZ = Math.abs(dz) > 1e-8 ? CELL_SIZE / Math.abs(dz) : Infinity;

    let tMaxX =
      stepX > 0
        ? ((ix + 1) * CELL_SIZE - ox) / dx
        : stepX < 0
          ? (ix * CELL_SIZE - ox) / dx
          : Infinity;
    let tMaxZ =
      stepZ > 0
        ? ((iz + 1) * CELL_SIZE - oz) / dz
        : stepZ < 0
          ? (iz * CELL_SIZE - oz) / dz
          : Infinity;

    const maxSteps = Math.abs(endIx - ix) + Math.abs(endIz - iz) + 4;
    for (let step = 0; step < maxSteps; step++) {
      const bucket = this.allGrid.get(cellKey(ix, iz));
      if (bucket) {
        for (let i = 0; i < bucket.length; i++) {
          const idx = bucket[i];
          if (this.visitedStamp[idx] === stamp) continue;
          this.visitedStamp[idx] = stamp;

          const t = this.allTris[idx];
          const d = intersectRayTriTwoSided(ox, oy, oz, dx, dy, dz, t, Math.min(maxDist, bestDist));
          if (d >= 0 && d < bestDist) {
            bestDist = d;
          }
        }
      }

      if (ix === endIx && iz === endIz) break;
      const nextT = Math.min(tMaxX, tMaxZ);
      if (nextT > bestDist || nextT > maxDist) break;

      if (tMaxX < tMaxZ) {
        tMaxX += tDeltaX;
        ix += stepX;
      } else {
        tMaxZ += tDeltaZ;
        iz += stepZ;
      }
    }

    return bestDist;
  }

  /**
   * Generates clean 2D radar rectangles from wall triangles around mid-level height.
   */
  generateMinimapRects(
    step = 1.6,
    minY = 1.2,
    maxY = 14.5
  ): { x: number; z: number; w: number; d: number; color: string }[] {
    const seen = new Set<string>();
    const rects: { x: number; z: number; w: number; d: number; color: string }[] = [];
    for (let i = 0; i < this.wallTris.length; i++) {
      const t = this.wallTris[i];
      if (t.maxY < minY || t.minY > maxY) continue;
      const cx = (t.ax + t.bx + t.cx) / 3;
      const cz = (t.az + t.bz + t.cz) / 3;
      const gx = Math.round(cx / step) * step;
      const gz = Math.round(cz / step) * step;
      const k = `${gx.toFixed(1)},${gz.toFixed(1)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      rects.push({ x: gx, z: gz, w: step * 0.92, d: step * 0.92, color: '#b4a582' });
    }
    return rects;
  }
}
