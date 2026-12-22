import { useEffect, useRef, useState } from 'react';
import { renderBackCard, renderFrontCard, type CardRenderInput } from '../services/cardRenderer';
import { CARD_HEIGHT, CARD_WIDTH } from '../lib/defaults';

interface KtaCanvasPreviewProps {
  side: 'front' | 'back' | 'both';
  input: CardRenderInput;
  className?: string;
}

export function KtaCanvasPreview({ side, input, className = '' }: KtaCanvasPreviewProps) {
  const frontRef = useRef<HTMLCanvasElement | null>(null);
  const backRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(false);

  const renderKey = JSON.stringify({
    member: input.member,
    photoOverride: input.photoOverrideDataUrl ? input.photoOverrideDataUrl.slice(0, 64) + input.photoOverrideDataUrl.length : '',
    design: input.design,
    orgName: input.appSettings.organizationName,
    orgFullName: input.appSettings.organizationFullName,
    termsLines: input.appSettings.termsLines,
    secretariatLines: input.appSettings.secretariatLines,
    side,
  });

  useEffect(() => {
    let active = true;
    const run = async () => {
      setRendering(true);
      try {
        if ((side === 'front' || side === 'both') && frontRef.current) {
          await renderFrontCard(frontRef.current, input, 1);
        }
        if ((side === 'back' || side === 'both') && backRef.current) {
          await renderBackCard(backRef.current, input, 1);
        }
      } finally {
        if (active) setRendering(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderKey]);

  const aspectStyle = { aspectRatio: `${CARD_WIDTH} / ${CARD_HEIGHT}` };

  return (
    <div className={`relative ${className}`}>
      {side === 'both' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-neutral-400">Tampak Depan</span>
            <canvas
              ref={frontRef}
              style={aspectStyle}
              className={`w-full h-auto rounded-md border border-neutral-800 bg-neutral-950 transition-opacity ${rendering ? 'opacity-80' : 'opacity-100'}`}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-neutral-400">Tampak Belakang</span>
            <canvas
              ref={backRef}
              style={aspectStyle}
              className={`w-full h-auto rounded-md border border-neutral-800 bg-white transition-opacity ${rendering ? 'opacity-80' : 'opacity-100'}`}
            />
          </div>
        </div>
      ) : side === 'front' ? (
        <canvas
          ref={frontRef}
          style={aspectStyle}
          className={`w-full h-auto rounded-md border border-neutral-800 bg-neutral-950 transition-opacity ${rendering ? 'opacity-80' : 'opacity-100'}`}
        />
      ) : (
        <canvas
          ref={backRef}
          style={aspectStyle}
          className={`w-full h-auto rounded-md border border-neutral-800 bg-white transition-opacity ${rendering ? 'opacity-80' : 'opacity-100'}`}
        />
      )}
    </div>
  );
}
