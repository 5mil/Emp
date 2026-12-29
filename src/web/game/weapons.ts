// Weapon definitions & combat state for Empire & Kin

export type WeaponId = 'pistol' | 'shotgun' | 'thompson';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  caliber: string;
  damage: number;
  pellets: number;
  magSize: number;
  reserveMax: number;
  fireRate: number; // shots per second
  reloadTime: number; // seconds
  spreadBase: number; // radians
  spreadBloom: number; // radians added per shot
  spreadMax: number;
  recoilPitch: number; // camera kick in radians
  range: number;
  auto: boolean;
  heatPerShot: number;
  knockback: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistol: {
    id: 'pistol',
    name: '1911 Service Pistol',
    shortName: '1911',
    caliber: '.45 ACP',
    damage: 34,
    pellets: 1,
    magSize: 8,
    reserveMax: 64,
    fireRate: 4.5,
    reloadTime: 1.15,
    spreadBase: 0.008,
    spreadBloom: 0.018,
    spreadMax: 0.075,
    recoilPitch: 0.022,
    range: 75,
    auto: false,
    heatPerShot: 1,
    knockback: 2.5,
  },
  shotgun: {
    id: 'shotgun',
    name: 'M1897 Trench Shotgun',
    shortName: 'Trench',
    caliber: '12 Gauge',
    damage: 19,
    pellets: 7,
    magSize: 6,
    reserveMax: 30,
    fireRate: 1.25,
    reloadTime: 1.65,
    spreadBase: 0.068,
    spreadBloom: 0.04,
    spreadMax: 0.14,
    recoilPitch: 0.058,
    range: 34,
    auto: false,
    heatPerShot: 3,
    knockback: 6.5,
  },
  thompson: {
    id: 'thompson',
    name: 'M1928 Thompson SMG',
    shortName: 'Tommy',
    caliber: '.45 Drum',
    damage: 22,
    pellets: 1,
    magSize: 30,
    reserveMax: 150,
    fireRate: 11.5,
    reloadTime: 1.9,
    spreadBase: 0.016,
    spreadBloom: 0.011,
    spreadMax: 0.11,
    recoilPitch: 0.014,
    range: 65,
    auto: true,
    heatPerShot: 1,
    knockback: 1.8,
  },
};

export const WEAPON_ORDER: WeaponId[] = ['pistol', 'shotgun', 'thompson'];

export interface WeaponAmmoState {
  mag: number;
  reserve: number;
}

export interface CombatSnapshot {
  weaponId: WeaponId;
  weaponName: string;
  mag: number;
  magSize: number;
  reserve: number;
  reloading: boolean;
  reloadProgress: number; // 0..1
  aiming: boolean;
  inCover: boolean;
  spreadPx: number;
  hitMarker: boolean;
  ammoByWeapon: Record<WeaponId, WeaponAmmoState>;
}
