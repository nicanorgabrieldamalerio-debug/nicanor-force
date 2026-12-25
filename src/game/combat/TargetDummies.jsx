import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { session } from '../session.js';
import { DUMMY_COUNT, HEAD, TORSO } from './dummies.js';

const FALL_ANGLE = -Math.PI / 2 + 0.06;

function TargetDummy({ index }) {
  const root = useRef();
  const hinge = useRef();
  const materials = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({ color: '#d9763a', emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.7 }),
      head: new THREE.MeshStandardMaterial({ color: '#f1e9dc', emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.6 }),
      dark: new THREE.MeshStandardMaterial({ color: '#23272c', roughness: 0.7, metalness: 0.3 }),
    }),
    [],
  );

  useFrame((_, delta) => {
    const dummy = session.dummies[index];
    root.current.position.set(dummy.x, 0, dummy.z);
    root.current.rotation.y = dummy.yaw;
    const target = dummy.health > 0 ? 0 : FALL_ANGLE;
    hinge.current.rotation.x = THREE.MathUtils.damp(hinge.current.rotation.x, target, 11, delta);
    materials.body.emissiveIntensity = dummy.flash * 0.7;
    materials.head.emissiveIntensity = dummy.flash * 0.7;
  });

  const torsoHeight = TORSO.top - TORSO.bottom;
  const torsoCentre = (TORSO.top + TORSO.bottom) / 2;
  return (
    <group ref={root}>
      <mesh position-y={0.04} material={materials.dark} castShadow receiveShadow>
        <cylinderGeometry args={[0.34, 0.38, 0.08, 20]} />
      </mesh>
      <group ref={hinge} position-y={0.08}>
        <group position-y={-0.08}>
          <mesh position-y={0.42} material={materials.dark} castShadow>
            <cylinderGeometry args={[0.045, 0.045, 0.7, 10]} />
          </mesh>
          <mesh position-y={torsoCentre} scale-z={0.75} material={materials.body} castShadow>
            <cylinderGeometry args={[TORSO.halfWidth, 0.17, torsoHeight, 20]} />
          </mesh>
          {/* Chest plate with a centre mark */}
          <mesh position={[0, 1.2, 0.17]} material={materials.dark}>
            <boxGeometry args={[0.27, 0.3, 0.06]} />
          </mesh>
          <mesh position={[0, 1.2, 0.205]} material={materials.head}>
            <circleGeometry args={[0.055, 20]} />
          </mesh>
          <mesh position-y={1.5} material={materials.dark}>
            <cylinderGeometry args={[0.055, 0.07, 0.12, 12]} />
          </mesh>
          <mesh position-y={HEAD.height} material={materials.head} castShadow>
            <sphereGeometry args={[HEAD.radius, 20, 16]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

export default function TargetDummies() {
  return Array.from({ length: DUMMY_COUNT }, (_, index) => <TargetDummy key={index} index={index} />);
}
