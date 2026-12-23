import React, { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import { buildCliCommand, copyTextSafely, type NativeGpuTarget } from '../lib/presets';
import type { TranscodeConfig } from '../types/media';

interface CliWorkshopViewProps {
  config: TranscodeConfig;
  sampleFileName?: string;
}

const GPU_TARGETS: { id: NativeGpuTarget; label: string; platform: string }[] = [
  { id: 'nvenc', label: 'NVIDIA NVENC', platform: 'RTX / GTX 独立显卡 (Windows / Linux)' },
  { id: 'videotoolbox', label: 'Apple VideoToolbox', platform: 'M1 / M2 / M3 / M4 媒体引擎 (macOS)' },
  { id: 'qsv', label: 'Intel Quick Sync', platform: 'Intel 核显 / Arc 独显 (Windows / Linux)' },
  { id: 'amf', label: 'AMD AMF', platform: 'Radeon RX 独立显卡 (Windows)' },
  { id: 'vaapi', label: 'Linux VAAPI', platform: 'Intel / AMD Linux 硬件节点' },
  { id: 'cpu', label: 'CPU 极高质量', platform: '全平台 libx264 / libx265 通用' },
];

export const CliWorkshopView: React.FC<CliWorkshopViewProps> = ({
  config,
  sampleFileName = 'source_video.mkv',
}) => {
  const [gpuTarget, setGpuTarget] = useState<NativeGpuTarget>('nvenc');
  const [scriptMode, setScriptMode] = useState<'single' | 'bash' | 'powershell'>('single');
  const [copied, setCopied] = useState(false);

  const singleCmd = buildCliCommand(config, gpuTarget, sampleFileName);

  const outputContent =
    scriptMode === 'single'
      ? singleCmd
      : scriptMode === 'bash'
      ? `#!/usr/bin/env bash\n# 批量转换当前目录下所有视频文件 (${gpuTarget.toUpperCase()} 加速)\nmkdir -p converted_output\nfor f in *.mp4 *.mkv *.mov *.avi *.ts; do\n  [ -e "$f" ] || continue\n  base="\${f%.*}"\n  ${buildCliCommand(config, gpuTarget, '$f', `converted_output/\${base}.${config.format}`)}\ndone`
      : `# Windows PowerShell 批量 GPU 转换脚本 (${gpuTarget.toUpperCase()})\nNew-Item -ItemType Directory -Force -Path "converted_output" | Out-Null\nGet-ChildItem -File | Where-Object { $_.Extension -match '\\.(mp4|mkv|mov|avi|ts)$' } | ForEach-Object {\n  $out = Join-Path "converted_output" ($_.BaseName + ".${config.format}")\n  ${buildCliCommand(config, gpuTarget, '$($_.FullName)', '$out')}\n}`;

  const handleCopy = async () => {
    const ok = await copyTextSafely(outputContent);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-8 space-y-6">
      <div className="pb-5 border-b border-[#242B38]">
        <h1 className="text-2xl font-semibold text-white tracking-tight text-balance">
          本地工作站 GPU 命令行与批量脚本工坊
        </h1>
        <p className="text-sm text-[#8A94A6] mt-1.5">
          实时同步您当前工作台的参数配置，自动生成可直接在本机 NVIDIA / Apple Silicon / Intel / AMD 显卡上运行的原生 FFmpeg 命令与批量脚本。
        </p>
      </div>

      {/* GPU Backend Selector */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {GPU_TARGETS.map((item) => {
          const active = gpuTarget === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setGpuTarget(item.id)}
              className={`p-3 rounded-lg border text-left transition-colors ${
                active
                  ? 'bg-amber-500/12 border-amber-500/70 text-amber-300'
                  : 'bg-[#131720] border-[#242B38] text-[#CBD5E1] hover:border-[#364154]'
              }`}
            >
              <div className="text-xs font-semibold whitespace-nowrap">{item.label}</div>
              <div className="text-[11px] text-[#7D8799] mt-1 leading-snug">{item.platform}</div>
            </button>
          );
        })}
      </div>

      {/* Output Mode & Code Block */}
      <div className="rounded-lg bg-[#131720] border border-[#242B38] overflow-hidden">
        <div className="px-5 py-3 border-b border-[#242B38] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0B0D11] rounded-md border border-[#1E2430]">
            {(
              [
                { id: 'single', label: '单文件命令' },
                { id: 'bash', label: 'macOS / Linux 批量脚本' },
                { id: 'powershell', label: 'Windows PowerShell 批量脚本' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setScriptMode(m.id)}
                className={`h-7 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  scriptMode === m.id ? 'bg-[#1D2433] text-amber-400' : 'text-[#8A94A6] hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="h-8 px-3.5 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                已复制命令
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                复制命令
              </>
            )}
          </button>
        </div>

        <div className="p-5 bg-[#0B0D11] overflow-x-auto">
          <pre className="text-xs font-mono text-[#E2E8F0] leading-relaxed whitespace-pre-wrap break-all">
            {outputContent}
          </pre>
        </div>

        <div className="px-5 py-3 border-t border-[#242B38] flex items-center gap-2 text-xs text-[#8A94A6]">
          <Terminal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            提示：在工作台右侧修改目标格式、编码器、分辨率、裁剪或响度参数后，此处命令会实时联动更新。
          </span>
        </div>
      </div>
    </div>
  );
};
