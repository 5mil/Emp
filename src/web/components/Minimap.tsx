import React, { useEffect, useRef } from 'react';
import { MinimapState } from '../game/EmpireEngine';
import { HELLS_KITCHEN_FOOTPRINT, SAFEHOUSE_SPEC, TRAVEL_GATES } from '../game/footprint';
import { INTERACT_CATALOG } from '../game/interactCatalog';

interface MinimapProps {
  stateRef: React.MutableRefObject<MinimapState | null>;
}

export const Minimap: React.FC<MinimapProps> = ({ stateRef }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      const st = stateRef.current;
      if (canvas && st) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const cx = w * 0.5;
          const cy = h * 0.5;
          const scale = 1.25;

          ctx.fillStyle = '#141210';
          ctx.fillRect(0, 0, w, h);

          ctx.save();
          ctx.translate(cx, cy);

          const mapX = (wx: number) => (wx - st.playerX) * scale;
          const mapY = (wz: number) => (wz - st.playerZ) * scale;

          // Roads (avenues & cross streets)
          ctx.fillStyle = '#2e2b28';
          for (const a of HELLS_KITCHEN_FOOTPRINT.avenues) {
            ctx.fillRect(mapX(a.x - 6), mapY(-120), 12 * scale, 240 * scale);
          }
          for (const s of HELLS_KITCHEN_FOOTPRINT.streets) {
            ctx.fillRect(mapX(-120), mapY(s.z - 6), 240 * scale, 12 * scale);
          }

          // Buildings
          ctx.fillStyle = '#4f463d';
          for (const b of HELLS_KITCHEN_FOOTPRINT.buildings) {
            ctx.fillRect(
              mapX(b.x - b.w * 0.5),
              mapY(b.z - b.d * 0.5),
              b.w * scale,
              b.d * scale
            );
          }

          // Safehouse
          ctx.fillStyle = 'rgba(46, 168, 92, 0.78)';
          ctx.fillRect(
            mapX(SAFEHOUSE_SPEC.pos[0] - 4),
            mapY(SAFEHOUSE_SPEC.pos[2] - 4),
            8 * scale,
            8 * scale
          );

          // Interact spots (subtle amber dots)
          ctx.fillStyle = 'rgba(217, 179, 108, 0.45)';
          for (const sp of INTERACT_CATALOG) {
            ctx.fillRect(mapX(sp.pos[0]) - 1, mapY(sp.pos[2]) - 1, 2, 2);
          }

          // Travel gates
          ctx.fillStyle = '#e0b341';
          for (const g of TRAVEL_GATES) {
            ctx.fillRect(mapX(g.pos[0]) - 3, mapY(g.pos[2]) - 3, 6, 6);
          }

          // Jobs
          for (const j of st.jobs) {
            ctx.fillStyle = j.color;
            ctx.beginPath();
            ctx.arc(mapX(j.x), mapY(j.z), j.active ? 5 : 3.5, 0, Math.PI * 2);
            ctx.fill();
          }

          // Sedan
          ctx.fillStyle = '#b9c4d1';
          ctx.fillRect(mapX(st.carX) - 2.5, mapY(st.carZ) - 2.5, 5, 5);

          // Cops
          ctx.fillStyle = '#3b82f6';
          for (const c of st.cops) {
            ctx.beginPath();
            ctx.arc(mapX(c.x), mapY(c.z), 3.5, 0, Math.PI * 2);
            ctx.fill();
          }

          // Rivals
          ctx.fillStyle = '#ef4444';
          for (const r of st.rivals) {
            ctx.beginPath();
            ctx.arc(mapX(r.x), mapY(r.z), 3, 0, Math.PI * 2);
            ctx.fill();
          }

          // Player directional arrow
          ctx.save();
          ctx.rotate(-st.playerYaw);
          ctx.fillStyle = '#fef3c7';
          ctx.beginPath();
          ctx.moveTo(0, -5);
          ctx.lineTo(3.8, 4.2);
          ctx.lineTo(0, 2);
          ctx.lineTo(-3.8, 4.2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          ctx.restore();

          // Frame border
          ctx.strokeStyle = 'rgba(217, 179, 108, 0.55)';
          ctx.lineWidth = 2;
          ctx.strokeRect(1, 1, w - 2, h - 2);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    const timer = window.setInterval(() => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    }, 90);
    raf = requestAnimationFrame(draw);
    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(raf);
    };
  }, [stateRef]);

  return (
    <canvas
      ref={canvasRef}
      width={126}
      height={126}
      className="block rounded-sm"
      aria-label="District minimap"
    />
  );
};
