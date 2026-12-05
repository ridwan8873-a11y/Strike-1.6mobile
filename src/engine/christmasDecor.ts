import * as THREE from 'three';
import type { MapId } from '../types/game';

interface ChristmasDecorParams {
  mapId: MapId;
  group: THREE.Group;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  maxAnisotropy: number;
}

export interface ChristmasAtmosphereOverride {
  skyColor?: number;
  fogColor?: number;
  fogDensity?: number;
}

/**
 * Event canceled by user request.
 * Maps return to 100% clean, authentic tactical CS 1.6 appearance without holiday props or posters.
 */
export function applyChristmasDecorations(_params: ChristmasDecorParams): ChristmasAtmosphereOverride {
  return {};
}
