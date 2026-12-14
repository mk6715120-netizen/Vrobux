import { useState } from 'react';
import { GameConfig } from '../types';

interface GameCoverArtProps {
  game: GameConfig;
  className?: string;
}

export default function GameCoverArt({ game, className = '' }: GameCoverArtProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (game.thumbnailUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#232527] ${className}`}>
        <img
          src={game.thumbnailUrl}
          alt={game.title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  // Stylized procedural SVG Roblox-blocky game artwork for niche & AI-published games
  return (
    <div
      className={`relative overflow-hidden flex items-end p-3 ${className}`}
      style={{
        background: `linear-gradient(155deg, ${game.skyColor} 0%, ${game.fogColor} 58%, ${game.groundColor} 100%)`,
      }}
    >
      <svg
        viewBox="0 0 240 160"
        className="absolute inset-0 w-full h-full opacity-90"
        aria-hidden="true"
      >
        {/* Distant blocky clouds */}
        <rect x="18" y="18" width="52" height="16" rx="4" fill="rgba(255,255,255,0.45)" />
        <rect x="30" y="10" width="28" height="14" rx="4" fill="rgba(255,255,255,0.55)" />
        <rect x="164" y="24" width="58" height="16" rx="4" fill="rgba(255,255,255,0.4)" />

        {/* 3D Isometric-feel blocky platforms */}
        <rect x="24" y="114" width="64" height="18" rx="3" fill={game.groundColor} stroke="rgba(255,255,255,0.25)" />
        <rect x="92" y="92" width="56" height="16" rx="3" fill={game.accentColor} stroke="rgba(255,255,255,0.35)" />
        <rect x="152" y="68" width="62" height="16" rx="3" fill="#FACC15" stroke="rgba(255,255,255,0.4)" />

        {/* Blocky R6 Character silhouette */}
        <g transform="translate(108, 42)">
          <rect x="4" y="0" width="16" height="15" rx="4" fill="#F5CD30" />
          <circle cx="9" cy="6" r="1.5" fill="#111827" />
          <circle cx="15" cy="6" r="1.5" fill="#111827" />
          <rect x="2" y="16" width="20" height="18" rx="2" fill={game.accentColor} />
          <rect x="-4" y="16" width="5" height="16" rx="2" fill="#F5CD30" />
          <rect x="23" y="16" width="5" height="16" rx="2" fill="#F5CD30" />
          <rect x="3" y="35" width="8" height="14" rx="2" fill="#1E293B" />
          <rect x="13" y="35" width="8" height="14" rx="2" fill="#1E293B" />
        </g>
      </svg>
      <div className="relative z-10 w-full bg-gradient-to-t from-black/75 via-black/35 to-transparent -m-3 p-3 pt-8">
        <span className="text-[11px] font-bold text-white/95 tracking-tight line-clamp-1">
          {game.title}
        </span>
      </div>
    </div>
  );
}
