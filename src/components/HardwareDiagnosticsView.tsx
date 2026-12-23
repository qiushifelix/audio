import React, { useState } from 'react';
import { Check, Cpu, Gauge, Loader2, RefreshCw, Server, X } from 'lucide-react';
import { formatBytes } from '../lib/presets';
import { runBrowserGpuBenchmark, type GpuBenchmarkResult } from '../lib/browserGpuEngine';
import type { BrowserGpuCapabilities, ServerCapabilities } from '../types/media';

interface HardwareDiagnosticsViewProps {
  browserGpu: BrowserGpuCapabilities | null;
  serverCaps: ServerCapabilities | null;
  onRefresh: () => Promise<void>;
}

export const HardwareDiagnosticsView: React.FC<HardwareDiagnosticsViewProps> = ({
  browserGpu,
  serverCaps,
  onRefresh,
}) => {
  const [refreshing, setRefreshing] = useState(false);
  const [benchRunning, setBenchRunning] = useState(false);
  const [benchProgress, setBenchProgress] = useState(0);
  const [benchResult, setBenchResult] = useState<GpuBenchmarkResult | null>(null);
  const [benchError, setBenchError] = useState<string | null>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleBenchmark = async () => {
    setBenchRunning(true);
    setBenchProgress(0);
    setBenchError(null);
    try {
      const res = await runBrowserGpuBenchmark((pct) => setBenchProgress(pct));
      setBenchResult(res);
    } catch (err) {
      setBenchError(err instanceof Error ? err.message : 'GPU 基准测试失败');
    } finally {
      setBenchRunning(false);
    }
  };

  const SupportCell = ({ ok, label }: { ok: boolean; label?: string }) => (
    <span className={`inline-flex items-center gap-1.5 text-xs font-mono ${ok ? 'text-emerald-400' : 'text-[#64748B]'}`}>
      {ok ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
      <span>{label || (ok ? '硬件支持' : '不可用')}</span>
    </span>
  );

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#242B38]">
        <div>
          <h1 className="text-2xl font-semibold text-white tracking-tight text-balance">
            双引擎 GPU 硬件加速实时检测
          </h1>
          <p className="text-sm text-[#8A94A6] mt-1.5">
            实时探测您当前设备的本地浏览器 WebCodecs 显卡编码能力，以及服务端 FFmpeg 编译的硬件加速器与全格式编解码矩阵。
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="h-9 px-3.5 rounded-md bg-[#131720] hover:bg-[#191E29] border border-[#242B38] text-xs font-medium text-[#E2E8F0] flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          重新探测硬件
        </button>
      </div>

      {/* 3-Tier Low-SDK Progressive Compatibility Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-lg bg-[#131720] border border-[#242B38]">
          <div className="text-xs font-mono text-amber-400">兼容层 01 · 运行时门槛</div>
          <div className="text-sm font-semibold text-white mt-1">ES2019 轻量化兼容构建</div>
          <p className="text-xs text-[#8A94A6] mt-1 leading-relaxed">
            不强依赖 WebGPU、WebCodecs 或最新浏览器 API；老旧 Chrome / Safari / WebView 均可零报错完整运行。
          </p>
        </div>
        <div className="p-4 rounded-lg bg-[#131720] border border-[#242B38]">
          <div className="text-xs font-mono text-emerald-400">兼容层 02 · 渐进式硬件加速</div>
          <div className="text-sm font-semibold text-white mt-1">GPU 优先 + FFmpeg 无缝兜底</div>
          <p className="text-xs text-[#8A94A6] mt-1 leading-relaxed">
            支持硬编的设备自动启用本机 GPU 加速；遇到老设备或特殊容器（MKV/ProRes）自动切换服务端 FFmpeg。
          </p>
        </div>
        <div className="p-4 rounded-lg bg-[#131720] border border-[#242B38]">
          <div className="text-xs font-mono text-[#CBD5E1]">兼容层 03 · 成品播放兼容</div>
          <div className="text-sm font-semibold text-white mt-1">H.264 Baseline L3.1 / Main L4.0</div>
          <p className="text-xs text-[#8A94A6] mt-1 leading-relaxed">
            输出视频支持一键降级至低版本安卓 (API 21+)、老款 iOS 与车载机均能流畅硬解的编码等级。
          </p>
        </div>
      </div>

      {/* 2-Column Hardware Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Local Browser GPU Engine */}
        <section className="p-6 rounded-lg bg-[#131720] border border-[#242B38] flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-amber-400" />
                  本机浏览器 GPU 引擎 (WebCodecs)
                </h2>
                <p className="text-xs text-[#8A94A6] mt-1">
                  调用用户本地独立显卡 / 核显硬件编码器，文件无需上传，零网络传输开销。
                </p>
              </div>
              <SupportCell
                ok={Boolean(browserGpu?.webCodecsSupported)}
                label={browserGpu?.webCodecsSupported ? '已就绪' : '不支持'}
              />
            </div>

            <div className="divide-y divide-[#1E2430] border-y border-[#1E2430] text-xs">
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#8A94A6]">检测到的图形处理器</span>
                <span className="font-mono text-[#E2E8F0] text-right truncate max-w-[65%]">
                  {browserGpu?.gpuRenderer || '检测中...'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#8A94A6]">GPU 厂商</span>
                <span className="font-mono text-[#CBD5E1]">{browserGpu?.gpuVendor || '-'}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#8A94A6]">WebGPU 接口支持</span>
                <SupportCell ok={Boolean(browserGpu?.webGpuSupported)} label={browserGpu?.webGpuSupported ? '已启用' : '未启用'} />
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#8A94A6]">H.264 / AVC 硬件编码</span>
                <SupportCell ok={Boolean(browserGpu?.hardwareEncoders.h264)} />
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#8A94A6]">H.265 / HEVC 硬件编码</span>
                <SupportCell ok={Boolean(browserGpu?.hardwareEncoders.hevc)} />
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#8A94A6]">VP9 硬件编码</span>
                <SupportCell ok={Boolean(browserGpu?.hardwareEncoders.vp9)} />
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#8A94A6]">AV1 硬件编码</span>
                <SupportCell ok={Boolean(browserGpu?.hardwareEncoders.av1)} />
              </div>
            </div>
          </div>

          {/* Real Live GPU Benchmark */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-[#E2E8F0] flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-amber-400" />
                  实时本机 GPU 编码压测 (90 帧 720p)
                </h3>
                <p className="text-[11px] text-[#7D8799] mt-0.5">
                  实际生成动态画面帧并调用本机 VideoEncoder 硬件编码测速
                </p>
              </div>
              <button
                type="button"
                onClick={handleBenchmark}
                disabled={benchRunning || !browserGpu?.webCodecsSupported}
                className="h-8 px-3.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#0B0D11] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                {benchRunning ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    测试中 {benchProgress}%
                  </>
                ) : (
                  '开始实测'
                )}
              </button>
            </div>

            {benchError && <p className="text-xs text-red-400">{benchError}</p>}

            {benchResult && (
              <div className="grid grid-cols-4 gap-3 pt-3 border-t border-[#1E2430] font-mono tabular-nums">
                <div>
                  <div className="text-[11px] text-[#7D8799] font-sans">实测吞吐</div>
                  <div className="text-lg font-semibold text-amber-400 mt-0.5">{benchResult.fps} fps</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#7D8799] font-sans">总耗时</div>
                  <div className="text-lg font-semibold text-white mt-0.5">{benchResult.elapsedMs} ms</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#7D8799] font-sans">输出码流</div>
                  <div className="text-lg font-semibold text-[#CBD5E1] mt-0.5">
                    {formatBytes(benchResult.encodedBytes)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#7D8799] font-sans">编码器</div>
                  <div className="text-xs text-emerald-400 mt-1.5 truncate">{benchResult.codecLabel}</div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Server FFmpeg Engine */}
        <section className="p-6 rounded-lg bg-[#131720] border border-[#242B38] flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <Server className="w-4 h-4 text-amber-400" />
                  服务端全能 FFmpeg 引擎
                </h2>
                <p className="text-xs text-[#8A94A6] mt-1">
                  负责 MKV / MOV ProRes / FLAC / GIF / 无损直通与复杂滤镜，支持自动 GPU/多核 CPU 调度。
                </p>
              </div>
              <SupportCell ok={Boolean(serverCaps)} label={serverCaps ? '已连接' : '检测中'} />
            </div>

            <div className="divide-y divide-[#1E2430] border-y border-[#1E2430] text-xs">
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#8A94A6]">内核版本</span>
                <span className="font-mono text-[#E2E8F0]">{serverCaps?.ffmpegVersion || '探测中...'}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#8A94A6]">计算平台与 CPU 核心</span>
                <span className="font-mono text-[#CBD5E1] tabular-nums">
                  {serverCaps ? `${serverCaps.platform} · ${serverCaps.cpuCores} 线程` : '-'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#8A94A6]">已编译硬件加速架构</span>
                <span className="font-mono text-[#CBD5E1] text-right">
                  {serverCaps?.compiledHwAccels.length ? serverCaps.compiledHwAccels.join(' · ') : 'CPU Only'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#8A94A6]">NVIDIA NVENC 物理设备</span>
                <SupportCell
                  ok={Boolean(serverCaps?.availableDevices.nvidiaGpu)}
                  label={
                    serverCaps?.availableDevices.nvidiaGpu
                      ? serverCaps.availableDevices.nvidiaGpuName || '已就绪'
                      : '当前云容器无独显（已自动启用多核 CPU 兜底）'
                  }
                />
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#8A94A6]">Intel QSV / VAAPI 节点</span>
                <SupportCell
                  ok={Boolean(serverCaps?.availableDevices.vaapiDevice || serverCaps?.availableDevices.qsvDevice)}
                  label={
                    serverCaps?.availableDevices.vaapiDevice
                      ? '/dev/dri/renderD128 已就绪'
                      : '未挂载 /dev/dri（支持命令行工坊导出本地脚本）'
                  }
                />
              </div>
            </div>

            {serverCaps && (
              <div>
                <h3 className="text-xs font-semibold text-[#CBD5E1] mb-2.5">全兼容编码器矩阵</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-2 gap-x-4 text-xs font-mono">
                  {[
                    ['libx264 (H.264)', serverCaps.encoders.h264],
                    ['libx265 (HEVC)', serverCaps.encoders.hevc],
                    ['libvpx-vp9 (VP9)', serverCaps.encoders.vp9],
                    ['libaom-av1 (AV1)', serverCaps.encoders.av1],
                    ['ProRes 422', serverCaps.encoders.prores],
                    ['NVENC H.264/265', serverCaps.encoders.h264_nvenc],
                    ['Intel QSV', serverCaps.encoders.h264_qsv],
                    ['LAME MP3', serverCaps.encoders.mp3],
                    ['FLAC / Opus / AAC', serverCaps.encoders.flac && serverCaps.encoders.opus],
                  ].map(([name, ok]) => (
                    <div key={String(name)} className="flex items-center justify-between gap-1 text-[#CBD5E1]">
                      <span className="truncate">{String(name)}</span>
                      <span className={ok ? 'text-emerald-400' : 'text-[#475569]'}>{ok ? '✓' : '—'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
