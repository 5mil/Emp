// Port of godot/scripts/autoload/districts.gd

export type DistrictId =
  | 'little_italy'
  | 'hells_kitchen'
  | 'brooklyn_waterfront'
  | 'lower_east_side'
  | 'harlem'
  | 'midtown';

export interface DistrictRealBounds {
  name: string;
  center: { lat: number; lon: number };
  note: string;
}

export interface DistrictData {
  name: string;
  control: number;
  heat: number;
  racketIncome: number;
  population: number;
}

export const REAL_BOUNDS: Record<DistrictId, DistrictRealBounds> = {
  little_italy: {
    name: 'Little Italy',
    center: { lat: 40.7191, lon: -73.9973 },
    note: 'Mulberry / Grand historic core',
  },
  hells_kitchen: {
    name: "Hell's Kitchen",
    center: { lat: 40.7638, lon: -73.9918 },
    note: 'Midtown West ~34th–59th, 8th–12th Ave',
  },
  brooklyn_waterfront: {
    name: 'Brooklyn Waterfront',
    center: { lat: 40.6782, lon: -74.0042 },
    note: 'Red Hook / Columbia Street waterfront',
  },
  lower_east_side: {
    name: 'Lower East Side',
    center: { lat: 40.715, lon: -73.9843 },
    note: 'LES south of Houston',
  },
  harlem: {
    name: 'Harlem',
    center: { lat: 40.8116, lon: -73.9465 },
    note: 'Central Harlem',
  },
  midtown: {
    name: 'Midtown',
    center: { lat: 40.7549, lon: -73.984 },
    note: 'Midtown Manhattan core',
  },
};

export function createAllDistricts(): Record<DistrictId, DistrictData> {
  return {
    lower_east_side: { name: 'Lower East Side', control: 35, heat: 20, racketIncome: 180, population: 4200 },
    little_italy: { name: 'Little Italy', control: 55, heat: 15, racketIncome: 220, population: 2800 },
    hells_kitchen: { name: "Hell's Kitchen", control: 40, heat: 35, racketIncome: 260, population: 5100 },
    harlem: { name: 'Harlem', control: 25, heat: 25, racketIncome: 190, population: 6800 },
    brooklyn_waterfront: { name: 'Brooklyn Waterfront', control: 30, heat: 40, racketIncome: 310, population: 3500 },
    midtown: { name: 'Midtown', control: 10, heat: 60, racketIncome: 450, population: 9200 },
  };
}

export function displayDistrictName(id: DistrictId | string, districts?: Record<string, DistrictData>): string {
  if (id in REAL_BOUNDS) {
    return REAL_BOUNDS[id as DistrictId].name;
  }
  if (districts && districts[id]) {
    return districts[id].name;
  }
  return id;
}
