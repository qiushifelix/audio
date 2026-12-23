import React, { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  CopyCheck,
  Cpu,
  Film,
  Image as ImageIcon,
  Layers,
  Music,
  Scissors,
  Sliders,
  Zap,
} from 'lucide-react';
import { FORMAT_DEFINITIONS } from '../lib/presets';
import { canUseBrowserGpuForConfig } from '../lib/browserGpuEngine';
import type {
  AudioCodec,
  BrowserGpuCapabilities,
  EnginePreference,
  MediaCategory,
  OutputFormat,
  ResolutionOption,
  RotationOption,
  ServerCapabilities,
  TranscodeConfig,
  VideoCodec,
} from '../types/media';

interface InspectorPanelProps {
  config: TranscodeConfig;
  selectedFileName?: string;
  selectedDuration?: number;
  queueCount: number;
  browserGpu: BrowserGpuCapabilities | null;
  serverCaps: ServerCapabilities | null;
  onChange: (patch: Partial<TranscodeConfig>) => void;
  onApplyToAll: () => void;
  onSaveCustomPreset: (name: string) => void;
}

const CATEGORIES: { id: MediaCategory; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'video', label: '视频', icon: Film },
  { id: 'audio', label: '音频', icon: Music },
  { id: 'animated', label: '动图', icon: ImageIcon },
  { id: 'remux', label: '无损直通', icon: Layers },
];

const VIDEO_CODEC_LABELS: Record<VideoCodec, string> = {
  h264: 'H.264 (AVC)',
  hevc: 'H.265 (HEVC)',
  vp9: 'VP9',
  av1: 'AV1',
  prores: 'Apple ProRes 422',
  copy: '原始流直通 (不重编码)',
};

const AUDIO_CODEC_LABELS: Record<AudioCodec, string> = {
  aac: 'AAC-LC',
  mp3: 'MP3 (LAME)',
  opus: 'Opus',
  flac: 'FLAC 无损',
  pcm: 'PCM 未压缩',
  alac: 'ALAC 无损',
  vorbis: 'Vorbis',
  copy: '原始音轨直通',
  none: '静音 (移除音轨)',
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  config,
  selectedFileName,
  selectedDuration = 0,
  queueCount,
  browserGpu,
  serverCaps,
  onChange,
  onApplyToAll,
  onSaveCustomPreset,
}) => {
  const [appliedAllFeedback, setAppliedAllFeedback] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetName, setPresetName] = useState('');

  const currentFormatDef = FORMAT_DEFINITIONS.find((f) => f.id === config.format) || FORMAT_DEFINITIONS[0];
  const categoryFormats =
    config.category === 'remux'
      ? FORMAT_DEFINITIONS.filter((f) => ['mp4', 'mkv', 'mov', 'ts'].includes(f.id))
      : FORMAT_DEFINITIONS.filter((f) => f.category === config.category);

  const browserGpuReady = canUseBrowserGpuForConfig(config, browserGpu);
  const serverGpuReady = Boolean(
    serverCaps?.availableDevices.nvidiaGpu ||
      serverCaps?.availableDevices.qsvDevice ||
      serverCaps?.availableDevices.vaapiDevice
  );

  const handleCategoryChange = (category: MediaCategory) => {
    if (category === 'remux') {
      onChange({
        category: 'remux',
        format: ['mp4', 'mkv', 'mov', 'ts'].includes(config.format) ? config.format : 'mp4',
        videoCodec: 'copy',
        audioCodec: 'copy',
        engine: 'server-ffmpeg',
        resolution: 'original',
        fps: 0,
        rotation: '0',
      });
      return;
    }

    const first = FORMAT_DEFINITIONS.find((f) => f.category === category);
    if (!first) return;
    onChange({
      category,
      format: first.id,
      videoCodec: first.defaultVideoCodec || 'h264',
      audioCodec: first.defaultAudioCodec,
      removeAudio: category === 'animated',
    });
  };

  const handleFormatChange = (fmt: OutputFormat) => {
    const def = FORMAT_DEFINITIONS.find((f) => f.id === fmt);
    if (!def) return;
    if (config.category === 'remux') {
      onChange({ format: fmt, videoCodec: 'copy', audioCodec: 'copy' });
      return;
    }
    const nextVideoCodec =
      def.supportedVideoCodecs && !def.supportedVideoCodecs.includes(config.videoCodec)
        ? def.defaultVideoCodec || def.supportedVideoCodecs[0]
        : def.defaultVideoCodec || config.videoCodec;
    const nextAudioCodec = !def.supportedAudioCodecs.includes(config.audioCodec)
      ? def.defaultAudioCodec
      : config.audioCodec;

    onChange({
      format: fmt,
      videoCodec: nextVideoCodec,
      audioCodec: nextAudioCodec,
    });
  };

  const triggerApplyAll = () => {
    onApplyToAll();
    setAppliedAllFeedback(true);
    setTimeout(() => setAppliedAllFeedback(false), 1800);
  };

  const handlePresetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSaveCustomPreset(trimmed);
    setPresetName('');
    setSavingPreset(false);
  };

  const outputSpecLine =
    config.category === 'audio'
      ? `${config.format.toUpperCase()} · ${config.audioCodec.toUpperCase()}${
          !['flac', 'pcm', 'alac'].includes(config.audioCodec) ? ` ${config.audioBitrateKbps}k` : ''
        } · ${config.audioSampleRate ? `${(config.audioSampleRate / 1000).toFixed(1)}kHz` : '原采样率'}`
      : config.category === 'animated'
      ? `${config.format.toUpperCase()} · ${config.gifWidth}px · ${config.gifFps}fps · 调色板优化`
      : config.category === 'remux' || config.videoCodec === 'copy'
      ? `${config.format.toUpperCase()} · 无损直通 (Stream Copy) · 0 损耗`
      : `${config.format.toUpperCase()} · ${config.videoCodec.toUpperCase()}${
          config.videoCodec === 'h264' && config.compatibilityMode
            ? config.legacyDeviceMode
              ? ' Baseline L3.1'
              : ' Main L4.0'
            : ''
        } · ${config.resolution === 'original' ? '原画' : config.resolution.split('x')[1] + 'p'}`;

  return (
    <aside className="w-full lg:w-[404px] xl:w-[424px] shrink-0 bg-gradient-to-b from-[#141923] to-[#11151E] border-t lg:border-t-0 lg:border-l border-[#242B38] flex flex-col">
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#242B38] space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#F8FAFC] tracking-tight">转码参数配置</h2>
            <p className="text-xs text-[#8A94A6] truncate mt-0.5">
              {selectedFileName ? `当前目标：${selectedFileName}` : '全局默认配置（新文件自动继承）'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSavingPreset((v) => !v)}
              title="保存为自定义预设"
              className="h-8 px-2.5 rounded-md text-xs font-medium text-[#CBD5E1] hover:text-white bg-[#1A202D] hover:bg-[#242C3D] border border-[#283142] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              存预设
            </button>
            {queueCount > 1 && (
              <button
                type="button"
                onClick={triggerApplyAll}
                className="h-8 px-2.5 rounded-md text-xs font-medium text-[#CBD5E1] hover:text-white bg-[#1A202D] hover:bg-[#242C3D] border border-[#283142] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {appliedAllFeedback ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    已同步
                  </>
                ) : (
                  <>
                    <CopyCheck className="w-3.5 h-3.5" />
                    应用全部
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Live Output Spec Summary Strip */}
        <div className="px-3 py-2 rounded-md bg-[#0B0D11]/90 border border-[#1E2430] flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
          <span className="text-amber-400 truncate">{outputSpecLine}</span>
          <span className="text-[#64748B] shrink-0">
            {config.engine === 'browser-gpu' ? '本机 GPU' : config.engine === 'server-ffmpeg' ? 'FFmpeg' : '智能调度'}
          </span>
        </div>
      </div>

      {savingPreset && (
        <form onSubmit={handlePresetSubmit} className="px-5 py-3 bg-[#191E29] border-b border-[#242B38] flex items-center gap-2">
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="输入预设名称，如 4K 剪辑输出"
            className="flex-1 h-8 px-2.5 rounded bg-[#0B0D11] border border-[#2D3546] text-xs text-white placeholder-[#64748B] focus:outline-none focus:border-amber-500"
            autoFocus
          />
          <button
            type="submit"
            className="h-8 px-3 rounded bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-semibold whitespace-nowrap shrink-0"
          >
            保存
          </button>
        </form>
      )}

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#242B38]">
        {/* Section 1: Category & Output Format */}
        <section className="p-5 space-y-4">
          <div className="grid grid-cols-4 gap-1 p-1 bg-[#0B0D11] rounded-lg border border-[#1E2430]">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = config.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryChange(cat.id)}
                  className={`h-8 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1D2433] text-amber-400 shadow-sm'
                      : 'text-[#8A94A6] hover:text-[#E2E8F0]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {categoryFormats.map((fmt) => {
              const active = config.format === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => handleFormatChange(fmt.id)}
                  className={`h-9 px-2 rounded-md text-xs font-mono font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-amber-500/15 border-amber-500/70 text-amber-300'
                      : 'bg-[#0B0D11] border-[#242B38] text-[#CBD5E1] hover:border-[#3A4559] hover:text-white'
                  }`}
                >
                  {fmt.label}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#8A94A6] leading-relaxed">
            {config.category === 'remux'
              ? '无损直通模式：直接复制原始视频流与音轨到目标容器，零重编码损耗，速度极快。'
              : currentFormatDef.description}
          </p>
        </section>

        {/* Section 2: Acceleration Engine */}
        <section className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#E2E8F0] flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              硬件加速与执行引擎
            </span>
            <span className="text-[11px] font-mono text-[#8A94A6] tabular-nums">
              {browserGpuReady ? '本机 GPU 可用' : serverGpuReady ? '服务端 GPU 可用' : `${serverCaps?.cpuCores || 4} 核 FFmpeg`}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'auto', label: '智能路由', hint: '优先 GPU / 自动兜底' },
                { id: 'browser-gpu', label: '本机 GPU', hint: 'WebCodecs 零上传' },
                { id: 'server-ffmpeg', label: 'FFmpeg 引擎', hint: '全格式最高兼容' },
              ] as { id: EnginePreference; label: string; hint: string }[]
            ).map((opt) => {
              const active = config.engine === opt.id;
              const disabled = opt.id === 'browser-gpu' && !browserGpuReady;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ engine: opt.id })}
                  className={`p-2 rounded-md border text-left transition-colors ${
                    active
                      ? 'bg-amber-500/12 border-amber-500/70 text-amber-300'
                      : disabled
                      ? 'bg-[#0B0D11]/50 border-[#1E2430] text-[#4B5563] cursor-not-allowed'
                      : 'bg-[#0B0D11] border-[#242B38] text-[#CBD5E1] hover:border-[#3A4559]'
                  }`}
                >
                  <div className="text-xs font-medium whitespace-nowrap">{opt.label}</div>
                  <div className="text-[11px] text-[#7D8799] truncate mt-0.5">{opt.hint}</div>
                </button>
              );
            })}
          </div>

          {config.engine === 'browser-gpu' && browserGpu && (
            <div className="text-xs text-[#94A3B8] flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">当前显卡：{browserGpu.gpuRenderer}</span>
            </div>
          )}
        </section>

        {/* Section 3: Video Parameters */}
        {config.category === 'video' && (
          <section className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E2E8F0] flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[#8A94A6]" />
                视频编码与画质
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="text-xs text-[#8A94A6]">视频编码器</span>
                <select
                  value={config.videoCodec}
                  onChange={(e) => onChange({ videoCodec: e.target.value as VideoCodec })}
                  className="w-full h-9 px-2.5 rounded-md bg-[#0B0D11] border border-[#242B38] text-xs text-[#F1F5F9] focus:outline-none focus:border-amber-500"
                >
                  {(currentFormatDef.supportedVideoCodecs || ['h264']).map((vc) => (
                    <option key={vc} value={vc}>
                      {VIDEO_CODEC_LABELS[vc]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs text-[#8A94A6]">编码速度预设</span>
                <select
                  value={config.encodingSpeed}
                  disabled={config.videoCodec === 'copy' || config.videoCodec === 'prores'}
                  onChange={(e) => onChange({ encodingSpeed: e.target.value as TranscodeConfig['encodingSpeed'] })}
                  className="w-full h-9 px-2.5 rounded-md bg-[#0B0D11] border border-[#242B38] text-xs text-[#F1F5F9] disabled:opacity-40 focus:outline-none focus:border-amber-500"
                >
                  <option value="ultrafast">极速优先 (Ultrafast)</option>
                  <option value="fast">高速均衡 (Fast)</option>
                  <option value="medium">标准压缩 (Medium)</option>
                  <option value="slow">极致画质体积 (Slow)</option>
                </select>
              </label>
            </div>

            {config.videoCodec !== 'copy' && config.videoCodec !== 'prores' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0D11] rounded-md border border-[#1E2430]">
                  {(
                    [
                      { id: 'crf', label: '恒定画质 CRF' },
                      { id: 'bitrate', label: '指定码率' },
                      { id: 'targetSize', label: '精准限体积' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onChange({ qualityMode: mode.id })}
                      className={`h-7 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                        config.qualityMode === mode.id
                          ? 'bg-[#1D2433] text-amber-400'
                          : 'text-[#8A94A6] hover:text-white'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                {config.qualityMode === 'crf' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#8A94A6]">CRF 质量系数（越小越清晰）</span>
                      <span className="font-mono text-amber-400 tabular-nums">
                        CRF {config.crf} · {config.crf <= 18 ? '视觉无损' : config.crf <= 23 ? '高画质推荐' : config.crf <= 28 ? '平衡体积' : '高压缩'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={14}
                      max={36}
                      step={1}
                      value={config.crf}
                      onChange={(e) => onChange({ crf: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                )}

                {config.qualityMode === 'bitrate' && (
                  <label className="block space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#8A94A6]">目标视频码率</span>
                      <span className="font-mono text-amber-400 tabular-nums">
                        {(config.videoBitrateKbps / 1000).toFixed(1)} Mbps ({config.videoBitrateKbps} kbps)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={500}
                      max={30000}
                      step={250}
                      value={config.videoBitrateKbps}
                      onChange={(e) => onChange({ videoBitrateKbps: Number(e.target.value) })}
                      className="w-full"
                    />
                  </label>
                )}

                {config.qualityMode === 'targetSize' && (
                  <div className="flex items-center gap-3">
                    <label className="flex-1 space-y-1">
                      <span className="text-xs text-[#8A94A6]">目标输出体积上限 (MB)</span>
                      <input
                        type="number"
                        min={1}
                        max={2000}
                        step={1}
                        value={config.targetSizeMb}
                        onChange={(e) => onChange({ targetSizeMb: Math.max(1, Number(e.target.value) || 1) })}
                        className="w-full h-9 px-3 rounded-md bg-[#0B0D11] border border-[#242B38] text-xs font-mono text-white tabular-nums focus:outline-none focus:border-amber-500"
                      />
                    </label>
                    <div className="flex items-center gap-1 pt-5">
                      {[8, 10, 25, 50].map((mb) => (
                        <button
                          key={mb}
                          type="button"
                          onClick={() => onChange({ targetSizeMb: mb })}
                          className={`h-9 px-2 rounded text-xs font-mono border transition-colors ${
                            config.targetSizeMb === mb
                              ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                              : 'border-[#242B38] bg-[#0B0D11] text-[#8A94A6] hover:text-white'
                          }`}
                        >
                          {mb}M
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {config.videoCodec !== 'copy' && (
              <div className="grid grid-cols-3 gap-2.5">
                <label className="space-y-1.5">
                  <span className="text-xs text-[#8A94A6]">分辨率</span>
                  <select
                    value={config.resolution}
                    onChange={(e) => onChange({ resolution: e.target.value as ResolutionOption })}
                    className="w-full h-9 px-2 rounded-md bg-[#0B0D11] border border-[#242B38] text-xs text-[#F1F5F9] focus:outline-none focus:border-amber-500"
                  >
                    <option value="original">保持原始</option>
                    <option value="3840x2160">4K (2160p)</option>
                    <option value="2560x1440">2K (1440p)</option>
                    <option value="1920x1080">1080p 全高清</option>
                    <option value="1280x720">720p 高清</option>
                    <option value="854x480">480p 标清</option>
                    <option value="1080x1920">竖屏 1080×1920</option>
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="text-xs text-[#8A94A6]">帧率 FPS</span>
                  <select
                    value={config.fps}
                    onChange={(e) => onChange({ fps: Number(e.target.value) })}
                    className="w-full h-9 px-2 rounded-md bg-[#0B0D11] border border-[#242B38] text-xs font-mono text-[#F1F5F9] focus:outline-none focus:border-amber-500"
                  >
                    <option value={0}>原帧率</option>
                    <option value={60}>60 fps</option>
                    <option value={30}>30 fps</option>
                    <option value={25}>25 fps</option>
                    <option value={24}>24 fps</option>
                    <option value={15}>15 fps</option>
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="text-xs text-[#8A94A6]">画面旋转</span>
                  <select
                    value={config.rotation}
                    onChange={(e) => onChange({ rotation: e.target.value as RotationOption })}
                    className="w-full h-9 px-2 rounded-md bg-[#0B0D11] border border-[#242B38] text-xs text-[#F1F5F9] focus:outline-none focus:border-amber-500"
                  >
                    <option value="0">不旋转</option>
                    <option value="90">顺时针 90°</option>
                    <option value="180">旋转 180°</option>
                    <option value="270">逆时针 90°</option>
                    <option value="hflip">水平镜像</option>
                    <option value="vflip">垂直翻转</option>
                  </select>
                </label>
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={config.compatibilityMode}
                  onChange={(e) => onChange({ compatibilityMode: e.target.checked })}
                  className="mt-0.5 accent-amber-500 rounded"
                />
                <span className="text-xs text-[#CBD5E1] leading-snug">
                  全设备零黑屏兼容模式
                  <span className="block text-[11px] text-[#7D8799] mt-0.5">
                    自动强制 yuv420p + Main L4.0 + faststart 索引前置，兼容微信、iPhone 与剪映
                  </span>
                </span>
              </label>

              {config.compatibilityMode && config.videoCodec === 'h264' && (
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.legacyDeviceMode}
                    onChange={(e) => onChange({ legacyDeviceMode: e.target.checked })}
                    className="mt-0.5 accent-amber-500 rounded"
                  />
                  <span className="text-xs text-[#CBD5E1] leading-snug">
                    老旧设备 / 低系统版本兼容 (H.264 Baseline L3.1)
                    <span className="block text-[11px] text-[#7D8799] mt-0.5">
                      适配旧款安卓 (API 21+)、老款 iOS、车载屏幕与老式播放器，无需高版本解码器
                    </span>
                  </span>
                </label>
              )}
            </div>
          </section>
        )}

        {/* Section 3B: Animated GIF / WebP Controls */}
        {config.category === 'animated' && (
          <section className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#8A94A6]">输出宽度</span>
                  <span className="font-mono text-amber-400 tabular-nums">{config.gifWidth} px</span>
                </div>
                <input
                  type="range"
                  min={240}
                  max={1080}
                  step={40}
                  value={config.gifWidth}
                  onChange={(e) => onChange({ gifWidth: Number(e.target.value) })}
                  className="w-full"
                />
              </label>

              <label className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#8A94A6]">帧率</span>
                  <span className="font-mono text-amber-400 tabular-nums">{config.gifFps} fps</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={30}
                  step={1}
                  value={config.gifFps}
                  onChange={(e) => onChange({ gifFps: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
            </div>
          </section>
        )}

        {/* Section 4: Audio Settings */}
        {config.category !== 'animated' && config.category !== 'remux' && (
          <section className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E2E8F0]">音频参数与增强</span>
              {config.category === 'video' && (
                <label className="flex items-center gap-1.5 text-xs text-[#94A3B8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.removeAudio}
                    onChange={(e) => onChange({ removeAudio: e.target.checked })}
                    className="accent-amber-500"
                  />
                  移除音轨
                </label>
              )}
            </div>

            {!config.removeAudio && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1.5">
                    <span className="text-xs text-[#8A94A6]">音频编码</span>
                    <select
                      value={config.audioCodec}
                      onChange={(e) => onChange({ audioCodec: e.target.value as AudioCodec })}
                      className="w-full h-9 px-2.5 rounded-md bg-[#0B0D11] border border-[#242B38] text-xs text-[#F1F5F9] focus:outline-none focus:border-amber-500"
                    >
                      {currentFormatDef.supportedAudioCodecs.map((ac) => (
                        <option key={ac} value={ac}>
                          {AUDIO_CODEC_LABELS[ac]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1.5">
                    <span className="text-xs text-[#8A94A6]">音频码率</span>
                    <select
                      value={config.audioBitrateKbps}
                      disabled={['flac', 'pcm', 'alac', 'copy', 'none'].includes(config.audioCodec)}
                      onChange={(e) => onChange({ audioBitrateKbps: Number(e.target.value) })}
                      className="w-full h-9 px-2.5 rounded-md bg-[#0B0D11] border border-[#242B38] text-xs font-mono text-[#F1F5F9] disabled:opacity-40 focus:outline-none focus:border-amber-500"
                    >
                      <option value={96}>96 kbps</option>
                      <option value={128}>128 kbps</option>
                      <option value={192}>192 kbps (推荐)</option>
                      <option value={256}>256 kbps</option>
                      <option value={320}>320 kbps (最高)</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1.5">
                    <span className="text-xs text-[#8A94A6]">采样率</span>
                    <select
                      value={config.audioSampleRate}
                      disabled={config.audioCodec === 'copy'}
                      onChange={(e) => onChange({ audioSampleRate: Number(e.target.value) })}
                      className="w-full h-9 px-2.5 rounded-md bg-[#0B0D11] border border-[#242B38] text-xs font-mono text-[#F1F5F9] disabled:opacity-40 focus:outline-none focus:border-amber-500"
                    >
                      <option value={0}>保持原始</option>
                      <option value={44100}>44.1 kHz (CD)</option>
                      <option value={48000}>48.0 kHz (视频标准)</option>
                      <option value={32000}>32.0 kHz</option>
                    </select>
                  </label>

                  <label className="space-y-1.5">
                    <span className="text-xs text-[#8A94A6]">声道</span>
                    <select
                      value={config.audioChannels}
                      disabled={config.audioCodec === 'copy'}
                      onChange={(e) => onChange({ audioChannels: Number(e.target.value) })}
                      className="w-full h-9 px-2.5 rounded-md bg-[#0B0D11] border border-[#242B38] text-xs text-[#F1F5F9] disabled:opacity-40 focus:outline-none focus:border-amber-500"
                    >
                      <option value={0}>保持原始</option>
                      <option value={2}>立体声 (Stereo)</option>
                      <option value={1}>单声道 (Mono)</option>
                    </select>
                  </label>
                </div>

                {config.audioCodec !== 'copy' && (
                  <div className="space-y-2.5">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#8A94A6]">音量增益</span>
                        <span className="font-mono text-[#CBD5E1] tabular-nums">
                          {config.volumeDb > 0 ? `+${config.volumeDb}` : config.volumeDb} dB
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-18}
                        max={18}
                        step={1}
                        value={config.volumeDb}
                        onChange={(e) => onChange({ volumeDb: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={config.loudnessNormalize}
                        onChange={(e) => onChange({ loudnessNormalize: e.target.checked })}
                        className="accent-amber-500"
                      />
                      <span>EBU R128 响度标准化 (-14 LUFS 广播级均衡)</span>
                    </label>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* Section 5: Precision Trim */}
        <section className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#E2E8F0] flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-[#8A94A6]" />
              精准时间片段裁剪
            </span>
            <label className="flex items-center gap-1.5 text-xs text-[#94A3B8] cursor-pointer">
              <input
                type="checkbox"
                checked={config.trimEnabled}
                onChange={(e) =>
                  onChange({
                    trimEnabled: e.target.checked,
                    trimEnd:
                      e.target.checked && config.trimEnd === 0 && selectedDuration > 0
                        ? Math.round(selectedDuration * 10) / 10
                        : config.trimEnd,
                  })
                }
                className="accent-amber-500"
              />
              启用裁剪
            </label>
          </div>

          {config.trimEnabled && (
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs text-[#8A94A6]">起始秒数 (s)</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={config.trimStart}
                  onChange={(e) => onChange({ trimStart: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full h-9 px-2.5 rounded-md bg-[#0B0D11] border border-[#242B38] text-xs font-mono text-white tabular-nums focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#8A94A6]">结束秒数 (0 为片尾)</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={config.trimEnd}
                  onChange={(e) => onChange({ trimEnd: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full h-9 px-2.5 rounded-md bg-[#0B0D11] border border-[#242B38] text-xs font-mono text-white tabular-nums focus:outline-none focus:border-amber-500"
                />
              </label>
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
