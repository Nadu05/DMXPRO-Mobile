export type LightType = 'godox' | 'dj' | 'moving';

export interface DmxEffect {
  id: string;
  type: 'fadeIn' | 'fadeOut' | 'color';
  startTime: number;
  duration: number;
  value: number;
  color: string;
}

export interface FixtureProgram {
  lightIndex: number;
  duration: number;
  effects: DmxEffect[];
}

export interface Scene {
  id: number;
  name: string;
  godox: number;
  dj: number;
  moving: number;
  programs: {
    godox: FixtureProgram[];
    dj: FixtureProgram[];
    moving: FixtureProgram[];
  };
}