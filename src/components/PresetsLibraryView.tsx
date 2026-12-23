import React, { useState } from 'react';
import { ArrowUpRight, Search, Trash2 } from 'lucide-react';
import type { MediaCategory, SmartPreset } from '../types/media';

interface PresetsLibraryViewProps {
  presets: SmartPreset[];
  onApplyPreset: (preset: SmartPreset, applyToAll: boolean) => void;
  onDeleteCustomPreset: (id: string) => void;
}

const FILTER_TABS: { id: 'all' | MediaCategory | 'custom'; label: string }[] = [
  { id: 'all', label: '全部预设' },
  { id: 'video', label: '视频转码' },
  { id: 'remux', label: '无损直通' },
  { id: 'audio', label: '音频提取' },
  { id: 'animated', label: '动图导出' },
  { id: 'custom', label: '我的预设' },
];

export const PresetsLibraryView: React.FC<PresetsLibraryViewProps> = ({
  presets,
  onApplyPreset,
  onDeleteCustomPreset,
}) => {
  const [filter, setFilter] = useState<'all' | MediaCategory | 'custom'>('all');
  const [query, setQuery] = useState('');

  const filtered = presets.filter((p) => {
    if (filter === 'custom' && !p.isCustom) return false;
    if (filter !== 'all' && filter !== 'custom' && p.category !== filter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.targetScenario.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#242B38]">
        <div>
          <h1 className="text-2xl font-semibold text-white tracking-tight text-balance">
            场景预设与全平台兼容方案库
          </h1>
          <p className="text-sm text-[#8A94A6] mt-1.5">
            针对微信黑屏、剪映卡顿、10-bit 色彩不兼容与体积超限等常见痛点预调参数，一键应用到工作台。
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索场景、编码或目标格式..."
            className="w-full h-9 pl-9 pr-3 rounded-md bg-[#131720] border border-[#242B38] text-xs text-white placeholder-[#64748B] focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Interactive Filter Segmented Bar */}
      <div className="flex items-center gap-1 p-1 bg-[#131720] border border-[#242B38] rounded-lg w-fit overflow-x-auto max-w-full">
        {FILTER_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`h-8 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              filter === t.id ? 'bg-[#1D2433] text-amber-400' : 'text-[#8A94A6] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="py-16 text-center border border-[#242B38] rounded-lg bg-[#131720]">
          <p className="text-sm text-[#8A94A6]">没有找到匹配的场景预设</p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setQuery('');
            }}
            className="mt-3 h-8 px-3 rounded-md bg-[#1D2433] hover:bg-[#273145] text-xs text-white"
          >
            查看全部预设
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((preset) => (
            <div
              key={preset.id}
              className="p-5 rounded-lg bg-[#131720] border border-[#242B38] hover:border-[#364154] transition-colors flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#F1F5F9] leading-snug">{preset.name}</h3>
                  {preset.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomPreset(preset.id)}
                      title="删除自定义预设"
                      className="text-[#64748B] hover:text-red-400 p-1 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <p className="text-xs font-mono text-amber-400/90 tabular-nums">{preset.subtitle}</p>
                <p className="text-xs text-[#94A3B8] leading-relaxed">{preset.compatibilityNote}</p>
                <p className="text-[11px] text-[#64748B]">适用场景：{preset.targetScenario}</p>
              </div>

              <div className="pt-3 border-t border-[#1E2430] flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset, false)}
                  className="flex-1 h-8 px-3 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                >
                  应用到当前
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset, true)}
                  className="h-8 px-3 rounded-md bg-[#191E29] hover:bg-[#242C3D] border border-[#242B38] text-[#CBD5E1] hover:text-white text-xs font-medium transition-colors whitespace-nowrap"
                >
                  应用全部队列
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
