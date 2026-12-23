import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { formatBytes, formatDuration } from '../lib/presets';
import type { QueueItem } from '../types/media';

interface PreviewCompareModalProps {
  item: QueueItem | null;
  onClose: () => void;
}

export const PreviewCompareModal: React.FC<PreviewCompareModalProps> = ({ item, onClose }) => {
  const [viewMode, setViewMode] = useState<'converted' | 'source' | 'split'>('split');

  if (!item) return null;

  const convertedSrc = item.outputBlobUrl || item.outputPreviewUrl;
  const sourceSrc = item.probe.previewUrl;
  const isImageOut = item.config.format === 'gif' || item.config.format === 'webp';
  const isAudioOut =
    item.config.category === 'audio' ||
    ['mp3', 'flac', 'wav', 'm4a', 'opus', 'ogg', 'aiff'].includes(item.config.format);

  const deltaPct =
    item.outputSize && item.probe.fileSize > 0
      ? Math.round(((item.outputSize - item.probe.fileSize) / item.probe.fileSize) * 100)
      : 0;

  const renderMedia = (url: string | undefined, kind: 'video' | 'audio' | 'image', label: string) => {
    if (!url) {
      return (
        <div className="h-64 rounded-lg bg-[#0B0D11] border border-[#242B38] flex items-center justify-center text-xs text-[#64748B]">
          无法加载 {label} 预览流
        </div>
      );
    }
    if (kind === 'image') {
      return (
        <div className="h-72 rounded-lg bg-[#0B0D11] border border-[#242B38] flex items-center justify-center overflow-hidden p-2">
          <img src={url} alt={label} className="max-h-full max-w-full object-contain" />
        </div>
      );
    }
    if (kind === 'audio') {
      return (
        <div className="h-44 rounded-lg bg-[#0B0D11] border border-[#242B38] flex flex-col items-center justify-center gap-3 px-6">
          <span className="text-xs font-mono text-[#94A3B8]">{label}</span>
          <audio controls src={url} className="w-full max-w-md" />
        </div>
      );
    }
    return (
      <div className="h-72 rounded-lg bg-black border border-[#242B38] overflow-hidden flex items-center justify-center">
        <video controls playsInline src={url} className="w-full h-full object-contain" />
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-[#131720] border border-[#242B38] rounded-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="px-6 py-4 border-b border-[#242B38] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white truncate">{item.outputFileName || item.probe.fileName}</h3>
            <p className="text-xs font-mono text-[#8A94A6] tabular-nums mt-0.5">
              原始 {formatBytes(item.probe.fileSize)} → 转换后 {formatBytes(item.outputSize || 0)} ({deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`}) · {item.actualEncoder || 'FFmpeg'} · 耗时 {((item.elapsedMs || 0) / 1000).toFixed(2)}s
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-[#0B0D11] rounded-md border border-[#1E2430]">
              {(
                [
                  { id: 'split', label: '并排对比' },
                  { id: 'converted', label: '仅看结果' },
                  { id: 'source', label: '仅看原片' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === tab.id ? 'bg-[#1D2433] text-amber-400' : 'text-[#8A94A6] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {(item.outputBlobUrl || item.outputDownloadUrl) && (
              <a
                href={item.outputBlobUrl || item.outputDownloadUrl}
                download={item.outputFileName || 'output'}
                className="h-8 px-3 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                下载结果
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-md text-[#8A94A6] hover:text-white hover:bg-[#1D2433] flex items-center justify-center"
              aria-label="关闭预览"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Media Compare Viewport */}
        <div className="p-6">
          <div className={`grid gap-5 ${viewMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
            {(viewMode === 'split' || viewMode === 'source') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#CBD5E1]">原始源文件</span>
                  <span className="font-mono text-[#8A94A6] tabular-nums">
                    {item.probe.container} · {formatBytes(item.probe.fileSize)} · {formatDuration(item.probe.duration)}
                  </span>
                </div>
                {renderMedia(sourceSrc, item.probe.hasVideo ? 'video' : 'audio', item.probe.fileName)}
              </div>
            )}

            {(viewMode === 'split' || viewMode === 'converted') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-amber-400">转换输出结果</span>
                  <span className="font-mono text-[#8A94A6] tabular-nums">
                    {item.config.format.toUpperCase()} · {formatBytes(item.outputSize || 0)}
                  </span>
                </div>
                {renderMedia(
                  convertedSrc,
                  isImageOut ? 'image' : isAudioOut ? 'audio' : 'video',
                  item.outputFileName || 'output'
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
