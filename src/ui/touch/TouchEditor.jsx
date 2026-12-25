import { useRef, useState } from 'react';
import Button from '../../components/Button.jsx';
import { useGameStore } from '../../stores/gameStore.js';
import { useSettingsStore } from '../../stores/settingsStore.js';
import TouchIcon from './icons.jsx';
import { CONTROL_NAMES, SIZE_LIMITS, layoutFrom, placeStyle } from './layout.js';

// Drag controls to new places, and change their size. Nothing is saved until "Save".
export default function TouchEditor() {
  const { openPanel } = useGameStore.getState();
  const { touchLayout, touchOpacity, update } = useSettingsStore();
  const [layout, setLayout] = useState(() => layoutFrom(touchLayout));
  const [opacity, setOpacity] = useState(touchOpacity);
  const [selected, setSelected] = useState('fire');
  const area = useRef();
  const drag = useRef(null);

  const change = (id, values) => setLayout((old) => ({ ...old, [id]: { ...old[id], ...values } }));

  // Distance from the control's own edge of the screen, and from the bottom
  const measure = (event, side) => {
    const box = area.current.getBoundingClientRect();
    return [side === 'left' ? event.clientX - box.left : box.right - event.clientX, box.bottom - event.clientY, box];
  };
  const start = (id) => (event) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const [x, y] = measure(event, layout[id].side);
    drag.current = { id, dx: x - layout[id].x, dy: y - layout[id].y };
    setSelected(id);
  };
  const move = (event) => {
    if (!drag.current) return;
    const { id, dx, dy } = drag.current;
    const { side, size } = layout[id];
    const [x, y, box] = measure(event, side);
    const keep = (value, limit) => Math.round(Math.max(size / 2, Math.min(limit - size / 2, value)));
    change(id, { x: keep(x - dx, box.width), y: keep(y - dy, box.height) });
  };
  const stop = () => { drag.current = null; };

  return (
    <div className="absolute inset-0 touch-none bg-ink/70">
      <div ref={area} className="safe-area absolute inset-0">
        <div className="relative h-full w-full">
          {Object.entries(layout).map(([id, place]) => (
            <button
              key={id}
              type="button"
              aria-label={CONTROL_NAMES[id]}
              aria-pressed={selected === id}
              onPointerDown={start(id)}
              onPointerMove={move}
              onPointerUp={stop}
              onPointerCancel={stop}
              onFocus={() => setSelected(id)}
              className={`absolute flex touch-none items-center justify-center rounded-full ${selected === id ? 'border-3 border-signal' : 'border-2 border-white/70'} ${id === 'fire' ? 'bg-action' : 'bg-ink/80'}`}
              style={{ ...placeStyle(place), opacity: opacity / 100 }}
            >
              {id === 'move' ? <span className="block size-[42%] rounded-full bg-white/80" /> : <TouchIcon id={id} size={Math.round(place.size * 0.46)} />}
            </button>
          ))}
        </div>
      </div>
      <section className="absolute top-3 left-1/2 w-80 -translate-x-1/2 border border-line bg-panel/95 px-4 py-3" aria-label="Touch control settings">
        <h2 className="text-xl font-bold">{CONTROL_NAMES[selected]}</h2>
        <p className="text-base text-steel">Drag any control to move it.</p>
        <div className="grid grid-cols-[4rem_1fr_2.75rem] items-center gap-x-3 text-lg">
          <label htmlFor="touch-size">Size</label>
          <input id="touch-size" type="range" min={SIZE_LIMITS[0]} max={SIZE_LIMITS[1]} value={layout[selected].size} onChange={(event) => change(selected, { size: Number(event.target.value) })} className="h-9 w-full touch-auto" />
          <output className="text-right font-semibold tabular-nums">{layout[selected].size}</output>
          <label htmlFor="touch-opacity">Opacity</label>
          <input id="touch-opacity" type="range" min={30} max={100} value={opacity} onChange={(event) => setOpacity(Number(event.target.value))} className="h-9 w-full touch-auto" />
          <output className="text-right font-semibold tabular-nums">{opacity}%</output>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <Button className="px-2 text-lg" onClick={() => openPanel('settings')}>Cancel</Button>
          <Button className="px-2 text-lg" onClick={() => { setLayout(layoutFrom(null)); setOpacity(80); }}>Reset</Button>
          <Button variant="primary" className="px-2 text-lg" onClick={() => { update({ touchLayout: layout, touchOpacity: opacity }); openPanel('settings'); }}>Save</Button>
        </div>
      </section>
    </div>
  );
}
