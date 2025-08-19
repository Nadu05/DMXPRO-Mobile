export interface Scene {
  name: string;
  godox: number;
  dj: number;
  moving: number;
}

export type LightType = 'godox' | 'dj' | 'moving';

export interface DmxEffect {
  id: string;
  type: 'value' | 'fade' | 'color';   // keep it simple for v1
  startTime: number;  // seconds
  duration: number;   // seconds
  value: number;      // 0–255 (or treat as intensity)
  color?: string;     // optional visual color
}

export interface FixtureProgram {
  sceneId: number;
  lightType: LightType;
  lightIndex: number; // 1-based
  duration: number;   // total timeline length (s)
  effects: DmxEffect[];
}
