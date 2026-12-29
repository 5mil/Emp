// Port of godot/data/hells_kitchen_footprint.json + godot/scripts/street_dressing.gd

export interface FootprintBuilding {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  name: string;
  offset?: boolean;
}

export const HELLS_KITCHEN_FOOTPRINT = {
  districtId: 'hells_kitchen',
  centerLat: 40.7638,
  centerLon: -73.9918,
  avenues: [
    { name: '10th Ave', x: -55 },
    { name: '9th Ave', x: 0 },
    { name: '8th Ave', x: 55 },
  ],
  streets: [
    { name: 'W 48th', z: -67.5 },
    { name: 'W 47th', z: -22.5 },
    { name: 'W 46th', z: 22.5 },
    { name: 'W 45th', z: 67.5 },
  ],
  // Core footprint buildings from hells_kitchen_footprint.json (adjusted slightly to prevent overlap on Corner store & spawn clearance)
  buildings: [
    { x: -28, z: -45, w: 18, d: 12, h: 22, name: 'Tenement A' },
    { x: -28, z: -5, w: 16, d: 11, h: 18, name: 'Walk-up B' },
    { x: -28, z: 40, w: 20, d: 13, h: 26, name: 'Warehouse C' },
    { x: 28, z: -45, w: 17, d: 12, h: 20, name: 'Brownstone D' },
    { x: 28, z: -5, w: 19, d: 14, h: 24, name: 'Hotel E' },
    { x: 28, z: 40, w: 15, d: 11, h: 16, name: 'Shop row F' },
    { x: -39, z: -36, w: 10, d: 8, h: 12, name: 'Corner store', offset: true },
    { x: -12, z: -33, w: 9, d: 9, h: 14, name: 'Safe pad neighbor' },
    // Extra distant skyline perimeter blocks framing the avenues so Hell's Kitchen feels continuous
    { x: -82, z: -45, w: 20, d: 16, h: 26, name: 'West Tenement 1' },
    { x: -82, z: -2, w: 22, d: 18, h: 30, name: 'West Depot' },
    { x: -82, z: 45, w: 18, d: 16, h: 22, name: 'West Garage' },
    { x: 82, z: -45, w: 22, d: 18, h: 34, name: 'Midtown Edge N' },
    { x: 82, z: 0, w: 22, d: 18, h: 40, name: 'Midtown Edge C' },
    { x: 82, z: 45, w: 20, d: 16, h: 28, name: 'Midtown Edge S' },
    { x: -28, z: -90, w: 22, d: 14, h: 24, name: 'North Block W' },
    { x: 28, z: -90, w: 22, d: 14, h: 28, name: 'North Block E' },
    { x: -28, z: 90, w: 22, d: 14, h: 20, name: 'South Block W' },
    { x: 28, z: 90, w: 22, d: 14, h: 24, name: 'South Block E' },
  ] as FootprintBuilding[],
};

export interface StreetPropSpec {
  id: 'dumpster' | 'hydrant' | 'newsstand' | 'crate' | 'watertower';
  pos: [number, number, number];
  size: [number, number, number];
  color: number;
}

export const STREET_PROPS: StreetPropSpec[] = [
  { id: 'dumpster', pos: [-9, 0, 9], size: [1.6, 1.2, 0.9], color: 0x2e472e },
  { id: 'dumpster', pos: [9, 0, -7], size: [1.6, 1.2, 0.9], color: 0x294229 },
  { id: 'hydrant', pos: [3, 0, 6], size: [0.35, 0.8, 0.35], color: 0xb3261f },
  { id: 'hydrant', pos: [-11, 0, -3], size: [0.35, 0.8, 0.35], color: 0xb3261f },
  { id: 'newsstand', pos: [1, 0, -4], size: [1.4, 1.4, 0.8], color: 0x8c4026 },
  { id: 'crate', pos: [17, 0, 3], size: [0.8, 0.8, 0.8], color: 0x73522e },
  { id: 'watertower', pos: [-28, 22, -45], size: [2.6, 3.2, 2.6], color: 0x595247 },
  { id: 'watertower', pos: [28, 24, -5], size: [2.8, 3.4, 2.8], color: 0x544d44 },
  { id: 'watertower', pos: [-28, 26, 40], size: [3.0, 3.5, 3.0], color: 0x4f4941 },
];

export const TRAVEL_GATES = [
  { pos: [0, 0, 42] as [number, number, number], dest: 'little_italy' as const, prompt: '[E] Gate — Little Italy' },
  { pos: [42, 0, 0] as [number, number, number], dest: 'midtown' as const, prompt: '[E] Gate — Midtown' },
  { pos: [-42, 0, 0] as [number, number, number], dest: 'lower_east_side' as const, prompt: '[E] Gate — Lower East Side' },
];

export const SAFEHOUSE_SPEC = {
  pos: [-20, 0, -15] as [number, number, number],
  size: [8, 4, 8] as [number, number, number],
};

export const JOB_SPECS = [
  { id: 'job_bootleg', kind: 0, label: 'Bootlegging', payout: 400, pos: [-8, 0, 12] as [number, number, number], color: 0x33e666 },
  { id: 'job_protection', kind: 1, label: 'Protection', payout: 350, pos: [12, 0, -10] as [number, number, number], color: 0x4d80ff },
  { id: 'job_smuggling', kind: 2, label: 'Smuggling', payout: 500, pos: [-15, 0, 20] as [number, number, number], color: 0xffb333 },
];
