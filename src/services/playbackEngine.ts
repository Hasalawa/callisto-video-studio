import { FrameRate } from '../types/callisto';

/**
 * Separated Playback Synchronization Engine.
 *
 * Computes deterministic integer frame positions from wall-clock elapsed time and
 * rational `FrameRate { num, den }` without floating-point accumulation drift.
 * Decouples transport clock calculation from React component rendering and timeline editing state.
 */
export class PlaybackSyncController {
  private anchorWallTimeMs = 0;
  private anchorFrame = 0;

  public startAt(currentFrame: number, nowMs: number = performance.now()): void {
    this.anchorFrame = Math.max(0, Math.round(currentFrame));
    this.anchorWallTimeMs = nowMs;
  }

  /**
   * Computes the exact integer frame at `nowMs` given `rate` (`num / den`),
   * wrapping or clamping at `totalFrames`.
   */
  public computeFrameAt(
    nowMs: number,
    rate: FrameRate,
    totalFrames: number,
    loop = true
  ): number {
    const elapsedMs = Math.max(0, nowMs - this.anchorWallTimeMs);
    const num = Math.max(1, rate.num);
    const den = Math.max(1, rate.den);

    // Exact rational frame advancement: elapsedSeconds * (num / den) = (elapsedMs * num) / (1000 * den)
    const advancedFrames = Math.floor((elapsedMs * num) / (1000 * den));
    const candidate = this.anchorFrame + advancedFrames;
    const maxFrame = Math.max(1, totalFrames);

    if (candidate >= maxFrame) {
      if (loop) {
        this.anchorFrame = 0;
        this.anchorWallTimeMs = nowMs;
        return 0;
      }
      return maxFrame;
    }

    return candidate;
  }
}

export const globalPlaybackSync = new PlaybackSyncController();
