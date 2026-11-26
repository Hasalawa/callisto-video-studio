import React, { useMemo } from 'react';
import { Flag } from 'lucide-react';
import { FrameRate, TimelineMarker, framesToTimecode } from '../../../types/callisto';

interface TimelineRulerProps {
  totalFrames: number;
  timelineZoom: number;
  frameRate: FrameRate;
  markers: TimelineMarker[];
  visibleStartFrame: number;
  visibleEndFrame: number;
  onScrub: (e: React.MouseEvent<HTMLDivElement>) => void;
  onJumpToFrame: (frame: number) => void;
}

export const TimelineRuler: React.FC<TimelineRulerProps> = ({
  totalFrames,
  timelineZoom,
  frameRate,
  markers,
  visibleStartFrame,
  visibleEndFrame,
  onScrub,
  onJumpToFrame,
}) => {
  const fpsBase = Math.max(1, Math.round(frameRate.num / frameRate.den));
  const tickStepFrames = timelineZoom < 1.2 ? fpsBase * 5 : fpsBase * 2;

  // Virtualized ticks: only render ticks within the visible horizontal frame window + overscan
  const visibleTicks = useMemo(() => {
    const startTick = Math.max(
      0,
      Math.floor(visibleStartFrame / tickStepFrames) * tickStepFrames
    );
    const endTick = Math.min(
      totalFrames,
      Math.ceil(visibleEndFrame / tickStepFrames) * tickStepFrames
    );
    const list: number[] = [];
    for (let f = startTick; f <= endTick; f += tickStepFrames) {
      list.push(f);
    }
    return list;
  }, [totalFrames, tickStepFrames, visibleStartFrame, visibleEndFrame]);

  return (
    <div
      onClick={onScrub}
      data-testid="timeline-ruler"
      className="h-7 bg-callisto-bg border-b border-callisto-border relative cursor-pointer sticky top-0 z-20"
    >
      {visibleTicks.map((tickFrame) => (
        <div
          key={tickFrame}
          style={{ left: `${tickFrame * timelineZoom}px` }}
          className="absolute top-0 bottom-0 border-l border-callisto-border/70 pl-1 flex items-center text-[10px] font-mono text-callisto-muted pointer-events-none"
        >
          {framesToTimecode(tickFrame, frameRate)}
        </div>
      ))}

      {markers.map((marker) => (
        <div
          key={marker.id}
          style={{ left: `${marker.frame * timelineZoom}px` }}
          onClick={(e) => {
            e.stopPropagation();
            onJumpToFrame(marker.frame);
          }}
          title={`${marker.label} (${marker.frame}f)`}
          data-testid={`timeline-marker-${marker.id}`}
          className="absolute top-0.5 flex items-center gap-0.5 px-1 py-0.2 rounded bg-amber-500/25 border border-amber-400 text-amber-300 text-[9px] font-mono z-30"
        >
          <Flag className="w-2.5 h-2.5 fill-amber-400" />
          <span>{marker.label}</span>
        </div>
      ))}
    </div>
  );
};
