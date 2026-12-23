import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  Film,
  Loader2,
  Music,
  Play,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { formatBytes, formatDuration } from '../lib/presets';
import type { QueueItem } from '../types/media';

interface QueueRowProps {
  item: QueueItem;
  selected: boolean;
  onSelect: () => void;
  onStart: () => void;
  onCancel: () => void;
  onPreview: () => void;
  onRemove: () => void;
}

export const QueueRow: React.FC<QueueRowProps> = ({
  item,
  selected,
  onSelect,
  onStart,
  onCancel,
  onPreview,
  onRemove,
}) => {
  const { probe, config, status } = item;

  const sizeDeltaPct =
    item.outputSize && probe.fileSize > 0
      ? Math.round(((item.outputSize - probe.fileSize) / probe.fileSize) * 100)
      : null;

  const targetSummary =
    config.category === 'audio'
      ? `${config.format.toUpperCase()} · ${config.audioCodec.toUpperCase()}${
          !['flac', 'pcm', 'alac'].includes(config.audioCodec) ? ` ${config.audioBitrateKbps}k` : ''
        }`
      : config.category === 'animated'
      ? `${config.format.toUpperCase()} · ${config.gifWidth}px · ${config.gifFps}fps`
      : config.category === 'remux' || config.videoCodec === 'copy'
      ? `${config.format.toUpperCase()} · 无损直通`
      : `${config.format.toUpperCase()} · ${config.videoCodec.toUpperCase()} · ${
          config.resolution === 'original' ? '原画' : config.resolution.split('x')[1] + 'p'
        }${config.qualityMode === 'targetSize' ? ` · ≤${config.targetSizeMb}MB` : ''}`;

  const downloadHref = item.outputBlobUrl || item.outputDownloadUrl;

  return (
    <div
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`group px-5 py-4 border-b border-[#1D2330] transition-colors cursor-pointer ${
        selected ? 'bg-[#171D29]' : 'bg-transparent hover:bg-[#131822]'
      }`}
    >
      <div className="flex items-center gap-4">
        {/* Thumbnail / Media Emblem */}
        <div className="w-20 h-12 rounded-md bg-[#0B0D11] border border-[#242B38] overflow-hidden shrink-0 flex items-center justify-center relative">
          {probe.thumbnailUrl ? (
            <img
              src={probe.thumbnailUrl}
              alt={probe.fileName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : probe.hasVideo ? (
            <Film className="w-5 h-5 text-[#64748B]" />
          ) : (
            <Music className="w-5 h-5 text-amber-400/80" />
          )}
          {probe.duration > 0 && (
            <span className="absolute bottom-0.5 right-1 text-[10px] font-mono tabular-nums text-white bg-black/75 px-1 rounded">
              {formatDuration(probe.duration)}
            </span>
          )}
        </div>

        {/* Center Info & Unboxed Metadata */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-sm font-medium text-[#F1F5F9] truncate">{probe.fileName}</span>
            {selected && (
              <span className="text-[11px] text-amber-400 shrink-0 font-medium">配置中</span>
            )}
          </div>

          {/* Unboxed Source -> Target technical specs (Zero-Pill Rule) */}
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono text-[#8A94A6] tabular-nums">
            <span>{probe.container}</span>
            {probe.video && (
              <>
                <span aria-hidden="true">·</span>
                <span>{probe.video.codec}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {probe.video.width}×{probe.video.height}
                </span>
                {probe.video.fps > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{probe.video.fps}fps</span>
                  </>
                )}
              </>
            )}
            {!probe.video && probe.audio && (
              <>
                <span aria-hidden="true">·</span>
                <span>{probe.audio.codec}</span>
                <span aria-hidden="true">·</span>
                <span>{(probe.audio.sampleRate / 1000).toFixed(1)}kHz</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{formatBytes(probe.fileSize)}</span>
            <ArrowRight className="w-3 h-3 text-[#64748B] shrink-0 mx-0.5" />
            <span className="text-amber-300/95">{targetSummary}</span>
          </div>

          {/* Live Conversion Progress / Result Line */}
          {status === 'converting' && (
            <div className="mt-2.5 space-y-1.5">
              <div className="h-1.5 w-full bg-[#0B0D11] rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-[width] duration-200"
                  style={{ width: `${Math.max(4, item.progress)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8] tabular-nums">
                <span>
                  {item.actualEncoder || item.engineUsed || '正在转码'} · {item.progress}%
                </span>
                <span>
                  速度 {item.speed || '计算中'}
                  {item.etaSeconds !== undefined && item.etaSeconds > 0 ? ` · 剩余 ${formatDuration(item.etaSeconds)}` : ''}
                </span>
              </div>
            </div>
          )}

          {status === 'done' && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs font-mono tabular-nums">
              <span className="text-emerald-400 flex items-center gap-1 font-sans font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                已完成
              </span>
              <span className="text-[#64748B]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#CBD5E1]">{formatBytes(item.outputSize || 0)}</span>
              {sizeDeltaPct !== null && (
                <span className={sizeDeltaPct <= 0 ? 'text-emerald-400' : 'text-[#94A3B8]'}>
                  ({sizeDeltaPct > 0 ? `+${sizeDeltaPct}%` : `${sizeDeltaPct}%`})
                </span>
              )}
              {item.actualEncoder && (
                <>
                  <span className="text-[#64748B]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#8A94A6]">{item.actualEncoder}</span>
                </>
              )}
              {item.elapsedMs !== undefined && (
                <>
                  <span className="text-[#64748B]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#8A94A6]">{(item.elapsedMs / 1000).toFixed(1)}s</span>
                </>
              )}
            </div>
          )}

          {status === 'error' && (
            <div className="mt-1.5 flex items-center gap-1.5 text-xs text-red-400">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.errorMessage || '转码失败，请检查编码组合或切换至 FFmpeg 引擎'}</span>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div
          className="flex items-center gap-1.5 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {status === 'probing' && (
            <span className="text-xs text-[#8A94A6] flex items-center gap-1.5 px-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              解析中
            </span>
          )}

          {(status === 'ready' || status === 'cancelled' || status === 'error') && (
            <button
              type="button"
              onClick={onStart}
              className="h-8 px-3 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              {status === 'error' ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {status === 'error' ? '重试' : '转换'}
            </button>
          )}

          {status === 'queued' && (
            <span className="text-xs text-amber-400/90 px-2 whitespace-nowrap">排队中</span>
          )}

          {status === 'converting' && (
            <button
              type="button"
              onClick={onCancel}
              className="h-8 px-3 rounded-md bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Square className="w-3 h-3" />
              取消
            </button>
          )}

          {status === 'done' && (
            <>
              <button
                type="button"
                onClick={onPreview}
                title="预览与对比"
                className="h-8 px-2.5 rounded-md bg-[#1D2433] hover:bg-[#273145] text-[#E2E8F0] text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Eye className="w-3.5 h-3.5" />
                对比
              </button>
              {downloadHref && (
                <a
                  href={downloadHref}
                  download={item.outputFileName || 'output'}
                  className="h-8 px-3 rounded-md bg-emerald-500 hover:bg-emerald-400 text-[#0B0D11] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  下载
                </a>
              )}
              <button
                type="button"
                onClick={onStart}
                title="按当前配置重新转换"
                className="h-8 w-8 rounded-md text-[#8A94A6] hover:text-white hover:bg-[#1D2433] flex items-center justify-center transition-colors shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onRemove}
            title="移出队列"
            className="h-8 w-8 rounded-md text-[#64748B] hover:text-red-400 hover:bg-[#1D2433] flex items-center justify-center transition-colors shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
