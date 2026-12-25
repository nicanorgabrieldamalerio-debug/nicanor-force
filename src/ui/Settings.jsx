import Button from '../components/Button.jsx';
import Overlay from '../components/Overlay.jsx';
import Segmented from '../components/Segmented.jsx';
import { useGameStore } from '../stores/gameStore.js';
import { useSettingsStore } from '../stores/settingsStore.js';

const QUALITY_LEVELS = [
  ['low', 'Low'],
  ['medium', 'Medium'],
  ['high', 'High'],
];

const VIEWS = [['first', 'First person'], ['third', 'Third person']];
const ON_OFF = [['off', 'Off'], ['on', 'On']];
const usesTouch = window.matchMedia('(any-pointer: coarse)').matches;

function Slider({ id, label, value, display, onChange, ...range }) {
  return (
    <div>
      <div className="flex justify-between text-xl">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="font-semibold tabular-nums">{display}</output>
      </div>
      <input
        id={id}
        type="range"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-10 w-full"
        {...range}
      />
    </div>
  );
}

export default function Settings() {
  const openPanel = useGameStore((state) => state.openPanel);
  const { sensitivity, fov, volume, quality, view, autoFire, update } = useSettingsStore();
  return (
    <Overlay title="Settings">
      <div className="mb-8 space-y-4">
        <Slider
          id="sensitivity"
          label="Look sensitivity"
          value={sensitivity}
          display={sensitivity.toFixed(2)}
          min={0.1}
          max={3}
          step={0.05}
          onChange={(value) => update({ sensitivity: value })}
        />
        <Slider
          id="fov"
          label="Field of view"
          value={fov}
          display={`${fov}°`}
          min={60}
          max={95}
          step={1}
          onChange={(value) => update({ fov: value })}
        />
        <Slider
          id="volume"
          label="Volume"
          value={volume}
          display={`${volume}%`}
          min={0}
          max={100}
          step={5}
          onChange={(value) => update({ volume: value })}
        />
        <Segmented legend="Camera" name="view" options={VIEWS} value={view} onChange={(value) => update({ view: value })} />
        {usesTouch && (
          <>
            <Segmented legend="Auto fire when the crosshair is on an enemy" name="autofire" options={ON_OFF} value={autoFire ? 'on' : 'off'} onChange={(value) => update({ autoFire: value === 'on' })} />
            <Button className="w-full" onClick={() => openPanel('touch')}>Edit touch controls</Button>
          </>
        )}
        <div>
          <Segmented legend="Graphics quality" name="quality" options={QUALITY_LEVELS} value={quality} onChange={(value) => update({ quality: value })} />
          <p className="mt-2 text-steel">Low is best for phones. It keeps the lighting and turns off moving shadows and screen effects. High needs a dedicated graphics card.</p>
        </div>
      </div>
      <Button variant="primary" onClick={() => openPanel(null)}>Back</Button>
    </Overlay>
  );
}
