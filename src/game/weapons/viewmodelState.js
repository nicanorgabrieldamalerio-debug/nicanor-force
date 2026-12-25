import * as THREE from 'three';

// Where the first-person weapon's muzzle and ejection port are in the world.
// Written by Viewmodel.jsx, read by the effects.
export const viewmodel = {
  muzzle: new THREE.Vector3(),
  eject: new THREE.Vector3(),
};
