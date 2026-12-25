import { useEffect, useRef } from 'react';
import { TEAMS, session } from '../game/session.js';

const SIZE = 168;
const METRES = 46; // how much of the map fits across
const SCALE = SIZE / METRES;
const COLORS = { blue: '#5b93cc', rust: '#b87257', olive: '#8b966b', crate: '#a98757', brick: '#9b7a6b', white: '#b9bfc4', sack: '#a89a7c' };

function drawMap(map) {
  const canvas = document.createElement('canvas');
  canvas.width = map.halfX * 2 * SCALE * 2;
  canvas.height = map.halfZ * 2 * SCALE * 2;
  const ctx = canvas.getContext('2d');
  ctx.scale(SCALE * 2, SCALE * 2);
  ctx.translate(map.halfX, map.halfZ);
  ctx.fillStyle = 'rgba(70,80,92,0.75)';
  ctx.fillRect(-map.halfX, -map.halfZ, map.halfX * 2, map.halfZ * 2);
  for (const { kind, x, y, z, size: [w, h, d], solid, hidden } of map.blocks) {
    if (!solid || hidden || y > 1 || h < 0.5 || Math.abs(x) > map.halfX + 1 || Math.abs(z) > map.halfZ + 1) continue;
    ctx.fillStyle = COLORS[kind] ?? '#aeb6bf';
    ctx.fillRect(x - w / 2, z - d / 2, Math.max(w, 0.4), Math.max(d, 0.4));
  }
  return canvas;
}

// Turns with the player. Teammates always show. Enemies show for a moment after a loud shot.
export default function Minimap() {
  const ref = useRef();
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    const picture = drawMap(session.map);
    const { map } = session;
    let frame;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const { player } = session;
      const { x, z } = player.position;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.translate(SIZE / 2, SIZE * 0.6);
      ctx.rotate(player.yaw);
      ctx.drawImage(picture, (-map.halfX - x) * SCALE, (-map.halfZ - z) * SCALE, map.halfX * 2 * SCALE, map.halfZ * 2 * SCALE);
      const dot = (point, color, radius) => {
        ctx.beginPath();
        ctx.arc((point.x - x) * SCALE, (point.z - z) * SCALE, radius, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.lineWidth = 1.5;
        ctx.fill();
        ctx.stroke();
      };
      for (const soldier of session.soldiers) {
        if (soldier === player || !soldier.alive) continue;
        if (soldier.team === player.team) dot(soldier.position, TEAMS[0].color, 4);
        else if (session.time - soldier.lastShotAt < 1.6 && !soldier.gun.config.quiet) dot(soldier.position, TEAMS[1].color, 4.5);
      }
      for (const dummy of session.dummies) if (dummy.health > 0) dot(dummy, TEAMS[1].color, 4);
      ctx.rotate(-player.yaw);
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fillStyle = 'white';
      ctx.fill();
      ctx.stroke();
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={ref} width={SIZE * 2} height={SIZE * 2} style={{ width: SIZE, height: SIZE }} className="hud-map absolute top-4 left-4 border border-white/30 bg-ink/70" aria-hidden />;
}
