import express from 'express';
import multer from 'multer';
import * as archiverNs from 'archiver';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile, spawn, type ChildProcess } from 'child_process';
import { promisify } from 'util';
import { createServer as createViteServer } from 'vite';
import type { OutputFormat, ServerCapabilities, TranscodeConfig } from './src/types/media';

const execFileAsync = promisify(execFile);

const PORT = 3000;
const TEMP_ROOT = path.resolve(os.tmpdir(), 'prismflow-media');
fs.mkdirSync(TEMP_ROOT, { recursive: true });

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveConfinedPath(fileName: string): string {
  const safeBase = path.basename(fileName);
  const resolved = path.resolve(TEMP_ROOT, safeBase);
  if (!resolved.startsWith(TEMP_ROOT + path.sep)) {
    throw new Error('Invalid file path');
  }
  return resolved;
}

function sanitizeDownloadName(name: string): string {
  const cleaned = name
    .replace(/[\r\n\t/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 160) || 'output';
}

interface StoredSource {
  sourceId: string;
  filePath: string;
  originalName: string;
  fileSize: number;
  duration: number;
  hasVideo: boolean;
  hasAudio: boolean;
  thumbnailPath?: string;
  createdAt: number;
}

interface TranscodeJob {
  jobId: string;
  sourceId: string;
  status: 'queued' | 'converting' | 'done' | 'error' | 'cancelled';
  progress: number;
  speed: string;
  etaSeconds: number;
  startedAt: number;
  completedAt?: number;
  actualEncoder: string;
  outputPath?: string;
  outputFileName: string;
  outputSize?: number;
  errorMessage?: string;
  process?: ChildProcess;
  listeners: Set<express.Response>;
}

const sources = new Map<string, StoredSource>();
const jobs = new Map<string, TranscodeJob>();

const ALLOWED_FORMATS = new Set<OutputFormat>([
  'mp4', 'mkv', 'webm', 'mov', 'avi', 'flv', 'ts',
  'gif', 'webp',
  'mp3', 'flac', 'wav', 'm4a', 'opus', 'ogg', 'aiff',
]);

const MIME_BY_FORMAT: Record<string, string> = {
  mp4: 'video/mp4',
  mkv: 'video/x-matroska',
  webm: 'video/webm',
  mov: 'video/quicktime',
  avi: 'video/x-msvideo',
  flv: 'video/x-flv',
  ts: 'video/mp2t',
  gif: 'image/gif',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
  flac: 'audio/flac',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  opus: 'audio/opus',
  ogg: 'audio/ogg',
  aiff: 'audio/aiff',
};

let cachedCapabilities: ServerCapabilities | null = null;

async function detectServerCapabilities(): Promise<ServerCapabilities> {
  if (cachedCapabilities) return cachedCapabilities;

  let ffmpegVersion = 'FFmpeg';
  let compiledHwAccels: string[] = [];
  let encodersRaw = '';
  let nvidiaGpu = false;
  let nvidiaGpuName: string | undefined;

  try {
    const { stdout } = await execFileAsync('ffmpeg', ['-version'], { timeout: 5000 });
    const firstLine = stdout.split('\n')[0] || '';
    const m = firstLine.match(/ffmpeg version\s+([^\s]+)/i);
    if (m) ffmpegVersion = `FFmpeg ${m[1]}`;
  } catch {
    ffmpegVersion = 'Unavailable';
  }

  try {
    const { stdout } = await execFileAsync('ffmpeg', ['-hide_banner', '-hwaccels'], { timeout: 5000 });
    compiledHwAccels = stdout
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.toLowerCase().includes('hardware acceleration'));
  } catch {
    compiledHwAccels = [];
  }

  try {
    const { stdout } = await execFileAsync('ffmpeg', ['-hide_banner', '-encoders'], { timeout: 5000 });
    encodersRaw = stdout;
  } catch {
    encodersRaw = '';
  }

  try {
    const { stdout } = await execFileAsync(
      'nvidia-smi',
      ['--query-gpu=name', '--format=csv,noheader'],
      { timeout: 2500 }
    );
    const gpuLine = stdout.trim().split('\n')[0]?.trim();
    if (gpuLine) {
      nvidiaGpu = true;
      nvidiaGpuName = gpuLine;
    }
  } catch {
    nvidiaGpu = false;
  }

  const vaapiDevice = fs.existsSync('/dev/dri/renderD128');
  const qsvDevice = vaapiDevice && encodersRaw.includes('h264_qsv');

  cachedCapabilities = {
    ffmpegVersion,
    compiledHwAccels,
    availableDevices: {
      nvidiaGpu,
      nvidiaGpuName,
      vaapiDevice,
      qsvDevice,
    },
    encoders: {
      h264: encodersRaw.includes('libx264'),
      hevc: encodersRaw.includes('libx265'),
      vp9: encodersRaw.includes('libvpx-vp9'),
      av1: encodersRaw.includes('libaom-av1'),
      prores: encodersRaw.includes('prores_ks'),
      h264_nvenc: encodersRaw.includes('h264_nvenc'),
      hevc_nvenc: encodersRaw.includes('hevc_nvenc'),
      h264_qsv: encodersRaw.includes('h264_qsv'),
      h264_vaapi: encodersRaw.includes('h264_vaapi'),
      aac: encodersRaw.includes(' aac '),
      mp3: encodersRaw.includes('libmp3lame'),
      flac: encodersRaw.includes(' flac '),
      opus: encodersRaw.includes('libopus'),
    },
    cpuCores: os.cpus().length,
    platform: `${os.platform()} ${os.arch()}`,
  };

  return cachedCapabilities;
}

function parseFrameRate(raw?: string): number {
  if (!raw || raw === '0/0') return 0;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return Math.round((num / den) * 100) / 100;
    }
  }
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

async function probeMediaFile(filePath: string, sourceId: string, originalName: string) {
  const stat = fs.statSync(filePath);
  const { stdout } = await execFileAsync(
    'ffprobe',
    ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
    { timeout: 15000 }
  );

  const parsed = JSON.parse(stdout || '{}');
  const streams: Array<Record<string, unknown>> = Array.isArray(parsed.streams) ? parsed.streams : [];
  const format = (parsed.format || {}) as Record<string, unknown>;

  const videoStream = streams.find(
    (s) => s.codec_type === 'video' && (s.disposition as Record<string, number> | undefined)?.attached_pic !== 1
  );
  const audioStream = streams.find((s) => s.codec_type === 'audio');

  const duration = Number(format.duration) || Number(videoStream?.duration) || Number(audioStream?.duration) || 0;
  const bitrateKbps = format.bit_rate ? Math.round(Number(format.bit_rate) / 1000) : 0;

  let thumbnailPath: string | undefined;
  let thumbnailUrl: string | undefined;

  if (videoStream) {
    const thumbFile = resolveConfinedPath(`${sourceId}_thumb.jpg`);
    try {
      const seekSec = duration > 2 ? Math.min(1.5, duration * 0.2) : 0;
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-ss',
          String(seekSec.toFixed(2)),
          '-i',
          filePath,
          '-vframes',
          '1',
          '-vf',
          'scale=320:-2',
          '-q:v',
          '4',
          thumbFile,
        ],
        { timeout: 10000 }
      );
      if (fs.existsSync(thumbFile)) {
        thumbnailPath = thumbFile;
        thumbnailUrl = `/api/sources/${sourceId}/thumbnail`;
      }
    } catch {
      // Non-fatal if thumbnail generation fails
    }
  }

  const stored: StoredSource = {
    sourceId,
    filePath,
    originalName,
    fileSize: stat.size,
    duration,
    hasVideo: Boolean(videoStream),
    hasAudio: Boolean(audioStream),
    thumbnailPath,
    createdAt: Date.now(),
  };
  sources.set(sourceId, stored);

  const ext = path.extname(originalName).replace('.', '').toUpperCase();
  const containerName = ext || String(format.format_name || 'MEDIA').split(',')[0].toUpperCase();

  return {
    sourceId,
    fileName: originalName,
    fileSize: stat.size,
    container: containerName,
    duration,
    bitrateKbps,
    hasVideo: Boolean(videoStream),
    hasAudio: Boolean(audioStream),
    video: videoStream
      ? {
          codec: String(videoStream.codec_name || 'unknown').toUpperCase(),
          profile: videoStream.profile ? String(videoStream.profile) : undefined,
          width: Number(videoStream.width) || 0,
          height: Number(videoStream.height) || 0,
          fps: parseFrameRate(String(videoStream.avg_frame_rate || videoStream.r_frame_rate || '0')),
          pixFmt: videoStream.pix_fmt ? String(videoStream.pix_fmt) : undefined,
          bitrateKbps: videoStream.bit_rate ? Math.round(Number(videoStream.bit_rate) / 1000) : undefined,
        }
      : undefined,
    audio: audioStream
      ? {
          codec: String(audioStream.codec_name || 'unknown').toUpperCase(),
          sampleRate: Number(audioStream.sample_rate) || 0,
          channels: Number(audioStream.channels) || 0,
          bitrateKbps: audioStream.bit_rate ? Math.round(Number(audioStream.bit_rate) / 1000) : undefined,
        }
      : undefined,
    thumbnailUrl,
    previewUrl: `/api/sources/${sourceId}/preview`,
  };
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function buildFfmpegArgs(
  source: StoredSource,
  outputPath: string,
  config: TranscodeConfig,
  caps: ServerCapabilities
): { args: string[]; actualEncoder: string; targetDuration: number } {
  const args: string[] = ['-y', '-hide_banner', '-nostdin'];

  const trimStart = config.trimEnabled ? clampNumber(config.trimStart, 0, Math.max(0, source.duration - 0.1), 0) : 0;
  const trimEnd = config.trimEnabled && config.trimEnd > trimStart ? clampNumber(config.trimEnd, trimStart + 0.1, source.duration || 86400, 0) : 0;
  const targetDuration = trimEnd > trimStart ? trimEnd - trimStart : Math.max(0.1, source.duration - trimStart);

  // Select hardware encoder only when actual physical device exists on server
  let useNvenc = false;
  let useVaapi = false;
  let useQsv = false;

  if (config.category === 'video' && config.videoCodec !== 'copy' && config.videoCodec !== 'prores') {
    if ((config.serverHw === 'auto' || config.serverHw === 'nvenc') && caps.availableDevices.nvidiaGpu && caps.encoders.h264_nvenc) {
      useNvenc = true;
    } else if ((config.serverHw === 'auto' || config.serverHw === 'qsv') && caps.availableDevices.qsvDevice) {
      useQsv = true;
    } else if ((config.serverHw === 'auto' || config.serverHw === 'vaapi') && caps.availableDevices.vaapiDevice) {
      useVaapi = true;
    }
  }

  if (useNvenc) {
    args.push('-hwaccel', 'cuda');
  } else if (useVaapi) {
    args.push('-vaapi_device', '/dev/dri/renderD128');
  }

  if (trimStart > 0) {
    args.push('-ss', trimStart.toFixed(3));
  }

  args.push('-i', source.filePath);

  if (trimEnd > trimStart) {
    args.push('-t', (trimEnd - trimStart).toFixed(3));
  }

  let actualEncoder = 'CPU FFmpeg';

  // Audio-only conversion
  if (config.category === 'audio' || ['mp3', 'flac', 'wav', 'm4a', 'opus', 'ogg', 'aiff'].includes(config.format)) {
    args.push('-vn');
    const bitrate = clampNumber(config.audioBitrateKbps, 32, 512, 192);
    if (config.format === 'mp3') {
      args.push('-c:a', 'libmp3lame', '-b:a', `${bitrate}k`);
      actualEncoder = 'LAME MP3';
    } else if (config.format === 'flac') {
      args.push('-c:a', 'flac', '-compression_level', '5');
      actualEncoder = 'FLAC Lossless';
    } else if (config.format === 'wav') {
      args.push('-c:a', 'pcm_s16le');
      actualEncoder = 'PCM 16-bit';
    } else if (config.format === 'aiff') {
      args.push('-c:a', 'pcm_s16be');
      actualEncoder = 'PCM AIFF';
    } else if (config.format === 'opus') {
      args.push('-c:a', 'libopus', '-b:a', `${bitrate}k`);
      actualEncoder = 'libopus';
    } else if (config.format === 'ogg') {
      args.push('-c:a', 'libvorbis', '-b:a', `${bitrate}k`);
      actualEncoder = 'libvorbis';
    } else if (config.format === 'm4a') {
      if (config.audioCodec === 'alac') {
        args.push('-c:a', 'alac');
        actualEncoder = 'ALAC Lossless';
      } else {
        args.push('-c:a', 'aac', '-b:a', `${bitrate}k`);
        actualEncoder = 'AAC-LC';
      }
    }

    const sr = Number(config.audioSampleRate);
    if ([22050, 32000, 44100, 48000, 96000].includes(sr)) {
      args.push('-ar', String(sr));
    }
    const ch = Number(config.audioChannels);
    if (ch === 1 || ch === 2) {
      args.push('-ac', String(ch));
    }

    const afFilters: string[] = [];
    if (config.loudnessNormalize) {
      afFilters.push('loudnorm=I=-14:TP=-1.5:LRA=11');
    }
    const vol = clampNumber(config.volumeDb, -20, 20, 0);
    if (vol !== 0) {
      afFilters.push(`volume=${vol}dB`);
    }
    if (afFilters.length > 0) {
      args.push('-af', afFilters.join(','));
    }

    args.push('-progress', 'pipe:1', '-nostats', outputPath);
    return { args, actualEncoder, targetDuration };
  }

  // Animated GIF (high-quality 2-stage palette)
  if (config.format === 'gif') {
    const width = clampNumber(config.gifWidth, 160, 1280, 640);
    const fps = clampNumber(config.gifFps, 5, 30, 15);
    args.push(
      '-an',
      '-vf',
      `fps=${fps},scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3`,
      '-loop',
      '0',
      '-progress',
      'pipe:1',
      '-nostats',
      outputPath
    );
    return { args, actualEncoder: 'GIF PaletteGen Lanczos', targetDuration };
  }

  // Animated WebP
  if (config.format === 'webp') {
    const width = clampNumber(config.gifWidth, 160, 1280, 640);
    const fps = clampNumber(config.gifFps, 5, 30, 15);
    args.push(
      '-an',
      '-vf',
      `fps=${fps},scale=${width}:-1:flags=lanczos`,
      '-c:v',
      'libwebp_anim',
      '-q:v',
      '75',
      '-loop',
      '0',
      '-progress',
      'pipe:1',
      '-nostats',
      outputPath
    );
    return { args, actualEncoder: 'libwebp_anim', targetDuration };
  }

  // Video & Remux
  const speedMap = new Set(['ultrafast', 'fast', 'medium', 'slow']);
  const speed = speedMap.has(config.encodingSpeed) ? config.encodingSpeed : 'fast';

  if (config.videoCodec === 'copy' || config.category === 'remux') {
    args.push('-c:v', 'copy');
    actualEncoder = 'Stream Copy (无损直通)';
  } else {
    let vCodec = 'libx264';
    if (config.videoCodec === 'h264') {
      vCodec = useNvenc ? 'h264_nvenc' : useQsv ? 'h264_qsv' : useVaapi ? 'h264_vaapi' : 'libx264';
    } else if (config.videoCodec === 'hevc') {
      vCodec = useNvenc && caps.encoders.hevc_nvenc ? 'hevc_nvenc' : 'libx265';
    } else if (config.videoCodec === 'vp9') {
      vCodec = 'libvpx-vp9';
    } else if (config.videoCodec === 'av1') {
      vCodec = 'libaom-av1';
    } else if (config.videoCodec === 'prores') {
      vCodec = 'prores_ks';
    }

    args.push('-c:v', vCodec);
    actualEncoder = useNvenc
      ? `${vCodec} (NVIDIA GPU)`
      : useQsv
      ? `${vCodec} (Intel QSV)`
      : useVaapi
      ? `${vCodec} (VAAPI GPU)`
      : `${vCodec} (${caps.cpuCores}T CPU)`;

    // Quality control
    const crf = Math.round(clampNumber(config.crf, 14, 42, 21));
    const audioBitrate = config.removeAudio || config.audioCodec === 'none' ? 0 : clampNumber(config.audioBitrateKbps, 64, 320, 192);

    if (vCodec === 'prores_ks') {
      args.push('-profile:v', '2', '-vendor', 'apl0');
    } else if (config.qualityMode === 'targetSize') {
      const targetMb = clampNumber(config.targetSizeMb, 1, 2000, 10);
      const totalKbps = Math.floor((targetMb * 8192 * 0.94) / Math.max(1, targetDuration));
      const videoKbps = Math.max(180, totalKbps - audioBitrate);
      args.push('-b:v', `${videoKbps}k`, '-maxrate', `${Math.round(videoKbps * 1.25)}k`, '-bufsize', `${videoKbps * 2}k`);
      if (vCodec === 'libx264' || vCodec === 'libx265') args.push('-preset', speed);
    } else if (config.qualityMode === 'bitrate') {
      const vBitrate = clampNumber(config.videoBitrateKbps, 200, 80000, 5000);
      args.push('-b:v', `${vBitrate}k`);
      if (vCodec === 'libx264' || vCodec === 'libx265') args.push('-preset', speed);
    } else {
      // CRF mode
      if (vCodec === 'libx264' || vCodec === 'libx265') {
        args.push('-crf', String(crf), '-preset', speed);
      } else if (vCodec.includes('nvenc')) {
        args.push('-preset', 'p4', '-cq', String(crf));
      } else if (vCodec === 'libvpx-vp9') {
        args.push('-crf', String(Math.min(45, crf + 6)), '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '4');
      } else if (vCodec === 'libaom-av1') {
        args.push('-crf', String(Math.min(45, crf + 6)), '-b:v', '0', '-cpu-used', '6');
      }
    }

    // Video filters
    const vf: string[] = [];
    const resMap: Record<string, [number, number]> = {
      '3840x2160': [3840, 2160],
      '2560x1440': [2560, 1440],
      '1920x1080': [1920, 1080],
      '1280x720': [1280, 720],
      '854x480': [854, 480],
      '1080x1920': [1080, 1920],
    };

    if (config.resolution !== 'original' && resMap[config.resolution]) {
      const [tw, th] = resMap[config.resolution];
      vf.push(`scale=${tw}:${th}:force_original_aspect_ratio=decrease:flags=lanczos`);
    }
    // Always guarantee even dimensions for yuv420p encoders
    vf.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');

    if (config.rotation === '90') vf.push('transpose=1');
    else if (config.rotation === '180') vf.push('transpose=1,transpose=1');
    else if (config.rotation === '270') vf.push('transpose=2');
    else if (config.rotation === 'hflip') vf.push('hflip');
    else if (config.rotation === 'vflip') vf.push('vflip');

    const fps = Number(config.fps);
    if ([15, 24, 25, 30, 50, 60].includes(fps)) {
      vf.push(`fps=${fps}`);
    }

    if (vf.length > 0) {
      args.push('-vf', vf.join(','));
    }

    if (config.compatibilityMode && (vCodec === 'libx264' || vCodec === 'libx265')) {
      args.push('-pix_fmt', 'yuv420p');
      if (vCodec === 'libx264') {
        if (config.legacyDeviceMode) {
          // Strict H.264 Baseline Level 3.1 for legacy Android (API 21+), old iOS, car stereos & TV boxes
          args.push('-profile:v', 'baseline', '-level', '3.1');
        } else {
          // Universal H.264 Main Level 4.0 for WeChat, Safari, iOS, Android, Premiere
          args.push('-profile:v', 'main', '-level', '4.0');
        }
      }
      if (vCodec === 'libx265' && (config.format === 'mp4' || config.format === 'mov')) {
        args.push('-tag:v', 'hvc1');
      }
    }
  }

  // Audio stream handling for video containers
  if (!source.hasAudio || config.removeAudio || config.audioCodec === 'none') {
    args.push('-an');
  } else if (config.audioCodec === 'copy' || config.category === 'remux') {
    args.push('-c:a', 'copy');
  } else {
    const aBitrate = clampNumber(config.audioBitrateKbps, 64, 384, 192);
    const audioEncoderMap: Record<string, string> = {
      aac: 'aac',
      mp3: 'libmp3lame',
      opus: 'libopus',
      flac: 'flac',
      pcm: 'pcm_s16le',
      alac: 'alac',
      vorbis: 'libvorbis',
    };
    const chosenAudio = audioEncoderMap[config.audioCodec] || (config.format === 'webm' ? 'libopus' : 'aac');
    args.push('-c:a', chosenAudio);
    if (!['flac', 'pcm_s16le', 'alac'].includes(chosenAudio)) {
      args.push('-b:a', `${aBitrate}k`);
    }

    const sr = Number(config.audioSampleRate);
    if ([22050, 32000, 44100, 48000].includes(sr)) {
      args.push('-ar', String(sr));
    }
    const ch = Number(config.audioChannels);
    if (ch === 1 || ch === 2) {
      args.push('-ac', String(ch));
    }

    const afFilters: string[] = [];
    if (config.loudnessNormalize) afFilters.push('loudnorm=I=-14:TP=-1.5:LRA=11');
    const vol = clampNumber(config.volumeDb, -20, 20, 0);
    if (vol !== 0) afFilters.push(`volume=${vol}dB`);
    if (afFilters.length > 0) args.push('-af', afFilters.join(','));
  }

  if (config.compatibilityMode && (config.format === 'mp4' || config.format === 'mov')) {
    args.push('-movflags', '+faststart');
  }

  args.push('-progress', 'pipe:1', '-nostats', outputPath);
  return { args, actualEncoder, targetDuration };
}

function emitJobEvent(job: TranscodeJob) {
  const payload = JSON.stringify({
    jobId: job.jobId,
    status: job.status,
    progress: job.progress,
    speed: job.speed,
    etaSeconds: job.etaSeconds,
    actualEncoder: job.actualEncoder,
    outputFileName: job.outputFileName,
    outputSize: job.outputSize,
    outputDownloadUrl: job.status === 'done' ? `/api/jobs/${job.jobId}/download` : undefined,
    outputPreviewUrl: job.status === 'done' ? `/api/jobs/${job.jobId}/preview` : undefined,
    errorMessage: job.errorMessage,
    elapsedMs: (job.completedAt || Date.now()) - job.startedAt,
  });

  for (const res of job.listeners) {
    try {
      res.write(`data: ${payload}\n\n`);
      if (job.status === 'done' || job.status === 'error' || job.status === 'cancelled') {
        res.end();
      }
    } catch {
      job.listeners.delete(res);
    }
  }
  if (job.status === 'done' || job.status === 'error' || job.status === 'cancelled') {
    job.listeners.clear();
  }
}

function streamFileWithRange(req: express.Request, res: express.Response, filePath: string, mimeType: string) {
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const match = range.match(/bytes=(\d*)-(\d*)/);
    const start = match && match[1] ? parseInt(match[1], 10) : 0;
    const end = match && match[2] ? Math.min(parseInt(match[2], 10), fileSize - 1) : fileSize - 1;
    if (start >= fileSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': mimeType,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': mimeType,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(filePath).pipe(res);
  }
}

// Periodic cleanup of temp media older than 45 minutes
setInterval(() => {
  const cutoff = Date.now() - 45 * 60 * 1000;
  for (const [id, src] of sources.entries()) {
    if (src.createdAt < cutoff) {
      fs.rmSync(src.filePath, { force: true });
      if (src.thumbnailPath) fs.rmSync(src.thumbnailPath, { force: true });
      sources.delete(id);
    }
  }
  for (const [id, job] of jobs.entries()) {
    if (job.startedAt < cutoff && job.status !== 'converting') {
      if (job.outputPath) fs.rmSync(job.outputPath, { force: true });
      jobs.delete(id);
    }
  }
}, 10 * 60 * 1000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const upload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, TEMP_ROOT),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10);
        cb(null, `src_${crypto.randomUUID()}${ext}`);
      },
    }),
    limits: { fileSize: 500 * 1024 * 1024 },
  });

  // 1. Server hardware & codec capabilities
  app.get('/api/capabilities', async (_req, res) => {
    try {
      const caps = await detectServerCapabilities();
      res.json(caps);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Capability check failed' });
    }
  });

  // 2. Upload & probe media file
  app.post('/api/probe', upload.single('file'), async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: '请先选择需要转换的音视频文件' });
      return;
    }
    const sourceId = crypto.randomUUID();
    const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    try {
      const probe = await probeMediaFile(req.file.path, sourceId, originalName);
      res.json(probe);
    } catch (err) {
      fs.rmSync(req.file.path, { force: true });
      res.status(422).json({
        error: `无法解析该媒体文件，请确认文件完整有效 (${err instanceof Error ? err.message : 'ffprobe error'})`,
      });
    }
  });

  // 3. Generate real synthetic sample media via FFmpeg for immediate hands-on testing
  app.post('/api/sample', async (req, res) => {
    const kind = req.body?.kind === 'audio' ? 'audio' : 'video';
    const sourceId = crypto.randomUUID();
    try {
      if (kind === 'audio') {
        const outFile = resolveConfinedPath(`sample_${sourceId}.wav`);
        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-f',
            'lavfi',
            '-i',
            'sine=frequency=440:sample_rate=48000:duration=8',
            '-f',
            'lavfi',
            '-i',
            'sine=frequency=554.37:sample_rate=48000:duration=8',
            '-filter_complex',
            '[0:a][1:a]amerge=inputs=2,afade=t=in:ss=0:d=0.5,afade=t=out:st=7:d=1[a]',
            '-map',
            '[a]',
            '-c:a',
            'pcm_s16le',
            outFile,
          ],
          { timeout: 15000 }
        );
        const probe = await probeMediaFile(outFile, sourceId, 'PrismFlow_Studio_Sample_48kHz.wav');
        res.json(probe);
      } else {
        const outFile = resolveConfinedPath(`sample_${sourceId}.mp4`);
        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-f',
            'lavfi',
            '-i',
            'testsrc2=size=1280x720:rate=30:duration=6',
            '-f',
            'lavfi',
            '-i',
            'sine=frequency=440:sample_rate=48000:duration=6',
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-crf',
            '20',
            '-pix_fmt',
            'yuv420p',
            '-c:a',
            'aac',
            '-b:a',
            '192k',
            '-movflags',
            '+faststart',
            outFile,
          ],
          { timeout: 20000 }
        );
        const probe = await probeMediaFile(outFile, sourceId, 'PrismFlow_720p30_Demo_Clip.mp4');
        res.json(probe);
      }
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '生成测试样片失败' });
    }
  });

  // 4. Serve source thumbnail & preview
  app.get('/api/sources/:sourceId/thumbnail', (req, res) => {
    if (!UUID_REGEX.test(req.params.sourceId)) {
      res.status(400).end();
      return;
    }
    const src = sources.get(req.params.sourceId);
    if (!src?.thumbnailPath || !fs.existsSync(src.thumbnailPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'image/jpeg');
    fs.createReadStream(src.thumbnailPath).pipe(res);
  });

  app.get('/api/sources/:sourceId/preview', (req, res) => {
    if (!UUID_REGEX.test(req.params.sourceId)) {
      res.status(400).end();
      return;
    }
    const src = sources.get(req.params.sourceId);
    if (!src) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(src.originalName).replace('.', '').toLowerCase();
    streamFileWithRange(req, res, src.filePath, MIME_BY_FORMAT[ext] || 'application/octet-stream');
  });

  app.delete('/api/sources/:sourceId', (req, res) => {
    if (!UUID_REGEX.test(req.params.sourceId)) {
      res.status(400).json({ error: 'Invalid sourceId' });
      return;
    }
    const src = sources.get(req.params.sourceId);
    if (src) {
      fs.rmSync(src.filePath, { force: true });
      if (src.thumbnailPath) fs.rmSync(src.thumbnailPath, { force: true });
      sources.delete(req.params.sourceId);
    }
    res.json({ ok: true });
  });

  // 5. Start a real FFmpeg transcode job
  app.post('/api/convert', async (req, res) => {
    const { sourceId, config } = req.body as { sourceId?: string; config?: TranscodeConfig };
    if (!sourceId || !UUID_REGEX.test(sourceId)) {
      res.status(400).json({ error: '无效的源文件标识' });
      return;
    }
    const source = sources.get(sourceId);
    if (!source || !fs.existsSync(source.filePath)) {
      res.status(404).json({ error: '源文件不存在或已过期，请重新添加' });
      return;
    }
    if (!config || !ALLOWED_FORMATS.has(config.format)) {
      res.status(400).json({ error: '不支持的目标封装格式' });
      return;
    }

    const caps = await detectServerCapabilities();
    const jobId = crypto.randomUUID();
    const baseName = sanitizeDownloadName(source.originalName.replace(/\.[^.]+$/, ''));
    const outputFileName = `${baseName}.${config.format}`;
    const outputPath = resolveConfinedPath(`out_${jobId}.${config.format}`);

    const { args, actualEncoder, targetDuration } = buildFfmpegArgs(source, outputPath, config, caps);

    const job: TranscodeJob = {
      jobId,
      sourceId,
      status: 'converting',
      progress: 0,
      speed: '0.0x',
      etaSeconds: 0,
      startedAt: Date.now(),
      actualEncoder,
      outputPath,
      outputFileName,
      listeners: new Set(),
    };
    jobs.set(jobId, job);

    const proc = spawn('ffmpeg', args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    job.process = proc;

    let stderrTail = '';
    proc.stderr.on('data', (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString()).slice(-2000);
    });

    let progressBuffer = '';
    proc.stdout.on('data', (chunk: Buffer) => {
      progressBuffer += chunk.toString();
      const lines = progressBuffer.split('\n');
      progressBuffer = lines.pop() || '';
      for (const line of lines) {
        const [k, v] = line.split('=');
        if (!k || v === undefined) continue;
        const key = k.trim();
        const val = v.trim();
        if (key === 'out_time_us' || key === 'out_time_ms') {
          const outSec = Number(val) / 1_000_000;
          if (Number.isFinite(outSec) && targetDuration > 0) {
            job.progress = Math.min(99, Math.max(0, Math.round((outSec / targetDuration) * 100)));
          }
        } else if (key === 'speed') {
          job.speed = val.endsWith('x') ? val : `${val}x`;
          const speedNum = parseFloat(val);
          if (Number.isFinite(speedNum) && speedNum > 0 && targetDuration > 0) {
            const remainingMedia = targetDuration * (1 - job.progress / 100);
            job.etaSeconds = Math.max(0, Math.round(remainingMedia / speedNum));
          }
        } else if (key === 'progress' && val === 'continue') {
          emitJobEvent(job);
        }
      }
    });

    proc.on('close', (code) => {
      job.process = undefined;
      job.completedAt = Date.now();
      if (job.status === 'cancelled') {
        fs.rmSync(outputPath, { force: true });
        emitJobEvent(job);
        return;
      }
      if (code === 0 && fs.existsSync(outputPath)) {
        const stat = fs.statSync(outputPath);
        job.status = 'done';
        job.progress = 100;
        job.etaSeconds = 0;
        job.outputSize = stat.size;
      } else {
        fs.rmSync(outputPath, { force: true });
        job.status = 'error';
        const lines = stderrTail
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        job.errorMessage = lines[lines.length - 1] || `FFmpeg exited with code ${code}`;
      }
      emitJobEvent(job);
    });

    proc.on('error', (err) => {
      job.process = undefined;
      job.completedAt = Date.now();
      job.status = 'error';
      job.errorMessage = err.message;
      emitJobEvent(job);
    });

    res.json({
      jobId,
      actualEncoder,
      outputFileName,
    });
  });

  // 6. SSE Progress stream
  app.get('/api/jobs/:jobId/progress', (req, res) => {
    if (!UUID_REGEX.test(req.params.jobId)) {
      res.status(400).end();
      return;
    }
    const job = jobs.get(req.params.jobId);
    if (!job) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    job.listeners.add(res);
    emitJobEvent(job);

    req.on('close', () => {
      job.listeners.delete(res);
    });
  });

  // 6B. JSON status polling fallback for older browsers / restricted environments without SSE
  app.get('/api/jobs/:jobId/status', (req, res) => {
    if (!UUID_REGEX.test(req.params.jobId)) {
      res.status(400).json({ error: 'Invalid jobId' });
      return;
    }
    const job = jobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found' });
      return;
    }
    res.json({
      jobId: job.jobId,
      status: job.status,
      progress: job.progress,
      speed: job.speed,
      etaSeconds: job.etaSeconds,
      actualEncoder: job.actualEncoder,
      outputFileName: job.outputFileName,
      outputSize: job.outputSize,
      outputDownloadUrl: job.status === 'done' ? `/api/jobs/${job.jobId}/download` : undefined,
      outputPreviewUrl: job.status === 'done' ? `/api/jobs/${job.jobId}/preview` : undefined,
      errorMessage: job.errorMessage,
      elapsedMs: (job.completedAt || Date.now()) - job.startedAt,
    });
  });

  // 7. Cancel job
  app.post('/api/jobs/:jobId/cancel', (req, res) => {
    if (!UUID_REGEX.test(req.params.jobId)) {
      res.status(400).json({ error: 'Invalid jobId' });
      return;
    }
    const job = jobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found' });
      return;
    }
    job.status = 'cancelled';
    if (job.process) {
      job.process.kill('SIGKILL');
    }
    emitJobEvent(job);
    res.json({ ok: true });
  });

  // 8. Download & preview converted output
  app.get('/api/jobs/:jobId/download', (req, res) => {
    if (!UUID_REGEX.test(req.params.jobId)) {
      res.status(400).end();
      return;
    }
    const job = jobs.get(req.params.jobId);
    if (!job?.outputPath || !fs.existsSync(job.outputPath)) {
      res.status(404).json({ error: '输出文件不存在' });
      return;
    }
    const safeName = sanitizeDownloadName(job.outputFileName);
    const encodedName = encodeURIComponent(safeName);
    res.setHeader('Content-Disposition', `attachment; filename="prismflow_output${path.extname(safeName)}"; filename*=UTF-8''${encodedName}`);
    const ext = path.extname(safeName).replace('.', '').toLowerCase();
    res.setHeader('Content-Type', MIME_BY_FORMAT[ext] || 'application/octet-stream');
    fs.createReadStream(job.outputPath).pipe(res);
  });

  app.get('/api/jobs/:jobId/preview', (req, res) => {
    if (!UUID_REGEX.test(req.params.jobId)) {
      res.status(400).end();
      return;
    }
    const job = jobs.get(req.params.jobId);
    if (!job?.outputPath || !fs.existsSync(job.outputPath)) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(job.outputFileName).replace('.', '').toLowerCase();
    streamFileWithRange(req, res, job.outputPath, MIME_BY_FORMAT[ext] || 'application/octet-stream');
  });

  // 9. Batch ZIP download
  app.post('/api/batch-download', (req, res) => {
    const jobIds = Array.isArray(req.body?.jobIds) ? req.body.jobIds : [];
    const validJobs: TranscodeJob[] = [];
    for (const id of jobIds) {
      if (typeof id === 'string' && UUID_REGEX.test(id)) {
        const job = jobs.get(id);
        if (job?.status === 'done' && job.outputPath && fs.existsSync(job.outputPath)) {
          validJobs.push(job);
        }
      }
    }
    if (validJobs.length === 0) {
      res.status(400).json({ error: '没有可打包下载的已完成文件' });
      return;
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="PrismFlow_Batch_Export.zip"');
    const createArchive = ((archiverNs as unknown as { default?: unknown }).default ?? archiverNs) as (
      format: 'zip',
      options?: { zlib?: { level?: number } }
    ) => archiverNs.Archiver;
    const archive = createArchive('zip', { zlib: { level: 1 } });
    archive.on('error', () => res.status(500).end());
    archive.pipe(res);

    const usedNames = new Set<string>();
    for (const job of validJobs) {
      let entryName = sanitizeDownloadName(job.outputFileName);
      if (usedNames.has(entryName)) {
        const ext = path.extname(entryName);
        const base = entryName.slice(0, entryName.length - ext.length);
        entryName = `${base}_${job.jobId.slice(0, 6)}${ext}`;
      }
      usedNames.add(entryName);
      archive.file(job.outputPath!, { name: entryName });
    }
    void archive.finalize();
  });

  // Mount Vite in dev or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PrismFlow media server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PrismFlow server:', err);
  process.exit(1);
});
