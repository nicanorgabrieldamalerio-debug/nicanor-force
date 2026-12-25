import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense, use, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import Button from '../components/Button.jsx';
import Overlay from '../components/Overlay.jsx';
import { loadSky } from '../game/maps/assets.js';
import { session } from '../game/session.js';
import { createWeaponMesh } from '../game/weapons/models/weaponMaterials.js';
import { weaponModel } from '../game/weapons/models/weaponModels.js';
import { WEAPONS } from '../game/weapons/weaponConfig.js';
import { useGameStore } from '../stores/gameStore.js';
import { useSettingsStore } from '../stores/settingsStore.js';

const STATS = [
  ['Damage', ({ damage, pellets }) => damage.body * pellets, 140],
  ['Fire rate', ({ roundsPerMinute }) => roundsPerMinute, 900],
  ['Magazine', ({ magazineSize }) => magazineSize, 36],
  ['Range', ({ falloff }) => falloff.to, 120],
];

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Turntable({ id }) {
  const ref = useRef();
  const { root, scale } = useMemo(() => {
    const mesh = createWeaponMesh(weaponModel(id)).root;
    const box = new THREE.Box3().setFromObject(mesh);
    const size = box.getSize(new THREE.Vector3());
    mesh.position.sub(box.getCenter(new THREE.Vector3()));
    return { root: mesh, scale: 1.5 / Math.max(size.z, size.y * 1.8) };
  }, [id]);
  useFrame(({ clock }) => {
    ref.current.rotation.y = -Math.PI / 2 + 0.35 + (calm ? 0 : Math.sin(clock.elapsedTime * 0.5) * 0.55);
  });
  return <group ref={ref} scale={scale} rotation-x={0.12}><primitive object={root} /></group>;
}

function Preview({ id }) {
  const sky = use(loadSky());
  return (
    <Canvas camera={{ fov: 28, position: [0, 0.12, 2.1] }} dpr={[1, 2]} onCreated={({ scene }) => { scene.environment = sky; scene.environmentIntensity = 0.9; }}>
      <directionalLight position={[2, 3, 3]} intensity={3.4} color="#ffe6c4" />
      <directionalLight position={[-3, 1, -2]} intensity={2.4} color="#8fc0ff" />
      <Turntable key={id} id={id} />
    </Canvas>
  );
}

export default function Loadout() {
  const { openPanel, phase } = useGameStore.getState();
  const { primary, update } = useSettingsStore();
  const [selected, setSelected] = useState(primary);
  const weapon = WEAPONS[selected];
  const isSidearm = weapon.slot === 'secondary';

  function equip() {
    update({ primary: selected });
    if (phase === 'paused') session.player.nextPrimary = selected;
  }

  return (
    <Overlay title="Loadout" wide>
      <div className="mb-6 grid gap-6 sm:grid-cols-[13rem_1fr] short:mb-4 short:gap-4">
        <div className="flex flex-col gap-2">
          {Object.values(WEAPONS).map(({ id, name, slot }) => (
            <button
              key={id}
              type="button"
              aria-pressed={selected === id}
              onClick={() => setSelected(id)}
              className={`min-h-13 rounded-sm border px-4 py-1.5 text-left leading-tight ${selected === id ? 'border-signal bg-action/50' : 'border-line hover:border-steel'}`}
            >
              <span className="block text-xl font-semibold">{name}</span>
              <span className="block text-base text-steel">{id === primary || slot === 'secondary' ? 'Equipped' : 'Primary'}</span>
            </button>
          ))}
        </div>
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="text-3xl font-bold">{weapon.name}</h3>
            <p className="text-right text-steel">{weapon.note}</p>
          </div>
          <div className="h-48 short:h-32"><Suspense fallback={null}><Preview id={selected} /></Suspense></div>
          <dl className="grid gap-1.5">
            {STATS.map(([label, read, max]) => (
              <div key={label} className="grid grid-cols-[6rem_1fr_3rem] items-center gap-3">
                <dt className="text-steel">{label}</dt>
                <dd className="h-1.5 bg-white/20"><span className="block h-full bg-white" style={{ width: `${Math.min(100, (read(weapon) / max) * 100)}%` }} /></dd>
                <dd className="text-right font-bold tabular-nums">{read(weapon)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => openPanel(null)}>Done</Button>
        <Button onClick={equip} disabled={isSidearm || selected === primary}>{isSidearm || selected === primary ? 'Equipped' : 'Equip'}</Button>
        {phase === 'paused' && <p className="text-steel">Your new weapon arrives when you respawn.</p>}
      </div>
    </Overlay>
  );
}
