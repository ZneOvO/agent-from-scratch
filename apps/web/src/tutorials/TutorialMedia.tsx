import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { TutorialMedia as Media } from './schema';

export interface TutorialMediaEvent { type: 'play-request' | 'playing' | 'paused' | 'time' | 'error' | 'frame'; currentTime?: number; frame?: number; message?: string }
interface MediaProps { media: Media; active: boolean; reducedMotion: boolean; onReady(): void; onEvent?(event: TutorialMediaEvent): void }
/** The player keys this only by page identity, never by playhead or background business state. */
export function TutorialMedia(props: MediaProps) {
  const { media, active, reducedMotion } = props;
  const [paused, setPaused] = useState(false), [manualMotion, setManualMotion] = useState(false), [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null), [ready, setReady] = useState(false), [playing, setPlaying] = useState(false);
  const [frame, setFrame] = useState(0), [imageReady, setImageReady] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(16 / 9);
  const video = useRef<HTMLVideoElement>(null), callbacks = useRef(props);
  callbacks.current = props;
  const moving = active && !paused && (!reducedMotion || manualMotion) && !error;
  // A new preference takes effect even if an earlier replay granted a one-session override.
  useEffect(() => { setManualMotion(false); }, [reducedMotion]);
  function fail(message: string) { setError(message); setReady(true); callbacks.current.onEvent?.({ type: 'error', message }); }
  useEffect(() => { if (ready) callbacks.current.onReady(); }, [ready]);
  useEffect(() => {
    if (ready || !active) return;
    const timeout = setTimeout(() => { setError('媒体暂时无法载入，请按下方步骤阅读或重试。'); setReady(true); }, 8000);
    return () => clearTimeout(timeout);
  }, [ready, active, attempt]);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    let cancelled = false;
    element.muted = true; element.defaultMuted = true; element.volume = 0;
    if (moving) {
      callbacks.current.onEvent?.({ type: 'play-request', currentTime: element.currentTime });
      void element.play().catch(() => {
        if (!cancelled) { setError('自动演示未能播放。可按下方步骤阅读，或重试演示。'); setReady(true); callbacks.current.onEvent?.({ type: 'error', message: 'play() rejected' }); }
      });
    } else element.pause();
    return () => { cancelled = true; element.pause(); };
  }, [moving, attempt]);
  useEffect(() => {
    const element = video.current;
    return () => { if (element) { element.pause(); element.removeAttribute('src'); element.load(); } };
  }, []);
  useEffect(() => {
    if (media.kind !== 'motion' || !moving || !imageReady) return;
    const timer = setTimeout(() => {
      const next = (frame + 1) % media.frames.length;
      setImageReady(false); setFrame(next); callbacks.current.onEvent?.({ type: 'frame', frame: next });
    }, media.frames[frame]!.durationMs);
    return () => clearTimeout(timer);
  }, [media, moving, imageReady, frame, attempt]);
  function replay() {
    setError(null); setPaused(false); setManualMotion(true); setFrame(0); setImageReady(false); setAttempt(value => value + 1);
    if (video.current) { video.current.currentTime = 0; if (error) video.current.load(); }
  }
  function imageLoaded(element: HTMLImageElement) {
    if (element.naturalWidth && element.naturalHeight) setAspectRatio(element.naturalWidth / element.naturalHeight);
    setReady(true); setImageReady(true);
  }
  const mediaStyle: CSSProperties & { '--tutorial-media-ratio': number } = { '--tutorial-media-ratio': aspectRatio };
  const staticMotion = reducedMotion && !manualMotion;
  const motionFrame = media.kind === 'motion' ? media.frames[frame]! : null;
  return <div className="tutorial-media" style={mediaStyle} data-media-kind={media.kind} data-media-state={error ? 'error' : !active ? 'inactive' : media.kind === 'video' ? playing ? 'playing' : 'paused' : moving ? 'playing' : 'paused'}>
    <div className="tutorial-media-stage">
      {media.kind === 'video' && <video ref={video} src={media.src} poster={media.poster} autoPlay={moving} muted loop playsInline preload="auto" aria-label={media.alt}
        onLoadedMetadata={event => { const element = event.currentTarget; if (element.videoWidth && element.videoHeight) setAspectRatio(element.videoWidth / element.videoHeight); }}
        onLoadedData={() => setReady(true)} onError={() => fail('视频无法载入或格式不受支持。下方保留完整操作步骤。')}
        onPlaying={() => { setPlaying(true); setReady(true); callbacks.current.onEvent?.({ type: 'playing', currentTime: video.current?.currentTime ?? 0 }); }}
        onPause={() => { setPlaying(false); callbacks.current.onEvent?.({ type: 'paused', currentTime: video.current?.currentTime ?? 0 }); }}
        onTimeUpdate={() => callbacks.current.onEvent?.({ type: 'time', currentTime: video.current?.currentTime ?? 0 })} />}
      {media.kind === 'illustration' && <img key={attempt} src={media.src} alt={media.alt} onLoad={event => imageLoaded(event.currentTarget)} onError={() => fail('图解无法载入。下方保留完整操作步骤。')} />}
      {media.kind === 'motion' && <img key={attempt} src={staticMotion ? media.poster : motionFrame!.src} alt={staticMotion ? media.alt : motionFrame!.alt} onLoad={event => imageLoaded(event.currentTarget)} onError={() => fail('动态图解无法载入。下方保留完整操作步骤。')} />}
      {error && <section className="tutorial-media-fallback" role="status"><strong>{error}</strong><ol>{media.fallbackSteps.map((step, index) => <li key={index}>{step}</li>)}</ol><button onClick={replay}>重试媒体</button></section>}
    </div>
    {/* An illustration's alt text only repeats what the picture shows, so it stays off screen. */}
    {media.kind !== 'illustration' && <div className="tutorial-media-caption"><span>{media.kind === 'motion' && !staticMotion ? `${frame + 1} / ${media.frames.length} · ${motionFrame!.caption}` : media.alt}</span><div className="tutorial-media-controls"><button onClick={() => { if (paused || staticMotion) { setPaused(false); setManualMotion(true); } else setPaused(true); }} disabled={Boolean(error)}>{paused || staticMotion ? '继续演示' : '暂停演示'}</button><button onClick={replay}>重播</button></div></div>}
  </div>;
}
