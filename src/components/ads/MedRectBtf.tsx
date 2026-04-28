import { useEffect } from 'react';

interface MedRectBtfProps {
  /** Slot number for unique ids when multiple instances (default 1) */
  slot?: number;
}

/**
 * Playwire Medium Rectangle Below the Fold (BTF) ad unit.
 * Mobile and Desktop/Tablet variants - RAMP shows the appropriate one.
 */
export function MedRectBtf({ slot = 1 }: MedRectBtfProps) {
  const mobiId = `pwMobiMedRectBtf${slot}`;
  const deskId = `pwDeskMedRectBtf${slot}`;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.ramp?.que) return;
    window.ramp.que.push(() => {
      window.ramp?.addTag?.(mobiId);
    });
    window.ramp.que.push(() => {
      window.ramp?.addTag?.(deskId);
    });
  }, [mobiId, deskId]);

  return (
    <div className="my-6 min-h-[250px]">
      {/* [Mobile] Medium Rectangle - Below the Fold (BTF) */}
      <div data-pw-mobi="med_rect_btf" id={mobiId} />
      {/* [Desktop/Tablet] Medium Rectangle - Below the Fold (BTF) */}
      <div data-pw-desk="med_rect_btf" id={deskId} />
    </div>
  );
}
