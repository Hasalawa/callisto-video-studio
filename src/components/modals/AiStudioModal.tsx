import React, { useEffect, useState } from 'react';
import {
  Wand2,
  AlertTriangle,
  Captions,
  Languages,
  AudioWaveform,
  Scissors,
  UserCheck,
  Volume2,
  Mic,
  Sparkles,
  Cpu,
  X,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import {
  HighlightSuggestion,
  SceneCutBoundary,
  SilenceInterval,
} from '../../types/callisto';
import {
  SUBTITLE_READABILITY_CPS_THRESHOLD,
  getSubtitleReadabilityReport,
} from '../../services/aiSubtitleAndVfxService';

export const AiStudioModal: React.FC = () => {
  const aiModalOpen = useWorkspaceStore((s) => s.aiModalOpen);
  const setAiModalOpen = useWorkspaceStore((s) => s.setAiModalOpen);
  const playheadFrame = useWorkspaceStore((s) => s.playheadFrame);
  const setPlayheadFrame = useWorkspaceStore((s) => s.setPlayheadFrame);

  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const project = useProjectStore((s) => s.project);
  const runAiAutoSubtitles = useProjectStore((s) => s.runAiAutoSubtitles);
  const runAiSubtitleTranslation = useProjectStore((s) => s.runAiSubtitleTranslation);
  const exportSequenceSubtitles = useProjectStore((s) => s.exportSequenceSubtitles);
  const importSequenceSubtitles = useProjectStore((s) => s.importSequenceSubtitles);
  const runAiSilenceDetection = useProjectStore((s) => s.runAiSilenceDetection);
  const applyConfirmedSilenceRemoval = useProjectStore(
    (s) => s.applyConfirmedSilenceRemoval
  );
  const runAiSceneDetection = useProjectStore((s) => s.runAiSceneDetection);
  const runAiBackgroundRemoval = useProjectStore((s) => s.runAiBackgroundRemoval);
  const runAiNoiseReduction = useProjectStore((s) => s.runAiNoiseReduction);
  const classifySequenceAudio = useProjectStore((s) => s.classifySequenceAudio);
  const generateAiEditingRecommendations = useProjectStore(
    (s) => s.generateAiEditingRecommendations
  );
  const runAiTextToSpeech = useProjectStore((s) => s.runAiTextToSpeech);
  const runAiHighlightSuggestions = useProjectStore((s) => s.runAiHighlightSuggestions);

  const [providerMode, setProviderMode] = useState<'LocalOfflineEngine' | 'ExternalAdapter'>(
    'LocalOfflineEngine'
  );
  const [cloudUploadConsent, setCloudUploadConsent] = useState(false);
  const [subtitlePreviewText, setSubtitlePreviewText] = useState('');
  const [silenceRemoveConfirmed, setSilenceRemoveConfirmed] = useState(false);
  const [subtitleLang, setSubtitleLang] = useState('en');
  const [translateLang, setTranslateLang] = useState('es');
  const [ttsScript, setTtsScript] = useState(
    'Welcome to Callisto Video Studio professional non-linear editing workstation.'
  );
  const [ttsVoice, setTtsVoice] = useState('Callisto_Studio_Narrator');
  const [silenceIntervals, setSilenceIntervals] = useState<SilenceInterval[]>([]);
  const [sceneCuts, setSceneCuts] = useState<SceneCutBoundary[]>([]);
  const [highlights, setHighlights] = useState<HighlightSuggestion[]>([]);

  const audioClassifications = classifySequenceAudio();
  const aiRecommendations = generateAiEditingRecommendations();
  const subtitleReadability = getSubtitleReadabilityReport(project);

  useEffect(() => {
    if (aiModalOpen) {
      runAiHighlightSuggestions().then(setHighlights);
    }
  }, [aiModalOpen, runAiHighlightSuggestions]);

  if (!aiModalOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs"
      role="dialog"
      aria-label="Callisto AI Studio"
    >
      <div className="bg-callisto-panel border border-callisto-border rounded-lg shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-callisto-surface border-b border-callisto-border flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Wand2 className="w-4 h-4 text-violet-400" />
            <div>
              <h2 className="text-sm font-bold text-white">
                Callisto AI Studio — Modular Offline-First AI Assistant
              </h2>
              <p className="text-[11px] text-callisto-muted">
                Local DSP & neural editing tools with optional external provider adapters
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAiModalOpen(false)}
            className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
            aria-label="Close AI Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* AI Provider Adapter Selector */}
          <div className="p-3 rounded bg-callisto-surface border border-callisto-border flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <Cpu className="w-4 h-4 text-emerald-400" />
              <div>
                <p className="font-semibold text-white">
                  Active Execution Backend:{' '}
                  <span className="text-emerald-300 font-mono">
                    {providerMode === 'LocalOfflineEngine'
                      ? 'Local Offline Engine (Zero Cloud Dependency)'
                      : 'External Configurable Adapter (Whisper / OpenAI Compatible)'}
                  </span>
                </p>
                <p className="text-[10px] text-callisto-muted">
                  All core editing and AI tools run 100% offline without requiring paid cloud APIs.
                </p>
              </div>
            </div>
            <select
              aria-label="AI Provider Mode"
              value={providerMode}
              onChange={(e) =>
                setProviderMode(
                  e.target.value as 'LocalOfflineEngine' | 'ExternalAdapter'
                )
              }
              className="bg-callisto-bg border border-callisto-border rounded px-2.5 py-1 text-white"
            >
              <option value="LocalOfflineEngine">Local Offline Engine (Default)</option>
              <option value="ExternalAdapter">External API Adapter</option>
            </select>
          </div>

          {providerMode === 'ExternalAdapter' && (
            <div className="p-2.5 rounded bg-amber-500/10 border border-amber-500/40 flex items-center justify-between text-[11px]">
              <span className="text-amber-200">
                Privacy Control: External AI providers transmit audio/text over HTTPS. Explicit opt-in consent is required before any data leaves this device.
              </span>
              <label className="flex items-center space-x-1.5 text-amber-300 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  aria-label="Consent to External Cloud Processing"
                  checked={cloudUploadConsent}
                  onChange={(e) => setCloudUploadConsent(e.target.checked)}
                  className="accent-amber-400"
                />
                <span>Allow Data Transmission</span>
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* 1. Speech-to-Text Auto Subtitles & Translation */}
            <div className="p-4 rounded bg-callisto-surface border border-callisto-border space-y-3">
              <div className="flex items-center space-x-2 text-violet-300 font-semibold">
                <Captions className="w-4 h-4" />
                <span>Auto Subtitles & Multi-Language Translation</span>
              </div>

              <div className="flex items-center space-x-2">
                <select
                  aria-label="Subtitle Source Language"
                  value={subtitleLang}
                  onChange={(e) => setSubtitleLang(e.target.value)}
                  className="bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-white"
                >
                  <option value="en">English (en)</option>
                  <option value="es">Spanish (es)</option>
                  <option value="fr">French (fr)</option>
                  <option value="de">German (de)</option>
                </select>
                <button
                  type="button"
                  onClick={() => runAiAutoSubtitles(subtitleLang)}
                  className="flex-1 py-1.5 px-3 rounded bg-violet-600 hover:bg-violet-500 text-white font-semibold"
                >
                  Generate Frame-Aligned Subtitles
                </button>
              </div>

              <div className="flex items-center space-x-2 pt-2 border-t border-callisto-border">
                <Languages className="w-4 h-4 text-cyan-400 shrink-0" />
                <select
                  aria-label="Target Translation Language"
                  value={translateLang}
                  onChange={(e) => setTranslateLang(e.target.value)}
                  className="bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-white"
                >
                  <option value="es">Translate to Spanish (ES)</option>
                  <option value="fr">Translate to French (FR)</option>
                  <option value="de">Translate to German (DE)</option>
                  <option value="ja">Translate to Japanese (JA)</option>
                  <option value="si">Translate to Sinhala (SI)</option>
                </select>
                <button
                  type="button"
                  onClick={() => runAiSubtitleTranslation(translateLang)}
                  className="flex-1 py-1.5 px-3 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-semibold"
                >
                  Translate Subtitles
                </button>
              </div>

              {/* SRT / WebVTT Export & Import */}
              <div className="pt-2 border-t border-callisto-border space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-callisto-muted font-semibold uppercase">
                    SRT / WebVTT Subtitle Interchange
                  </span>
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => setSubtitlePreviewText(exportSequenceSubtitles('srt'))}
                      className="px-2 py-0.5 rounded bg-callisto-elevated hover:bg-violet-600 text-[10px] text-white"
                    >
                      Export SRT
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubtitlePreviewText(exportSequenceSubtitles('vtt'))}
                      className="px-2 py-0.5 rounded bg-callisto-elevated hover:bg-violet-600 text-[10px] text-white"
                    >
                      Export VTT
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (subtitlePreviewText.trim()) {
                          importSequenceSubtitles(subtitlePreviewText, subtitleLang);
                        }
                      }}
                      className="px-2 py-0.5 rounded bg-emerald-600/40 hover:bg-emerald-600 text-[10px] text-white"
                    >
                      Import SRT/VTT
                    </button>
                  </div>
                </div>
                {subtitlePreviewText && (
                  <textarea
                    aria-label="SRT or VTT Subtitle Payload"
                    rows={3}
                    value={subtitlePreviewText}
                    onChange={(e) => setSubtitlePreviewText(e.target.value)}
                    className="w-full bg-callisto-bg border border-callisto-border rounded p-1.5 font-mono text-[10px] text-slate-200"
                  />
                )}
              </div>

              {/* Subtitle readability: CPS warning badge */}
              {subtitleReadability.length > 0 && (
                <div className="pt-2 border-t border-callisto-border space-y-1.5">
                  <span className="text-[10px] text-callisto-muted font-semibold uppercase">
                    Subtitle Readability — Characters Per Second
                  </span>
                  {subtitleReadability.map((entry) => (
                    <div
                      key={entry.clip_id}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="text-callisto-muted truncate">
                        {entry.text}
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-slate-200">
                          {entry.cps.toFixed(1)} CPS
                        </span>
                        {entry.exceeds_threshold && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold"
                            title={`Above the ${SUBTITLE_READABILITY_CPS_THRESHOLD} CPS broadcast readability threshold — split or shorten this caption`}
                          >
                            <AlertTriangle className="w-3 h-3" />
                            Too fast to read
                          </span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 2. Local Text-to-Speech (TTS) Voiceover Generator */}
            <div className="p-4 rounded bg-callisto-surface border border-callisto-border space-y-3">
              <div className="flex items-center space-x-2 text-emerald-400 font-semibold">
                <Mic className="w-4 h-4" />
                <span>Local Text-to-Speech (48 kHz WAV Synthesis)</span>
              </div>

              <input
                type="text"
                aria-label="Text to Speech Script"
                value={ttsScript}
                onChange={(e) => setTtsScript(e.target.value)}
                className="w-full bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-white"
              />

              <div className="flex items-center space-x-2">
                <select
                  aria-label="TTS Voice Profile"
                  value={ttsVoice}
                  onChange={(e) => setTtsVoice(e.target.value)}
                  className="bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-white"
                >
                  <option value="Callisto_Studio_Narrator">Studio Narrator (Neutral)</option>
                  <option value="Callisto_Cinema_Deep">Cinema Trailer (Deep)</option>
                  <option value="Callisto_Broadcast_Anchor">Broadcast Anchor (Bright)</option>
                </select>
                <button
                  type="button"
                  onClick={() => runAiTextToSpeech(ttsScript, ttsVoice, playheadFrame)}
                  className="flex-1 py-1.5 px-3 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                >
                  Synthesize & Add to Timeline
                </button>
              </div>
            </div>

            {/* 3. Silence Detection, Scene Detection & Clip Enhancement */}
            <div className="p-4 rounded bg-callisto-surface border border-callisto-border space-y-3">
              <div className="flex items-center space-x-2 text-amber-300 font-semibold">
                <Scissors className="w-4 h-4" />
                <span>Scene Cut Detection, Silence Scan & Clip Isolation</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const intervals = await runAiSilenceDetection(0.15, 10);
                    setSilenceIntervals(intervals);
                  }}
                  className="py-1.5 px-2.5 rounded bg-callisto-elevated hover:bg-callisto-border text-white flex items-center justify-center gap-1.5"
                >
                  <AudioWaveform className="w-3.5 h-3.5 text-amber-400" />
                  <span>Detect Dead-Air Silence</span>
                </button>

                <button
                  type="button"
                  disabled={!selectedClipId}
                  onClick={async () => {
                    const cuts = await runAiSceneDetection(true);
                    setSceneCuts(cuts);
                  }}
                  className="py-1.5 px-2.5 rounded bg-callisto-elevated hover:bg-callisto-border text-white flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <Scissors className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Detect Scenes & Split</span>
                </button>

                <button
                  type="button"
                  disabled={!selectedClipId}
                  onClick={() => runAiBackgroundRemoval()}
                  className="py-1.5 px-2.5 rounded bg-callisto-elevated hover:bg-callisto-border text-white flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <UserCheck className="w-3.5 h-3.5 text-violet-400" />
                  <span>AI Background Removal</span>
                </button>

                <button
                  type="button"
                  disabled={!selectedClipId}
                  onClick={() => runAiNoiseReduction()}
                  className="py-1.5 px-2.5 rounded bg-callisto-elevated hover:bg-callisto-border text-white flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>AI Neural Denoise</span>
                </button>
              </div>

              {/* Detected Silence & Scene Results */}
              {silenceIntervals.length > 0 && (
                <div className="p-2 rounded bg-callisto-bg border border-callisto-border space-y-1.5 font-mono text-[10px]">
                  <div className="flex items-center justify-between">
                    <p className="text-amber-300 font-semibold">
                      Detected Silence Intervals ({silenceIntervals.length}):
                    </p>
                    <label className="flex items-center space-x-1 text-amber-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={silenceRemoveConfirmed}
                        onChange={(e) => setSilenceRemoveConfirmed(e.target.checked)}
                        className="accent-amber-400"
                      />
                      <span>Confirm Cut</span>
                    </label>
                  </div>
                  {silenceIntervals.map((si, idx) => (
                    <div key={idx} className="flex justify-between text-callisto-muted">
                      <span>
                        {si.start_frame}f .. {si.end_frame}f ({si.duration_frames}f)
                      </span>
                      <span>Amp: {si.average_amplitude.toFixed(3)}</span>
                    </div>
                  ))}
                  <button
                    type="button"
                    disabled={!silenceRemoveConfirmed}
                    onClick={() =>
                      applyConfirmedSilenceRemoval(silenceIntervals, silenceRemoveConfirmed)
                    }
                    className="w-full py-1 rounded bg-amber-600/30 hover:bg-amber-600 text-amber-200 hover:text-white disabled:opacity-40"
                  >
                    Remove Confirmed Silence Intervals (Reversible)
                  </button>
                </div>
              )}

              {audioClassifications.length > 0 && (
                <div className="p-2 rounded bg-callisto-bg border border-callisto-border space-y-1 text-[10px]">
                  <p className="text-emerald-300 font-semibold">
                    Audio Intelligence Classification ({audioClassifications.length} clips):
                  </p>
                  {audioClassifications.slice(0, 2).map((ac) => (
                    <div key={ac.clip_id} className="flex justify-between text-callisto-muted">
                      <span className="truncate">{ac.clip_name}</span>
                      <span className="font-mono text-emerald-300">{ac.classification}</span>
                    </div>
                  ))}
                </div>
              )}

              {sceneCuts.length > 0 && (
                <div className="p-2 rounded bg-callisto-bg border border-callisto-border space-y-1 font-mono text-[10px]">
                  <p className="text-cyan-300 font-semibold">
                    Scene Boundaries Split ({sceneCuts.length}):
                  </p>
                  {sceneCuts.map((sc, idx) => (
                    <div key={idx} className="flex justify-between text-callisto-muted">
                      <span>Frame @{sc.frame}f</span>
                      <span>Conf: {Math.round(sc.confidence * 100)}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 4. Smart Highlight Extraction & AI-Assisted Editing Suggestions */}
            <div className="p-4 rounded bg-callisto-surface border border-callisto-border space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 text-callisto-accent font-semibold">
                  <Sparkles className="w-4 h-4" />
                  <span>AI Smart Highlight Extraction ({highlights.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => runAiHighlightSuggestions().then(setHighlights)}
                  className="text-[10px] px-2 py-0.5 rounded bg-callisto-elevated text-callisto-muted hover:text-white"
                >
                  Refresh
                </button>
              </div>

              <div className="space-y-2 max-h-40 overflow-y-auto">
                {highlights.map((hl) => (
                  <div
                    key={hl.id}
                    className="p-2.5 rounded bg-callisto-bg border border-callisto-border flex items-center justify-between"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold text-white truncate">{hl.clip_name}</p>
                      <p className="text-[10px] text-callisto-muted truncate">{hl.summary}</p>
                    </div>
                    <div className="flex items-center space-x-2 shrink-0">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px]">
                        {Math.round(hl.score * 100)}% Match
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPlayheadFrame(hl.start_frame);
                          setAiModalOpen(false);
                        }}
                        className="px-2 py-1 rounded bg-callisto-accent text-white font-medium"
                      >
                        Jump
                      </button>
                    </div>
                  </div>
                ))}

                {aiRecommendations.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-2 rounded bg-callisto-bg border border-violet-500/30 flex items-center justify-between text-[10px]"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold text-violet-300 truncate">
                        [{rec.category}] {rec.title}
                      </p>
                      <p className="text-callisto-muted truncate">{rec.rationale}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPlayheadFrame(rec.suggested_start_frame);
                        setAiModalOpen(false);
                      }}
                      className="px-2 py-0.5 rounded bg-violet-600 text-white shrink-0"
                    >
                      Review
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
