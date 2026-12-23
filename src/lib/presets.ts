import type { MediaCategory, OutputFormat, SmartPreset, TranscodeConfig } from '../types/media';

export interface FormatDefinition {
  id: OutputFormat;
  label: string;
  category: MediaCategory;
  description: string;
  defaultVideoCodec?: TranscodeConfig['videoCodec'];
  defaultAudioCodec: TranscodeConfig['audioCodec'];
  supportedVideoCodecs?: TranscodeConfig['videoCodec'][];
  supportedAudioCodecs: TranscodeConfig['audioCodec'][];
  browserGpuSupported?: boolean;
}

export const FORMAT_DEFINITIONS: FormatDefinition[] = [
  {
    id: 'mp4',
    label: 'MP4',
    category: 'video',
    description: '全平台通用封装，支持微信、iOS、剪映与网页直播',
    defaultVideoCodec: 'h264',
    defaultAudioCodec: 'aac',
    supportedVideoCodecs: ['h264', 'hevc', 'av1', 'copy'],
    supportedAudioCodecs: ['aac', 'mp3', 'opus', 'copy', 'none'],
    browserGpuSupported: true,
  },
  {
    id: 'mkv',
    label: 'MKV',
    category: 'video',
    description: '全能无损容器，兼容任意视频与无损音轨封装',
    defaultVideoCodec: 'hevc',
    defaultAudioCodec: 'aac',
    supportedVideoCodecs: ['h264', 'hevc', 'vp9', 'av1', 'copy'],
    supportedAudioCodecs: ['aac', 'opus', 'flac', 'mp3', 'copy', 'none'],
  },
  {
    id: 'webm',
    label: 'WebM',
    category: 'video',
    description: '网页高压缩开源格式，支持 VP9 / AV1 与 Opus',
    defaultVideoCodec: 'vp9',
    defaultAudioCodec: 'opus',
    supportedVideoCodecs: ['vp9', 'av1'],
    supportedAudioCodecs: ['opus', 'vorbis', 'none'],
    browserGpuSupported: true,
  },
  {
    id: 'mov',
    label: 'MOV',
    category: 'video',
    description: 'Apple / 专业剪辑封装，支持 ProRes 422 与 H.264',
    defaultVideoCodec: 'prores',
    defaultAudioCodec: 'pcm',
    supportedVideoCodecs: ['prores', 'h264', 'hevc', 'copy'],
    supportedAudioCodecs: ['pcm', 'aac', 'alac', 'copy', 'none'],
  },
  {
    id: 'ts',
    label: 'TS',
    category: 'video',
    description: '广电与流媒体传输流，支持断流容错',
    defaultVideoCodec: 'h264',
    defaultAudioCodec: 'aac',
    supportedVideoCodecs: ['h264', 'hevc', 'copy'],
    supportedAudioCodecs: ['aac', 'mp3', 'copy', 'none'],
  },
  {
    id: 'avi',
    label: 'AVI',
    category: 'video',
    description: '传统工业与老旧播放器高兼容封装',
    defaultVideoCodec: 'h264',
    defaultAudioCodec: 'mp3',
    supportedVideoCodecs: ['h264', 'copy'],
    supportedAudioCodecs: ['mp3', 'pcm', 'copy', 'none'],
  },
  {
    id: 'flv',
    label: 'FLV',
    category: 'video',
    description: '传统直播录屏与网页流媒体封装',
    defaultVideoCodec: 'h264',
    defaultAudioCodec: 'aac',
    supportedVideoCodecs: ['h264', 'copy'],
    supportedAudioCodecs: ['aac', 'mp3', 'copy', 'none'],
  },
  {
    id: 'gif',
    label: 'GIF',
    category: 'animated',
    description: '双阶段独立调色板优化，画面清晰无明显噪点',
    defaultAudioCodec: 'none',
    supportedAudioCodecs: ['none'],
  },
  {
    id: 'webp',
    label: 'WebP 动图',
    category: 'animated',
    description: '比 GIF 体积小 60% 以上，支持真彩色透明通道',
    defaultAudioCodec: 'none',
    supportedAudioCodecs: ['none'],
  },
  {
    id: 'mp3',
    label: 'MP3',
    category: 'audio',
    description: 'LAME 编码器，最高 320kbps，全设备无障碍播放',
    defaultAudioCodec: 'mp3',
    supportedAudioCodecs: ['mp3'],
  },
  {
    id: 'flac',
    label: 'FLAC',
    category: 'audio',
    description: '无损音频归档格式，音质零损失且体积缩小约 40%',
    defaultAudioCodec: 'flac',
    supportedAudioCodecs: ['flac'],
  },
  {
    id: 'wav',
    label: 'WAV',
    category: 'audio',
    description: '未压缩 PCM 音频，后期混音、DAW 与剪辑标准',
    defaultAudioCodec: 'pcm',
    supportedAudioCodecs: ['pcm'],
  },
  {
    id: 'm4a',
    label: 'M4A',
    category: 'audio',
    description: 'Apple 生态高效音频，支持 AAC 或 ALAC 无损',
    defaultAudioCodec: 'aac',
    supportedAudioCodecs: ['aac', 'alac'],
  },
  {
    id: 'opus',
    label: 'OPUS',
    category: 'audio',
    description: '新一代超低码率高保真音频，96kbps 媲美 256k MP3',
    defaultAudioCodec: 'opus',
    supportedAudioCodecs: ['opus'],
  },
  {
    id: 'ogg',
    label: 'OGG',
    category: 'audio',
    description: '开源 Vorbis 音频，游戏引擎与网页音效首选',
    defaultAudioCodec: 'vorbis',
    supportedAudioCodecs: ['vorbis'],
  },
  {
    id: 'aiff',
    label: 'AIFF',
    category: 'audio',
    description: 'Apple 无损未压缩音频，macOS 与 Logic Pro 原生支持',
    defaultAudioCodec: 'pcm',
    supportedAudioCodecs: ['pcm'],
  },
];

export const DEFAULT_CONFIG: TranscodeConfig = {
  format: 'mp4',
  category: 'video',
  engine: 'auto',
  serverHw: 'auto',
  videoCodec: 'h264',
  qualityMode: 'crf',
  crf: 21,
  videoBitrateKbps: 5000,
  targetSizeMb: 10,
  encodingSpeed: 'fast',
  resolution: 'original',
  fps: 0,
  rotation: '0',
  compatibilityMode: true,
  legacyDeviceMode: false,
  audioCodec: 'aac',
  audioBitrateKbps: 192,
  audioSampleRate: 0,
  audioChannels: 0,
  loudnessNormalize: false,
  volumeDb: 0,
  removeAudio: false,
  trimEnabled: false,
  trimStart: 0,
  trimEnd: 0,
  gifWidth: 640,
  gifFps: 15,
};

export const SMART_PRESETS: SmartPreset[] = [
  {
    id: 'wechat-universal',
    name: '微信 / 全平台零黑屏兼容',
    subtitle: 'MP4 · H.264 8-bit yuv420p · Faststart · AAC 192k',
    category: 'video',
    targetScenario: '微信传输 / Safari / 剪映 / 手机直播',
    compatibilityNote: '强制 8-bit 4:2:0 色彩与前置索引头，彻底解决 10-bit 或 MKV 无法播放黑屏问题',
    config: {
      format: 'mp4',
      category: 'video',
      videoCodec: 'h264',
      qualityMode: 'crf',
      crf: 22,
      resolution: '1920x1080',
      fps: 0,
      compatibilityMode: true,
      legacyDeviceMode: false,
      audioCodec: 'aac',
      audioBitrateKbps: 192,
      loudnessNormalize: false,
    },
  },
  {
    id: 'legacy-low-sdk-mp4',
    name: '老旧设备 / 低系统版本通用 MP4',
    subtitle: 'MP4 · H.264 Baseline L3.1 · 720p · AAC-LC 128k',
    category: 'video',
    targetScenario: '旧款安卓(API 21+) / 老款 iOS / 车载屏幕 / 电视盒子',
    compatibilityNote: '严格遵循 H.264 Baseline Profile Level 3.1 与 44.1kHz 立体声，不依赖高版本硬件解码器',
    config: {
      format: 'mp4',
      category: 'video',
      engine: 'server-ffmpeg',
      videoCodec: 'h264',
      qualityMode: 'crf',
      crf: 23,
      resolution: '1280x720',
      fps: 30,
      compatibilityMode: true,
      legacyDeviceMode: true,
      audioCodec: 'aac',
      audioBitrateKbps: 128,
      audioSampleRate: 44100,
      audioChannels: 2,
    },
  },
  {
    id: 'lossless-remux-mp4',
    name: '无损极速转封装 (Stream Copy)',
    subtitle: 'MKV / MOV / TS → MP4 · 0 画质损失 · 秒级完成',
    category: 'remux',
    targetScenario: '录屏转 MP4 / 影视封装修复',
    compatibilityNote: '不重新编码视频与音轨，仅重写容器封装头，速度可达传统转码的 50 倍',
    config: {
      format: 'mp4',
      category: 'remux',
      engine: 'server-ffmpeg',
      videoCodec: 'copy',
      audioCodec: 'copy',
      compatibilityMode: true,
      resolution: 'original',
      fps: 0,
      rotation: '0',
    },
  },
  {
    id: 'gpu-fast-mp4',
    name: '本机 GPU 极速硬编 MP4',
    subtitle: 'WebCodecs 本地 GPU 硬件编码 · 零上传延迟 · 100% 本地隐私',
    category: 'video',
    targetScenario: '本机 NVIDIA / AMD / Apple Silicon 硬件加速直出',
    compatibilityNote: '直接调用浏览器 WebCodecs 硬件编码管线，无需上传服务端即可完成高速转码',
    config: {
      format: 'mp4',
      category: 'video',
      engine: 'browser-gpu',
      videoCodec: 'h264',
      qualityMode: 'bitrate',
      videoBitrateKbps: 6000,
      resolution: 'original',
      fps: 0,
      compatibilityMode: true,
      audioCodec: 'aac',
      audioBitrateKbps: 192,
    },
  },
  {
    id: 'creator-4k-hevc',
    name: 'B站 / YouTube 4K 高效压缩',
    subtitle: 'MP4 · H.265 HEVC · CRF 20 · AAC 256k · 响度标准化',
    category: 'video',
    targetScenario: '创作者成片投稿 / 高画质归档',
    compatibilityNote: 'H.265 相比 H.264 节省约 40% 体积，开启 -14 LUFS 响度统一确保音量稳定',
    config: {
      format: 'mp4',
      category: 'video',
      videoCodec: 'hevc',
      qualityMode: 'crf',
      crf: 20,
      resolution: 'original',
      fps: 0,
      compatibilityMode: true,
      audioCodec: 'aac',
      audioBitrateKbps: 256,
      loudnessNormalize: true,
    },
  },
  {
    id: 'target-size-10mb',
    name: '精准压制至 10MB 以内',
    subtitle: 'MP4 · H.264 · 智能码率计算 · 适配邮件与社群限额',
    category: 'video',
    targetScenario: 'Discord / 邮件附件 / 网页表单上传',
    compatibilityNote: '根据视频时长自动反推精准视频码率，确保输出严格控制在 10MB 体积预算内',
    config: {
      format: 'mp4',
      category: 'video',
      engine: 'server-ffmpeg',
      videoCodec: 'h264',
      qualityMode: 'targetSize',
      targetSizeMb: 10,
      resolution: '1280x720',
      fps: 30,
      compatibilityMode: true,
      audioCodec: 'aac',
      audioBitrateKbps: 128,
    },
  },
  {
    id: 'prores-editing',
    name: 'Premiere / 达芬奇 / Final Cut 剪辑代理',
    subtitle: 'MOV · Apple ProRes 422 · 无损 PCM 音频',
    category: 'video',
    targetScenario: '后期非线性剪辑防卡顿',
    compatibilityNote: '全帧内编码，时间轴拖拽丝滑零掉帧，完美解决 H.265 录屏剪辑卡顿',
    config: {
      format: 'mov',
      category: 'video',
      engine: 'server-ffmpeg',
      videoCodec: 'prores',
      qualityMode: 'crf',
      resolution: 'original',
      fps: 0,
      audioCodec: 'pcm',
      audioSampleRate: 48000,
    },
  },
  {
    id: 'extract-lossless-flac',
    name: '视频提取无损 FLAC 音轨',
    subtitle: 'FLAC · 48kHz · 立体声 · 无损高保真提取',
    category: 'audio',
    targetScenario: '演唱会录像 / 播客 / 音乐母带提取',
    compatibilityNote: '剥离视频流并将音轨无损封装为 FLAC，保留完整动态范围',
    config: {
      format: 'flac',
      category: 'audio',
      engine: 'server-ffmpeg',
      audioCodec: 'flac',
      audioSampleRate: 48000,
      audioChannels: 2,
      loudnessNormalize: false,
      removeAudio: false,
    },
  },
  {
    id: 'podcast-mp3-loudnorm',
    name: '播客与语音 MP3 响度增强',
    subtitle: 'MP3 · 192kbps · EBU R128 响度标准化',
    category: 'audio',
    targetScenario: '会议录音 / 播客分发 / 车载播放',
    compatibilityNote: '自动平衡忽大忽小的人声音量，输出高兼容 192k MP3',
    config: {
      format: 'mp3',
      category: 'audio',
      engine: 'server-ffmpeg',
      audioCodec: 'mp3',
      audioBitrateKbps: 192,
      audioSampleRate: 44100,
      loudnessNormalize: true,
      removeAudio: false,
    },
  },
  {
    id: 'hq-gif-palette',
    name: '高清无噪点 GIF 动图',
    subtitle: 'GIF · 640px · 15fps · 双阶段调色板优化',
    category: 'animated',
    targetScenario: '产品演示动图 / 社交媒体表情包',
    compatibilityNote: '采用 palettegen + paletteuse 算法，色彩过渡比普通转 GIF 清晰数倍',
    config: {
      format: 'gif',
      category: 'animated',
      engine: 'server-ffmpeg',
      gifWidth: 640,
      gifFps: 15,
      audioCodec: 'none',
    },
  },
];

export type NativeGpuTarget = 'nvenc' | 'videotoolbox' | 'qsv' | 'amf' | 'vaapi' | 'cpu';

export function buildCliCommand(
  config: TranscodeConfig,
  gpuTarget: NativeGpuTarget,
  inputName = 'input.mkv',
  outputName?: string
): string {
  const safeInput = inputName.replace(/"/g, '');
  const baseName = safeInput.replace(/\.[^.]+$/, '') || 'output';
  const out = outputName || `${baseName}_converted.${config.format}`;
  const parts: string[] = ['ffmpeg', '-y'];

  // Hardware input acceleration flags
  if (config.category === 'video' && config.videoCodec !== 'copy' && config.videoCodec !== 'prores') {
    if (gpuTarget === 'nvenc') {
      parts.push('-hwaccel', 'cuda', '-hwaccel_output_format', 'cuda');
    } else if (gpuTarget === 'videotoolbox') {
      parts.push('-hwaccel', 'videotoolbox');
    } else if (gpuTarget === 'qsv') {
      parts.push('-hwaccel', 'qsv');
    } else if (gpuTarget === 'vaapi') {
      parts.push('-vaapi_device', '/dev/dri/renderD128');
    } else if (gpuTarget === 'amf') {
      parts.push('-hwaccel', 'd3d11va');
    }
  }

  if (config.trimEnabled && config.trimStart > 0) {
    parts.push('-ss', String(config.trimStart));
  }

  parts.push('-i', `"${safeInput}"`);

  if (config.trimEnabled && config.trimEnd > config.trimStart) {
    parts.push('-to', String(config.trimEnd - config.trimStart));
  }

  if (config.category === 'audio') {
    parts.push('-vn');
    if (config.format === 'mp3') parts.push('-c:a', 'libmp3lame', '-b:a', `${config.audioBitrateKbps}k`);
    else if (config.format === 'flac') parts.push('-c:a', 'flac');
    else if (config.format === 'wav' || config.format === 'aiff') parts.push('-c:a', 'pcm_s16le');
    else if (config.format === 'opus') parts.push('-c:a', 'libopus', '-b:a', `${config.audioBitrateKbps}k`);
    else if (config.format === 'ogg') parts.push('-c:a', 'libvorbis', '-b:a', `${config.audioBitrateKbps}k`);
    else if (config.format === 'm4a') {
      parts.push('-c:a', config.audioCodec === 'alac' ? 'alac' : 'aac');
      if (config.audioCodec !== 'alac') parts.push('-b:a', `${config.audioBitrateKbps}k`);
    }
    if (config.audioSampleRate > 0) parts.push('-ar', String(config.audioSampleRate));
    if (config.audioChannels > 0) parts.push('-ac', String(config.audioChannels));
    if (config.loudnessNormalize) parts.push('-af', '"loudnorm=I=-14:TP=-1.5:LRA=11"');
    parts.push(`"${out}"`);
    return parts.join(' ');
  }

  if (config.format === 'gif') {
    parts.push(
      '-vf',
      `"fps=${config.gifFps},scale=${config.gifWidth}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse"`,
      '-loop',
      '0',
      `"${out}"`
    );
    return parts.join(' ');
  }

  if (config.format === 'webp') {
    parts.push(
      '-vf',
      `"fps=${config.gifFps},scale=${config.gifWidth}:-1:flags=lanczos"`,
      '-c:v',
      'libwebp_anim',
      '-q:v',
      '75',
      '-loop',
      '0',
      `"${out}"`
    );
    return parts.join(' ');
  }

  if (config.videoCodec === 'copy') {
    parts.push('-c:v', 'copy');
  } else {
    const codecMap: Record<NativeGpuTarget, Record<string, string>> = {
      nvenc: { h264: 'h264_nvenc', hevc: 'hevc_nvenc', av1: 'av1_nvenc', vp9: 'libvpx-vp9', prores: 'prores_ks' },
      videotoolbox: { h264: 'h264_videotoolbox', hevc: 'hevc_videotoolbox', av1: 'libaom-av1', vp9: 'libvpx-vp9', prores: 'prores_videotoolbox' },
      qsv: { h264: 'h264_qsv', hevc: 'hevc_qsv', av1: 'av1_qsv', vp9: 'vp9_qsv', prores: 'prores_ks' },
      amf: { h264: 'h264_amf', hevc: 'hevc_amf', av1: 'av1_amf', vp9: 'libvpx-vp9', prores: 'prores_ks' },
      vaapi: { h264: 'h264_vaapi', hevc: 'hevc_vaapi', av1: 'av1_vaapi', vp9: 'vp9_vaapi', prores: 'prores_ks' },
      cpu: { h264: 'libx264', hevc: 'libx265', av1: 'libaom-av1', vp9: 'libvpx-vp9', prores: 'prores_ks' },
    };
    const encoder = codecMap[gpuTarget][config.videoCodec] || 'libx264';
    parts.push('-c:v', encoder);

    if (encoder.includes('nvenc')) {
      parts.push('-preset', 'p5', '-cq', String(config.crf));
    } else if (encoder.includes('videotoolbox')) {
      parts.push('-q:v', String(Math.max(40, 100 - config.crf * 2)));
    } else if (encoder === 'prores_ks') {
      parts.push('-profile:v', '2');
    } else if (config.qualityMode === 'crf') {
      parts.push('-crf', String(config.crf), '-preset', config.encodingSpeed);
    } else if (config.qualityMode === 'bitrate') {
      parts.push('-b:v', `${config.videoBitrateKbps}k`);
    }

    const vf: string[] = [];
    if (config.resolution !== 'original') {
      const [w, h] = config.resolution.split('x');
      vf.push(`scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2`);
    }
    if (config.rotation === '90') vf.push('transpose=1');
    else if (config.rotation === '180') vf.push('transpose=1,transpose=1');
    else if (config.rotation === '270') vf.push('transpose=2');
    else if (config.rotation === 'hflip') vf.push('hflip');
    else if (config.rotation === 'vflip') vf.push('vflip');
    if (config.fps > 0) vf.push(`fps=${config.fps}`);
    if (vf.length > 0) parts.push('-vf', `"${vf.join(',')}"`);

    if (config.compatibilityMode && (config.videoCodec === 'h264' || config.videoCodec === 'hevc') && gpuTarget === 'cpu') {
      parts.push('-pix_fmt', 'yuv420p');
    }
  }

  if (config.removeAudio || config.audioCodec === 'none') {
    parts.push('-an');
  } else if (config.audioCodec === 'copy') {
    parts.push('-c:a', 'copy');
  } else {
    const aMap: Record<string, string> = {
      aac: 'aac',
      mp3: 'libmp3lame',
      opus: 'libopus',
      flac: 'flac',
      pcm: 'pcm_s16le',
      alac: 'alac',
      vorbis: 'libvorbis',
    };
    parts.push('-c:a', aMap[config.audioCodec] || 'aac');
    if (!['flac', 'pcm', 'alac'].includes(config.audioCodec)) {
      parts.push('-b:a', `${config.audioBitrateKbps}k`);
    }
    if (config.loudnessNormalize) parts.push('-af', '"loudnorm=I=-14:TP=-1.5:LRA=11"');
  }

  if (config.compatibilityMode && (config.format === 'mp4' || config.format === 'mov')) {
    parts.push('-movflags', '+faststart');
  }

  parts.push(`"${out}"`);
  return parts.join(' ');
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx === 0 ? 0 : val >= 100 ? 1 : 2)} ${units[idx]}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function generateClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
