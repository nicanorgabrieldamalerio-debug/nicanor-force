import { use, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { loadSky, loadSurfaces, loadTexture, withBakedLight } from './assets.js';
import { loadMap, setMapLight } from './mapLight.js';
import { SUN, beamTexture, groundDetail, puddleTexture, signTexture } from './textures.js';

const NO_SHADOW = new Set(['glass', 'lamp', 'ground']);

function toGeometry({ position, normal, uv, index, baked }) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('baked', new THREE.BufferAttribute(baked, 3));
  geometry.setIndex(index);
  return geometry;
}

function Ground({ map, geometry, surface }) {
  const { halfX, halfZ } = map;
  const materials = useMemo(() => {
    const tiled = Object.fromEntries(Object.entries(surface).map(([name, texture]) => {
      const copy = texture.clone();
      copy.repeat.set((halfX * 2) / 3, (halfZ * 2) / 3);
      return [name, copy];
    }));
    const overlay = { transparent: true, depthWrite: false, polygonOffset: true };
    return {
      base: withBakedLight(new THREE.MeshStandardMaterial({ ...tiled, color: '#d9d5cc', roughness: 1, normalScale: new THREE.Vector2(0.9, 0.9) })),
      detail: new THREE.MeshBasicMaterial({ map: groundDetail(map), ...overlay, polygonOffsetFactor: -1 }),
      puddles: withBakedLight(new THREE.MeshStandardMaterial({
        alphaMap: puddleTexture(map), color: '#1a1917', roughness: 0.03, metalness: 0.15, envMapIntensity: 1.7, ...overlay, polygonOffsetFactor: -2,
      })),
      paint: new THREE.MeshStandardMaterial({ color: '#b08c35', roughness: 0.9, ...overlay, opacity: 0.75, polygonOffsetFactor: -3 }),
    };
  }, [map, halfX, halfZ, surface]);
  return (
    <group>
      <mesh geometry={geometry} receiveShadow material={materials.base} />
      <mesh geometry={geometry} position-y={0.004} renderOrder={1} material={materials.puddles} receiveShadow />
      <mesh geometry={geometry} position-y={0.006} renderOrder={2} material={materials.detail} />
      {map.stripes.map(([x, z, width, depth], index) => (
        <mesh key={index} rotation-x={-Math.PI / 2} position={[x, 0.008, z]} renderOrder={3} material={materials.paint} receiveShadow>
          <planeGeometry args={[width, depth]} />
        </mesh>
      ))}
    </group>
  );
}

function Water({ x, z, width, depth, y }) {
  const source = use(loadTexture('water_n', { color: false }));
  const normalMap = useMemo(() => {
    const texture = source.clone();
    texture.repeat.set(width / 14, depth / 14);
    return texture;
  }, [source, width, depth]);
  useFrame((_, delta) => {
    normalMap.offset.x += delta * 0.008;
    normalMap.offset.y += delta * 0.014;
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position={[x, y, z]}>
      <planeGeometry args={[width, depth]} />
      <meshStandardMaterial normalMap={normalMap} normalScale={[0.5, 0.5]} color="#16303a" roughness={0.09} metalness={0.1} envMapIntensity={1.25} />
    </mesh>
  );
}

function Sign({ sign: [text, x, y, z, width, yaw] }) {
  const map = useMemo(() => signTexture(text), [text]);
  return (
    <mesh position={[x, y, z]} rotation-y={yaw}>
      <planeGeometry args={[width, width * map.userData.aspect]} />
      <meshStandardMaterial map={map} transparent roughness={0.9} polygonOffset polygonOffsetFactor={-2} depthWrite={false} />
    </mesh>
  );
}

// Sunbeams through an opening in a roof, with dust floating in them
function Sunbeams({ x, z, width, depth, top }) {
  const dust = useRef();
  const reach = top / SUN[1];
  const geometry = useMemo(() => {
    const sheets = 7;
    const positions = [];
    const uvs = [];
    const index = [];
    for (let i = 0; i < sheets; i += 1) {
      const start = z - depth / 2 + (depth * (i + 0.5)) / sheets;
      const corners = [[x - width / 2, top, start], [x + width / 2, top, start]];
      const from = positions.length / 3;
      for (const [cx, cy, cz] of corners) positions.push(cx, cy, cz, cx - SUN[0] * reach, 0, cz - SUN[2] * reach);
      uvs.push(0, 1, 0, 0, 1, 1, 1, 0);
      index.push(from, from + 1, from + 2, from + 2, from + 1, from + 3);
    }
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    result.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    result.setIndex(index);
    return result;
  }, [x, z, width, depth, top, reach]);
  const map = useMemo(beamTexture, []);
  const specks = useMemo(() => {
    const points = [];
    for (let i = 0; i < 240; i += 1) {
      const t = Math.random();
      points.push(
        x + (Math.random() - 0.5) * width - SUN[0] * reach * t,
        top * (1 - t),
        z + (Math.random() - 0.5) * depth - SUN[2] * reach * t,
      );
    }
    return new Float32Array(points);
  }, [x, z, width, depth, top, reach]);
  useFrame(({ clock }) => {
    dust.current.position.set(Math.sin(clock.elapsedTime * 0.11) * 0.5, Math.sin(clock.elapsedTime * 0.17) * 0.25, Math.cos(clock.elapsedTime * 0.09) * 0.4);
  });
  return (
    <>
      <mesh geometry={geometry} renderOrder={7}>
        <meshBasicMaterial map={map} color="#ffdba6" transparent opacity={0.055} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} fog={false} />
      </mesh>
      <points ref={dust} renderOrder={7}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[specks, 3]} /></bufferGeometry>
        <pointsMaterial color="#ffe6bd" size={0.018} transparent opacity={0.55} depthWrite={false} />
      </points>
    </>
  );
}

export default function MapView({ map, shadowMapSize, movingShadows, beams }) {
  const scene = useThree((state) => state.scene);
  const light = useRef();
  const data = use(loadMap(map));
  const materials = use(loadSurfaces());
  const sky = use(loadSky());
  const geometries = useMemo(() => data.meshes.map((mesh) => ({ kind: mesh.kind, geometry: toGeometry(mesh) })), [data]);
  setMapLight(data);

  useEffect(() => () => geometries.forEach(({ geometry }) => geometry.dispose()), [geometries]);
  useEffect(() => {
    scene.background = sky;
    scene.backgroundIntensity = 0.95;
    scene.environment = sky;
    scene.environmentIntensity = 0.95;
    scene.fog = new THREE.Fog('#c3b7a4', 45, 300);
  }, [scene, sky]);
  // On phones, the shadows of buildings are drawn once and kept
  useEffect(() => {
    light.current.shadow.autoUpdate = movingShadows;
    light.current.shadow.needsUpdate = true;
  }, [movingShadows, shadowMapSize, geometries]);

  const reach = Math.hypot(map.halfX, map.halfZ) + 1;
  const ground = geometries.find(({ kind }) => kind === 'ground').geometry;
  return (
    <>
      <directionalLight
        // A light's shadow map cannot be resized in place, so a new key makes a new light.
        key={`${map.id}-${shadowMapSize}`}
        ref={light}
        position={SUN.map((value) => value * 70)}
        intensity={4.6}
        color="#ffd6a1"
        castShadow
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.045}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach * 0.86}
        shadow-camera-bottom={-reach * 0.86}
        shadow-camera-near={5}
        shadow-camera-far={140}
      />
      <hemisphereLight args={['#a9c4e4', '#6b6050', 0.75]} />
      {map.lamps.map(([x, y, z]) => (
        <mesh key={`${x},${z}`} position={[x, y, z]} material={materials.lamp}><cylinderGeometry args={[0.16, 0.3, 0.14, 20]} /></mesh>
      ))}
      <Ground map={map} geometry={ground} surface={materials.ground} />
      {map.water && <Water {...map.water} />}
      {beams && map.skylight && <Sunbeams {...map.skylight} />}
      {map.signs.map((sign) => <Sign key={`${sign[0]}${sign[1]}`} sign={sign} />)}
      {geometries.map(({ kind, geometry }) => kind !== 'ground' && (
        <mesh key={kind} geometry={geometry} material={materials[kind]} castShadow={!NO_SHADOW.has(kind)} receiveShadow />
      ))}
    </>
  );
}
