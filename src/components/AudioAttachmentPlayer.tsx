import React, { useEffect, useId, useRef, useState } from 'react';
import { Pause, Play, Volume2 } from 'lucide-react';

interface AudioAttachmentPlayerProps {
  src: string;
  title: string;
  autoPlayOnLoad?: boolean;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainder}`;
}

export const AudioAttachmentPlayer: React.FC<AudioAttachmentPlayerProps> = ({
  src,
  title,
  autoPlayOnLoad = false,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const seekId = useId();
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [needsUserGesture, setNeedsUserGesture] = useState(false);
  const [hasPlaybackError, setHasPlaybackError] = useState(false);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setNeedsUserGesture(false);
    setHasPlaybackError(false);

    if (!autoPlayOnLoad) return;
    const audio = audioRef.current;
    if (!audio) return;

    const playback = audio.play();
    if (playback) {
      void playback
        .then(() => setIsPlaying(true))
        .catch(() => setNeedsUserGesture(true));
    }
  }, [src, autoPlayOnLoad]);

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    setHasPlaybackError(false);
    if (audio.paused) {
      if (audio.ended || (audio.duration > 0 && audio.currentTime >= audio.duration)) {
        audio.currentTime = 0;
      }
      try {
        await audio.play();
        setNeedsUserGesture(false);
        setIsPlaying(true);
      } catch {
        setHasPlaybackError(true);
        setIsPlaying(false);
      }
      return;
    }

    audio.pause();
    setIsPlaying(false);
  };

  const handleSeek = (event: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    const nextTime = Number(event.target.value);
    if (!audio || !Number.isFinite(nextTime)) return;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  return (
    <div className="audio-player flex items-center gap-3 rounded-2xl p-3 sm:p-4 shadow-lg">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        aria-label={`Audio attachment: ${title}`}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
        onDurationChange={(event) => setDuration(event.currentTarget.duration || 0)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onError={() => {
          setHasPlaybackError(true);
          setIsPlaying(false);
        }}
        className="sr-only"
      />
      <button
        type="button"
        onClick={() => void togglePlayback()}
        aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-400 text-slate-950 shadow-md transition-transform hover:scale-105 active:scale-95"
      >
        {isPlaying ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
      </button>

      <div className="min-w-0 flex-1">
        <div className="mb-2 flex items-center gap-2">
          <Volume2 className="h-4 w-4 shrink-0 opacity-75" aria-hidden="true" />
          <p className="truncate text-sm font-semibold" title={title}>{title}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-9 shrink-0 text-right font-mono text-[11px] tabular-nums opacity-75">
            {formatTime(currentTime)}
          </span>
          <label className="sr-only" htmlFor={seekId}>Seek audio</label>
          <input
            id={seekId}
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(currentTime, duration || 0)}
            onChange={handleSeek}
            disabled={!duration}
            className="h-2 min-w-0 flex-1 cursor-pointer disabled:cursor-default"
          />
          <span className="w-9 shrink-0 font-mono text-[11px] tabular-nums opacity-75">
            {formatTime(duration)}
          </span>
        </div>
        {hasPlaybackError ? (
          <p role="status" className="mt-1 text-xs font-medium">This audio format could not be played here.</p>
        ) : needsUserGesture ? (
          <p role="status" className="mt-1 text-xs opacity-75">Autoplay was blocked. Tap play to listen.</p>
        ) : null}
      </div>
    </div>
  );
};
