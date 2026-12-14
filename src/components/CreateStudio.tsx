import { useState } from 'react';
import { Hammer, Play, Plus, RefreshCw, Sparkles, Upload } from 'lucide-react';
import { GameCategory, GameConfig, WorldTheme } from '../types';
import { apiUrl } from '../utils/api';

interface CreateStudioProps {
  username: string;
  onPublishGame: (game: GameConfig) => void;
  onTestPlayGame: (game: GameConfig) => void;
}

const THEME_PRESETS: Record<
  WorldTheme,
  { label: string; sky: string; fog: string; ground: string; accent: string }
> = {
  sunny_park: { label: 'Sunny Park', sky: '#5CB8FF', fog: '#A9DCFF', ground: '#4CAF50', accent: '#00B06F' },
  neon_obby: { label: 'Neon Sky Obby', sky: '#3B82F6', fog: '#60A5FA', ground: '#EC4899', accent: '#00E5FF' },
  space_station: { label: 'Space Station', sky: '#0B132B', fog: '#1C2541', ground: '#1E293B', accent: '#22D3EE' },
  lava_island: { label: 'Lava Volcano', sky: '#450A0A', fog: '#7F1D1D', ground: '#DC2626', accent: '#F97316' },
  candy_land: { label: 'Candy Clouds', sky: '#FF9CEE', fog: '#FFC6FF', ground: '#F472B6', accent: '#EC4899' },
  cyber_city: { label: 'Cyber City', sky: '#0F172A', fog: '#1E293B', ground: '#334155', accent: '#A855F7' },
  desert_canyon: { label: 'Desert Canyon', sky: '#FDBA74', fog: '#FED7AA', ground: '#D97706', accent: '#F59E0B' },
  haunted_manor: { label: 'Mystery Manor', sky: '#1E1B4B', fog: '#312E81', ground: '#4B5563', accent: '#F59E0B' },
};

const CATEGORIES: Exclude<GameCategory, 'All'>[] = [
  'Obby',
  'Tycoon',
  'Town & RP',
  'Survival',
  'Adventure',
  'Sci-Fi',
  'Simulator',
  'Minigames',
];

function createStarterBlueprint(creator: string): GameConfig {
  return {
    id: `custom-${Date.now().toString(36)}`,
    title: 'My Sky Adventure',
    description: 'Jump across neon stud platforms and collect Sky Coins to reach the Golden Trophy!',
    creator,
    category: 'Obby',
    popularity: 'community',
    rating: 100,
    activePlayers: 1,
    visits: 'New',
    theme: 'sunny_park',
    skyColor: '#5CB8FF',
    fogColor: '#A9DCFF',
    groundColor: '#4CAF50',
    accentColor: '#00B06F',
    gravity: 22,
    moveSpeed: 11,
    jumpPower: 11.5,
    collectibleName: 'Sky Coins',
    objectiveText: 'Reach the Golden Trophy at the top!',
    platforms: [
      { x: 0, y: -0.5, z: 0, w: 12, h: 1, d: 12, color: '#4CAF50', type: 'checkpoint', label: 'Spawn' },
      { x: 0, y: 0.7, z: -10, w: 5, h: 1, d: 5, color: '#3B82F6', type: 'normal' },
      { x: 0, y: 1.9, z: -17, w: 5, h: 1, d: 5, color: '#EC4899', type: 'bounce', label: 'Boost' },
      { x: 0, y: 6.5, z: -26, w: 6, h: 1, d: 6, color: '#22D3EE', type: 'moving' },
      { x: 0, y: 8, z: -35, w: 9, h: 1.4, d: 9, color: '#FACC15', type: 'goal', label: 'Trophy' },
    ],
    props: [
      { x: -4, y: 0, z: 4, kind: 'tree', color: '#16A34A', scale: 1.1 },
      { x: 4, y: 0, z: 4, kind: 'arch', color: '#00B06F', scale: 1.1 },
      { x: 0, y: 8.7, z: -37.5, kind: 'tower', color: '#FACC15', scale: 0.9 },
    ],
    collectibles: [
      { x: 0, y: 2.2, z: -10 },
      { x: 0, y: 3.4, z: -17 },
      { x: 0, y: 8, z: -26 },
      { x: 0, y: 10, z: -35 },
    ],
  };
}

export default function CreateStudio({
  username,
  onPublishGame,
  onTestPlayGame,
}: CreateStudioProps) {
  const [draft, setDraft] = useState<GameConfig>(() => createStarterBlueprint(username));
  const [aiPrompt, setAiPrompt] = useState('');
  const [hasGeneratedOnce, setHasGeneratedOnce] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuccessMsg, setAiSuccessMsg] = useState<string | null>(null);
  const [studioTab, setStudioTab] = useState<'ai' | 'manual'>('ai');

  const handleAIGenerate = async (isTweak: boolean) => {
    const clean = aiPrompt.trim();
    if (!clean) {
      setAiError('Describe your 3D game idea in English or Arabic first.');
      return;
    }
    setIsGenerating(true);
    setAiError(null);
    setAiSuccessMsg(null);

    try {
      const resp = await fetch(apiUrl('/api/studio/generate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: clean,
          currentConfig: isTweak ? draft : undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.config) {
        throw new Error(data.error || 'Could not generate game blueprint.');
      }

      const c = data.config;
      const nextGame: GameConfig = {
        ...draft,
        id: isTweak ? draft.id : `ai-${Date.now().toString(36)}`,
        title: String(c.title || 'AI Blox World').slice(0, 40),
        description: String(c.description || 'Generated in BloxCraft AI Studio.'),
        creator: username,
        category: CATEGORIES.includes(c.category) ? c.category : 'Obby',
        popularity: 'community',
        rating: 100,
        activePlayers: 1,
        visits: 'New',
        theme: (c.theme in THEME_PRESETS ? c.theme : 'neon_obby') as WorldTheme,
        skyColor: c.skyColor || '#5CB8FF',
        fogColor: c.fogColor || '#A9DCFF',
        groundColor: c.groundColor || '#4CAF50',
        accentColor: c.accentColor || '#00B06F',
        gravity: Number(c.gravity) || 22,
        moveSpeed: Number(c.moveSpeed) || 11,
        jumpPower: Number(c.jumpPower) || 11.5,
        collectibleName: String(c.collectibleName || 'Star Coins'),
        objectiveText: String(c.objectiveText || 'Reach the Trophy platform!'),
        platforms: Array.isArray(c.platforms) && c.platforms.length > 0 ? c.platforms : draft.platforms,
        props: Array.isArray(c.props) ? c.props : draft.props,
        collectibles: Array.isArray(c.collectibles) ? c.collectibles : draft.collectibles,
      };

      setDraft(nextGame);
      setHasGeneratedOnce(true);
      setAiPrompt('');
      setAiSuccessMsg(
        isTweak
          ? `Updated "${nextGame.title}" with your follow-up tweak!`
          : `Built "${nextGame.title}" with ${nextGame.platforms.length} 3D platforms!`
      );
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const applyThemePreset = (theme: WorldTheme) => {
    const p = THEME_PRESETS[theme];
    setDraft((prev) => ({
      ...prev,
      theme,
      skyColor: p.sky,
      fogColor: p.fog,
      groundColor: p.ground,
      accentColor: p.accent,
    }));
  };

  const addPlatform = () => {
    const last = draft.platforms[draft.platforms.length - 1] || { x: 0, y: 0, z: 0 };
    const nextPlat = {
      x: Math.round((last.x + (Math.random() - 0.5) * 6) * 10) / 10,
      y: last.y + 1.4,
      z: last.z - 7,
      w: 5,
      h: 1,
      d: 5,
      color: draft.accentColor,
      type: 'normal' as const,
    };
    setDraft((prev) => ({
      ...prev,
      platforms: [...prev.platforms, nextPlat],
      collectibles: [...prev.collectibles, { x: nextPlat.x, y: nextPlat.y + 1.6, z: nextPlat.z }],
    }));
  };

  const handlePublish = () => {
    const finalGame: GameConfig = {
      ...draft,
      id: `pub-${Date.now().toString(36)}`,
      creator: username,
      popularity: 'community',
      visits: 'Just Published',
    };
    onPublishGame(finalGame);
    setAiSuccessMsg(`Published "${finalGame.title}" to Discover!`);
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-white">Create Studio</h2>
          <p className="text-xs text-zinc-400">
            Build 3D worlds with AI (English or Arabic) or manual controls.
          </p>
        </div>
        <div className="flex bg-[#191B1D] p-1 rounded-xl border border-white/10">
          <button
            type="button"
            onClick={() => setStudioTab('ai')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap ${
              studioTab === 'ai' ? 'bg-[#00B06F] text-white' : 'text-zinc-400'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Builder</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('manual')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap ${
              studioTab === 'manual' ? 'bg-[#00B06F] text-white' : 'text-zinc-400'
            }`}
          >
            <Hammer className="w-3.5 h-3.5" />
            <span>Manual</span>
          </button>
        </div>
      </div>

      {studioTab === 'ai' ? (
        <div className="bg-[#191B1D] border border-white/10 rounded-2xl p-4 space-y-3">
          <label className="block text-xs font-bold text-zinc-200">
            Describe your 3D game (English or Arabic)
          </label>
          <textarea
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            rows={3}
            placeholder="Example: A candy volcano obby with bounce pads and golden stars — أو: مدينة فضائية نيون مع منصات قفز عالية"
            className="w-full bg-[#111214] border border-white/15 rounded-xl p-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#00B06F]"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => handleAIGenerate(false)}
              className="flex-1 min-w-[140px] h-11 rounded-xl bg-[#00B06F] hover:bg-[#009c62] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isGenerating ? 'Building 3D World...' : 'Generate New World'}</span>
            </button>

            {hasGeneratedOnce && (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => handleAIGenerate(true)}
                className="flex-1 min-w-[140px] h-11 rounded-xl bg-[#232527] hover:bg-[#2d3033] border border-white/15 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Apply Follow-Up Tweak</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {[
              'Neon cyber rooftop parkour',
              'قلعة حلوى مع منصات قفز عالية',
              'Low-gravity moon base obby',
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setAiPrompt(sample)}
                className="px-2.5 py-1.5 rounded-lg bg-[#232527] text-[11px] text-zinc-300 hover:text-white border border-white/5"
              >
                {sample}
              </button>
            ))}
          </div>

          {aiError && (
            <div className="bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs rounded-xl p-3">
              {aiError}
            </div>
          )}
          {aiSuccessMsg && (
            <div className="bg-[#00B06F]/15 border border-[#00B06F]/40 text-emerald-300 text-xs rounded-xl p-3">
              {aiSuccessMsg}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-[#191B1D] border border-white/10 rounded-2xl p-4 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">Game Title</label>
            <input
              type="text"
              value={draft.title}
              maxLength={40}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              className="w-full h-11 bg-[#111214] border border-white/15 rounded-xl px-3 text-sm text-white focus:outline-none focus:border-[#00B06F]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">Description</label>
            <input
              type="text"
              value={draft.description}
              maxLength={140}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              className="w-full h-11 bg-[#111214] border border-white/15 rounded-xl px-3 text-sm text-white focus:outline-none focus:border-[#00B06F]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">Category</label>
              <select
                value={draft.category}
                onChange={(e) =>
                  setDraft({ ...draft, category: e.target.value as Exclude<GameCategory, 'All'> })
                }
                className="w-full h-11 bg-[#111214] border border-white/15 rounded-xl px-3 text-sm text-white focus:outline-none focus:border-[#00B06F]"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">World Theme</label>
              <select
                value={draft.theme}
                onChange={(e) => applyThemePreset(e.target.value as WorldTheme)}
                className="w-full h-11 bg-[#111214] border border-white/15 rounded-xl px-3 text-sm text-white focus:outline-none focus:border-[#00B06F]"
              >
                {(Object.keys(THEME_PRESETS) as WorldTheme[]).map((k) => (
                  <option key={k} value={k}>
                    {THEME_PRESETS[k].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-[#111214] rounded-xl p-2.5 border border-white/10">
              <div className="text-[11px] text-zinc-400">Gravity</div>
              <input
                type="range"
                min={10}
                max={30}
                step={1}
                value={draft.gravity}
                onChange={(e) => setDraft({ ...draft, gravity: Number(e.target.value) })}
                className="w-full accent-[#00B06F]"
              />
              <div className="text-xs font-mono-num text-white">{draft.gravity}</div>
            </div>
            <div className="bg-[#111214] rounded-xl p-2.5 border border-white/10">
              <div className="text-[11px] text-zinc-400">Walk Speed</div>
              <input
                type="range"
                min={7}
                max={18}
                step={0.5}
                value={draft.moveSpeed}
                onChange={(e) => setDraft({ ...draft, moveSpeed: Number(e.target.value) })}
                className="w-full accent-[#00B06F]"
              />
              <div className="text-xs font-mono-num text-white">{draft.moveSpeed}</div>
            </div>
            <div className="bg-[#111214] rounded-xl p-2.5 border border-white/10">
              <div className="text-[11px] text-zinc-400">Jump Power</div>
              <input
                type="range"
                min={8}
                max={16}
                step={0.5}
                value={draft.jumpPower}
                onChange={(e) => setDraft({ ...draft, jumpPower: Number(e.target.value) })}
                className="w-full accent-[#00B06F]"
              />
              <div className="text-xs font-mono-num text-white">{draft.jumpPower}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={addPlatform}
            className="w-full h-11 rounded-xl bg-[#232527] border border-white/10 text-xs font-bold text-white flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4 text-[#00B06F]" />
            <span>Add Next 3D Platform ({draft.platforms.length} total)</span>
          </button>
        </div>
      )}

      {/* Current Blueprint Summary & Actions */}
      <div className="bg-[#191B1D] border border-white/10 rounded-2xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-[#00B06F] font-semibold">
              {draft.category} · {THEME_PRESETS[draft.theme]?.label || draft.theme}
            </div>
            <h3 className="text-base font-bold text-white truncate">{draft.title}</h3>
            <p className="text-xs text-zinc-400 line-clamp-2 mt-0.5">{draft.description}</p>
          </div>
          <div
            className="w-11 h-11 rounded-xl shrink-0 border border-white/15"
            style={{
              background: `linear-gradient(135deg, ${draft.skyColor}, ${draft.accentColor})`,
            }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 text-center bg-[#111214] rounded-xl p-2.5 border border-white/5">
          <div>
            <div className="text-sm font-bold font-mono-num text-white">{draft.platforms.length}</div>
            <div className="text-[11px] text-zinc-400">Platforms</div>
          </div>
          <div>
            <div className="text-sm font-bold font-mono-num text-white">{draft.props.length}</div>
            <div className="text-[11px] text-zinc-400">3D Props</div>
          </div>
          <div>
            <div className="text-sm font-bold font-mono-num text-white">{draft.collectibles.length}</div>
            <div className="text-[11px] text-zinc-400">{draft.collectibleName}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onTestPlayGame(draft)}
            className="h-12 rounded-xl bg-[#232527] hover:bg-[#2d3033] border border-white/15 text-sm font-bold text-white flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>Test in 3D</span>
          </button>
          <button
            type="button"
            onClick={handlePublish}
            className="h-12 rounded-xl bg-[#00B06F] hover:bg-[#009c62] text-sm font-bold text-white flex items-center justify-center gap-2"
          >
            <Upload className="w-4 h-4" />
            <span>Publish Game</span>
          </button>
        </div>
      </div>
    </div>
  );
}
