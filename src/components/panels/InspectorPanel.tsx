import React, { useState } from 'react';
import {
  Move,
  Sparkles,
  Palette,
  Volume2,
  Type,
  RotateCcw,
  Layers,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import {
  Clip,
  evaluateClipAtTimelineFrame,
  InspectorTab,
} from '../../types/callisto';
import { TransformInspectorTab } from './inspector/TransformInspectorTab';
import { ColorInspectorTab } from './inspector/ColorInspectorTab';
import { EffectsInspectorTab } from './inspector/EffectsInspectorTab';
import { VfxInspectorTab } from './inspector/VfxInspectorTab';
import { AudioInspectorTab } from './inspector/AudioInspectorTab';
import { TextInspectorTab } from './inspector/TextInspectorTab';

export const InspectorPanel: React.FC = () => {
  const [keyframeInterp, setKeyframeInterp] = useState<
    'Bezier' | 'Linear' | 'EaseIn' | 'EaseOut' | 'Hold'
  >('Bezier');

  const project = useProjectStore((s) => s.project);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const updateSelectedClip = useProjectStore((s) => s.updateSelectedClip);
  const addEffectToSelectedClip = useProjectStore((s) => s.addEffectToSelectedClip);
  const updateEffectIntensityOnSelectedClip = useProjectStore(
    (s) => s.updateEffectIntensityOnSelectedClip
  );
  const toggleEffectOnSelectedClip = useProjectStore((s) => s.toggleEffectOnSelectedClip);
  const reorderEffectOnSelectedClip = useProjectStore(
    (s) => s.reorderEffectOnSelectedClip
  );
  const removeEffectFromSelectedClip = useProjectStore(
    (s) => s.removeEffectFromSelectedClip
  );
  const upsertKeyframeOnSelectedClip = useProjectStore(
    (s) => s.upsertKeyframeOnSelectedClip
  );
  const removeKeyframeFromSelectedClip = useProjectStore(
    (s) => s.removeKeyframeFromSelectedClip
  );
  const setTransitionOnSelectedClip = useProjectStore(
    (s) => s.setTransitionOnSelectedClip
  );
  const addMaskToSelectedClip = useProjectStore((s) => s.addMaskToSelectedClip);
  const updateMaskOnSelectedClip = useProjectStore((s) => s.updateMaskOnSelectedClip);
  const removeMaskFromSelectedClip = useProjectStore(
    (s) => s.removeMaskFromSelectedClip
  );
  const setChromaKeyOnSelectedClip = useProjectStore((s) => s.setChromaKeyOnSelectedClip);
  const addSpeedRampPointOnSelectedClip = useProjectStore(
    (s) => s.addSpeedRampPointOnSelectedClip
  );
  const removeSpeedRampPointFromSelectedClip = useProjectStore(
    (s) => s.removeSpeedRampPointFromSelectedClip
  );
  const setMotionShapeOnSelectedClip = useProjectStore(
    (s) => s.setMotionShapeOnSelectedClip
  );
  const setBlendModeOnSelectedClip = useProjectStore(
    (s) => s.setBlendModeOnSelectedClip
  );
  const applyPipPresetOnSelectedClip = useProjectStore(
    (s) => s.applyPipPresetOnSelectedClip
  );
  const runMotionTrackerOnSelectedClip = useProjectStore(
    (s) => s.runMotionTrackerOnSelectedClip
  );
  const applyMotionTrackToTransform = useProjectStore(
    (s) => s.applyMotionTrackToTransform
  );

  const inspectorTab = useWorkspaceStore((s) => s.inspectorTab);
  const setInspectorTab = useWorkspaceStore((s) => s.setInspectorTab);
  const playheadFrame = useWorkspaceStore((s) => s.playheadFrame);

  const activeSequence =
    project.sequences.find((s) => s.id === project.active_sequence_id) ??
    project.sequences[0];
  const selectedClip: Clip | null =
    activeSequence?.tracks
      .flatMap((t) => t.clips)
      .find((c) => c.id === selectedClipId) ?? null;

  const evaluatedNow = selectedClip
    ? evaluateClipAtTimelineFrame(selectedClip, playheadFrame)
    : null;

  const tabs: { id: InspectorTab; label: string; icon: React.ReactNode }[] = [
    { id: 'transform', label: 'Transform', icon: <Move className="w-3.5 h-3.5" /> },
    { id: 'color', label: 'Color', icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'effects', label: 'FX / Trans', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'vfx', label: 'VFX / Mask', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'audio', label: 'Audio', icon: <Volume2 className="w-3.5 h-3.5" /> },
    { id: 'text', label: 'Text / GFX', icon: <Type className="w-3.5 h-3.5" /> },
  ];

  const handleAddKeyframe = (property: string, value: number) => {
    if (!selectedClip) return;
    const relativeFrame = Math.max(
      0,
      Math.min(
        selectedClip.duration_frames,
        playheadFrame - selectedClip.start_frame
      )
    );
    upsertKeyframeOnSelectedClip(property, relativeFrame, value, keyframeInterp);
  };

  return (
    <aside className="h-full bg-callisto-panel border-l border-callisto-border flex flex-col text-xs select-none">
      {/* Header Tabs */}
      <div className="p-2 bg-callisto-surface border-b border-callisto-border">
        <div className="grid grid-cols-6 gap-1 bg-callisto-bg p-1 rounded border border-callisto-border">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setInspectorTab(tab.id)}
              className={`py-1.5 rounded flex flex-col items-center justify-center gap-0.5 transition-colors ${
                inspectorTab === tab.id
                  ? 'bg-callisto-accent text-white'
                  : 'text-callisto-muted hover:text-white'
              }`}
            >
              {tab.icon}
              <span className="text-[10px] font-medium">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      {!selectedClip ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-callisto-muted">
          <Move className="w-8 h-8 mb-2 text-callisto-accent/50" />
          <p className="font-medium text-callisto-text mb-1">No Clip Selected</p>
          <p className="text-[11px]">
            Select any Video, Audio, or Text clip on the timeline to inspect and keyframe its non-destructive properties.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Selected Clip Summary Header */}
          <div className="p-2.5 rounded bg-callisto-surface border border-callisto-border flex items-center justify-between">
            <div className="min-w-0">
              <p className="font-semibold text-callisto-text truncate">
                {selectedClip.name}
              </p>
              <p className="text-[10px] font-mono text-callisto-muted">
                Start: {selectedClip.start_frame}f · Dur: {selectedClip.duration_frames}f
                {evaluatedNow ? ` · Local: ${evaluatedNow.local_frame}f` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                updateSelectedClip((c) => ({
                  ...c,
                  transform: {
                    position_x: 0,
                    position_y: 0,
                    scale_x: 100,
                    scale_y: 100,
                    rotation_deg: 0,
                    anchor_x: 0.5,
                    anchor_y: 0.5,
                    opacity: 100,
                  },
                  crop: { top: 0, bottom: 0, left: 0, right: 0 },
                  speed: 1.0,
                  reverse: false,
                  freeze_frame: null,
                }))
              }
              title="Reset Clip Transform & Time"
              className="p-1.5 rounded bg-callisto-elevated hover:bg-callisto-border text-callisto-muted hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {inspectorTab === 'transform' && (
            <TransformInspectorTab
              selectedClip={selectedClip}
              evaluatedNow={evaluatedNow}
              playheadFrame={playheadFrame}
              keyframeInterp={keyframeInterp}
              onSetKeyframeInterp={setKeyframeInterp}
              onAddKeyframe={handleAddKeyframe}
              onRemoveKeyframe={removeKeyframeFromSelectedClip}
              onUpdateClip={updateSelectedClip}
            />
          )}

          {inspectorTab === 'color' && (
            <ColorInspectorTab
              selectedClip={selectedClip}
              onAddKeyframe={handleAddKeyframe}
              onUpdateClip={updateSelectedClip}
            />
          )}

          {inspectorTab === 'effects' && (
            <EffectsInspectorTab
              selectedClip={selectedClip}
              onAddEffect={addEffectToSelectedClip}
              onUpdateEffectIntensity={updateEffectIntensityOnSelectedClip}
              onToggleEffect={toggleEffectOnSelectedClip}
              onReorderEffect={reorderEffectOnSelectedClip}
              onRemoveEffect={removeEffectFromSelectedClip}
              onSetTransition={setTransitionOnSelectedClip}
              onAddKeyframe={handleAddKeyframe}
            />
          )}

          {inspectorTab === 'vfx' && (
            <VfxInspectorTab
              selectedClip={selectedClip}
              evaluatedNow={evaluatedNow}
              playheadFrame={playheadFrame}
              onSetBlendMode={setBlendModeOnSelectedClip}
              onApplyPipPreset={applyPipPresetOnSelectedClip}
              onAddMask={addMaskToSelectedClip}
              onUpdateMask={updateMaskOnSelectedClip}
              onRemoveMask={removeMaskFromSelectedClip}
              onSetChromaKey={setChromaKeyOnSelectedClip}
              onAddSpeedRampPoint={addSpeedRampPointOnSelectedClip}
              onRemoveSpeedRampPoint={removeSpeedRampPointFromSelectedClip}
              onRunMotionTracker={runMotionTrackerOnSelectedClip}
              onApplyMotionTrackToTransform={applyMotionTrackToTransform}
              onAddKeyframe={handleAddKeyframe}
            />
          )}

          {inspectorTab === 'audio' && (
            <AudioInspectorTab
              selectedClip={selectedClip}
              activeSequence={activeSequence}
              playheadFrame={playheadFrame}
              onAddKeyframe={handleAddKeyframe}
              onUpdateClip={updateSelectedClip}
            />
          )}

          {inspectorTab === 'text' && (
            <TextInspectorTab
              selectedClip={selectedClip}
              onUpdateClip={updateSelectedClip}
              onSetMotionShape={setMotionShapeOnSelectedClip}
            />
          )}
        </div>
      )}
    </aside>
  );
};
