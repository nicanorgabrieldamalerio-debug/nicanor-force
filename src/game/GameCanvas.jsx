import { Canvas } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Suspense, useEffect, useState } from 'react';
import GameLoop from '../systems/GameLoop.jsx';
import { useGameStore } from '../stores/gameStore.js';
import { useSettingsStore } from '../stores/settingsStore.js';
import TargetDummies from './combat/TargetDummies.jsx';
import Effects from './effects/Effects.jsx';
import PostEffects from './effects/PostEffects.jsx';
import MapView from './maps/MapView.jsx';
import { MAPS } from './maps/index.js';
import Soldiers from './soldiers/Soldiers.jsx';
import Viewmodel from './weapons/Viewmodel.jsx';

// dpr = the highest pixel density to draw at.
// movingShadows: false = buildings cast a shadow drawn once, soldiers get a simple dark spot.
const QUALITY = {
  low: { dpr: 1.25, shadowMap: 2048, movingShadows: false, effects: false, ambientOcclusion: false },
  medium: { dpr: 1.25, shadowMap: 2048, movingShadows: true, effects: true, ambientOcclusion: false },
  high: { dpr: 2, shadowMap: 4096, movingShadows: true, effects: true, ambientOcclusion: true },
};

function Ready() {
  useEffect(() => useGameStore.setState({ assetsReady: true }), []);
  return null;
}

export default function GameCanvas() {
  const quality = useSettingsStore((state) => state.quality);
  const mode = useGameStore((state) => state.mode);
  const { dpr, shadowMap, movingShadows, effects, ambientOcclusion } = QUALITY[quality] ?? QUALITY.medium;
  // Falls toward 0.6 when the frame rate drops, and recovers toward 1.
  const [resolution, setResolution] = useState(1);
  const pixelRatio = Math.min(window.devicePixelRatio, dpr) * resolution;

  return (
    <div className="absolute inset-0">
      <Canvas
        shadows="percentage"
        dpr={pixelRatio}
        camera={{ fov: 50, near: 0.02, far: 260 }}
        gl={{ antialias: !effects, powerPreference: 'high-performance' }}
        key={effects ? 'effects' : 'plain'} // antialiasing can only be chosen when the canvas is created
      >
        <PerformanceMonitor onChange={({ factor }) => setResolution(0.55 + 0.45 * factor)} factor={1} />
        <GameLoop />
        <Effects />
        <Suspense fallback={null}>
          <MapView map={MAPS[mode]} shadowMapSize={shadowMap} movingShadows={movingShadows} beams={effects} />
          {mode === 'range' && <TargetDummies />}
          <Soldiers />
          <Viewmodel />
          <Ready />
        </Suspense>
        {effects && <PostEffects ambientOcclusion={ambientOcclusion} />}
      </Canvas>
    </div>
  );
}
