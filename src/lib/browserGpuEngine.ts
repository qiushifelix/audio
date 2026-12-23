import { ArrayBufferTarget as Mp4Target, Muxer as Mp4Muxer } from 'mp4-muxer';
import { ArrayBufferTarget as WebmTarget, Muxer as WebmMuxer } from 'webm-muxer';
import type { BrowserGpuCapabilities, TranscodeConfig } from '../types/media';

export class GpuFallbackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GpuFallbackError';
  }
}

async function checkEncoderSupport(
  codec: string,
  hardwareAcceleration: 'prefer-hardware' | 'prefer-software'
): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoEncoder.isConfigSupported !== 'function') {
    return false;
  }
  try {
    const res = await VideoEncoder.isConfigSupported({
      codec,
      width: 1280,
      height: 720,
      bitrate: 3_000_000,
      framerate: 30,
      hardwareAcceleration,
    });
    return Boolean(res.supported);
  } catch {
    return false;
  }
}

export async function detectBrowserGpuCapabilities(): Promise<BrowserGpuCapabilities> {
  let gpuVendor = '未检测到独立图形信息';
  let gpuRenderer = '浏览器默认图形上下文';

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (gl) {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        gpuVendor = String(gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || gpuVendor);
        gpuRenderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || gpuRenderer);
      } else {
        gpuVendor = String(gl.getParameter(gl.VENDOR) || gpuVendor);
        gpuRenderer = String(gl.getParameter(gl.RENDERER) || gpuRenderer);
      }
    }
  } catch {
    // Ignore restricted WebGL environments
  }

  let webGpuSupported = false;
  try {
    const nav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown | null> } };
    if (nav.gpu) {
      const adapter = await nav.gpu.requestAdapter();
      webGpuSupported = Boolean(adapter);
    }
  } catch {
    webGpuSupported = false;
  }

  const webCodecsSupported = typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

  const [hwH264, hwHevc, hwVp9, hwAv1, swH264, swVp9] = await Promise.all([
    checkEncoderSupport('avc1.640028', 'prefer-hardware').then((ok) =>
      ok ? true : checkEncoderSupport('avc1.42001f', 'prefer-hardware')
    ),
    checkEncoderSupport('hvc1.1.6.L120.B0', 'prefer-hardware'),
    checkEncoderSupport('vp09.00.41.08', 'prefer-hardware'),
    checkEncoderSupport('av01.0.08M.08', 'prefer-hardware'),
    checkEncoderSupport('avc1.42001f', 'prefer-software'),
    checkEncoderSupport('vp09.00.41.08', 'prefer-software'),
  ]);

  return {
    webCodecsSupported,
    webGpuSupported,
    gpuVendor,
    gpuRenderer,
    hardwareEncoders: {
      h264: hwH264,
      hevc: hwHevc,
      vp9: hwVp9,
      av1: hwAv1,
    },
    softwareEncoders: {
      h264: swH264,
      vp9: swVp9,
    },
  };
}

export interface GpuBenchmarkResult {
  codecLabel: string;
  resolution: string;
  totalFrames: number;
  elapsedMs: number;
  fps: number;
  encodedBytes: number;
  hardwareAccelerated: boolean;
}

export async function runBrowserGpuBenchmark(
  onProgress?: (pct: number) => void
): Promise<GpuBenchmarkResult> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    throw new Error('当前浏览器不支持 WebCodecs GPU 硬件编码 API，请使用新版 Chrome / Edge / Safari。');
  }

  const width = 1280;
  const height = 720;
  const totalFrames = 90;
  let codec = 'avc1.640028';
  let codecLabel = 'H.264 High (avc1)';
  let hardwareAccelerated = true;

  const h264Hw = await checkEncoderSupport('avc1.640028', 'prefer-hardware');
  if (!h264Hw) {
    const h264BaseHw = await checkEncoderSupport('avc1.42001f', 'prefer-hardware');
    if (h264BaseHw) {
      codec = 'avc1.42001f';
      codecLabel = 'H.264 Baseline (avc1)';
    } else if (await checkEncoderSupport('vp09.00.41.08', 'prefer-hardware')) {
      codec = 'vp09.00.41.08';
      codecLabel = 'VP9 Hardware (vp09)';
    } else {
      codec = 'avc1.42001f';
      codecLabel = 'H.264 (Fallback)';
      hardwareAccelerated = false;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建 2D 渲染画布');

  let encodedBytes = 0;
  let encodeErr: Error | null = null;

  const encoder = new VideoEncoder({
    output: (chunk) => {
      encodedBytes += chunk.byteLength;
    },
    error: (err) => {
      encodeErr = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure({
    codec,
    width,
    height,
    bitrate: 5_000_000,
    framerate: 30,
    hardwareAcceleration: hardwareAccelerated ? 'prefer-hardware' : 'prefer-software',
  });

  const t0 = performance.now();

  for (let i = 0; i < totalFrames; i++) {
    if (encodeErr) throw encodeErr;
    const hue = (i * 4) % 360;
    ctx.fillStyle = '#0B0D11';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = `hsl(${hue}, 80%, 55%)`;
    ctx.fillRect((i * 12) % (width - 240), 180 + Math.sin(i * 0.25) * 120, 240, 140);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 42px monospace';
    ctx.fillText(`FRAME ${String(i + 1).padStart(3, '0')} / ${totalFrames}`, 64, 96);

    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1_000_000) / 30) });
    encoder.encode(frame, { keyFrame: i % 30 === 0 });
    frame.close();

    if (encoder.encodeQueueSize > 8) {
      await new Promise((r) => setTimeout(r, 0));
    }
    if (onProgress) onProgress(Math.round(((i + 1) / totalFrames) * 100));
  }

  await encoder.flush();
  encoder.close();
  if (encodeErr) throw encodeErr;

  const elapsedMs = Math.max(1, performance.now() - t0);
  const fps = Math.round((totalFrames / (elapsedMs / 1000)) * 10) / 10;

  return {
    codecLabel,
    resolution: `${width}×${height}`,
    totalFrames,
    elapsedMs: Math.round(elapsedMs),
    fps,
    encodedBytes,
    hardwareAccelerated,
  };
}

export function canUseBrowserGpuForConfig(
  config: TranscodeConfig,
  caps: BrowserGpuCapabilities | null
): boolean {
  if (!caps?.webCodecsSupported) return false;
  if (config.category !== 'video') return false;
  if (config.format !== 'mp4' && config.format !== 'webm') return false;
  if (config.videoCodec === 'copy' || config.videoCodec === 'prores') return false;
  if (config.loudnessNormalize) return false;
  if (config.format === 'mp4') {
    if (config.videoCodec === 'h264') return caps.hardwareEncoders.h264 || caps.softwareEncoders.h264;
    if (config.videoCodec === 'hevc') return caps.hardwareEncoders.hevc;
    if (config.videoCodec === 'av1') return caps.hardwareEncoders.av1;
    return false;
  }
  if (config.format === 'webm') {
    if (config.videoCodec === 'vp9') return caps.hardwareEncoders.vp9 || caps.softwareEncoders.vp9;
    if (config.videoCodec === 'av1') return caps.hardwareEncoders.av1;
    return false;
  }
  return false;
}

export interface BrowserGpuResult {
  blob: Blob;
  blobUrl: string;
  outputFileName: string;
  outputSize: number;
  actualEncoder: string;
  elapsedMs: number;
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new GpuFallbackError('浏览器原生解码器不支持该容器或编码，已自动切换至服务端 FFmpeg'));
    };
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = timeSec;
  });
}

export async function transcodeWithBrowserGpu(
  sourceUrl: string,
  originalFileName: string,
  config: TranscodeConfig,
  hasAudio: boolean,
  onProgress: (info: { progress: number; speed: string; etaSeconds: number }) => void,
  abortSignal?: AbortSignal
): Promise<BrowserGpuResult> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    throw new GpuFallbackError('当前浏览器不支持 WebCodecs GPU 硬件加速');
  }

  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = sourceUrl;

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new GpuFallbackError('加载视频元数据超时')), 12000);
    video.onloadeddata = () => {
      clearTimeout(timer);
      resolve();
    };
    video.onerror = () => {
      clearTimeout(timer);
      reject(new GpuFallbackError('浏览器无法直接解码该源格式，已切换至 FFmpeg 引擎'));
    };
  });

  const srcWidth = video.videoWidth;
  const srcHeight = video.videoHeight;
  const totalDuration = video.duration;
  if (!srcWidth || !srcHeight || !Number.isFinite(totalDuration) || totalDuration <= 0) {
    throw new GpuFallbackError('无法获取有效视频画面尺寸或时长');
  }

  // Compute output dimensions (must be even for H.264/HEVC)
  let outW = srcWidth;
  let outH = srcHeight;
  if (config.resolution !== 'original') {
    const [maxW, maxH] = config.resolution.split('x').map(Number);
    if (maxW && maxH) {
      const ratio = Math.min(maxW / srcWidth, maxH / srcHeight, 1);
      outW = Math.max(2, Math.floor((srcWidth * ratio) / 2) * 2);
      outH = Math.max(2, Math.floor((srcHeight * ratio) / 2) * 2);
    }
  } else {
    outW = Math.max(2, Math.floor(srcWidth / 2) * 2);
    outH = Math.max(2, Math.floor(srcHeight / 2) * 2);
  }

  const swapDims = config.rotation === '90' || config.rotation === '270';
  const canvasW = swapDims ? outH : outW;
  const canvasH = swapDims ? outW : outH;

  const trimStart = config.trimEnabled ? Math.max(0, Math.min(config.trimStart, totalDuration - 0.1)) : 0;
  const trimEnd =
    config.trimEnabled && config.trimEnd > trimStart
      ? Math.min(config.trimEnd, totalDuration)
      : totalDuration;
  const targetDuration = Math.max(0.1, trimEnd - trimStart);
  const fps = config.fps > 0 ? config.fps : 30;
  const totalFrames = Math.max(1, Math.floor(targetDuration * fps));

  // Select WebCodecs codec string
  let webCodec = 'avc1.640028';
  let muxVideoCodec: 'avc' | 'hevc' | 'av1' | 'V_VP9' | 'V_AV1' = 'avc';
  let encoderLabel = 'WebCodecs GPU H.264';

  if (config.format === 'mp4') {
    if (config.videoCodec === 'hevc') {
      webCodec = 'hvc1.1.6.L120.B0';
      muxVideoCodec = 'hevc';
      encoderLabel = 'WebCodecs GPU H.265';
    } else if (config.videoCodec === 'av1') {
      webCodec = 'av01.0.08M.08';
      muxVideoCodec = 'av1';
      encoderLabel = 'WebCodecs GPU AV1';
    } else {
      const highOk = await checkEncoderSupport('avc1.640028', 'prefer-hardware');
      webCodec = highOk ? 'avc1.640028' : 'avc1.42001f';
      muxVideoCodec = 'avc';
      encoderLabel = 'WebCodecs GPU H.264';
    }
  } else {
    if (config.videoCodec === 'av1') {
      webCodec = 'av01.0.08M.08';
      muxVideoCodec = 'V_AV1';
      encoderLabel = 'WebCodecs GPU AV1';
    } else {
      webCodec = 'vp09.00.41.08';
      muxVideoCodec = 'V_VP9';
      encoderLabel = 'WebCodecs GPU VP9';
    }
  }

  let targetVideoBps = 5_000_000;
  if (config.qualityMode === 'bitrate') {
    targetVideoBps = Math.max(300_000, config.videoBitrateKbps * 1000);
  } else if (config.qualityMode === 'targetSize') {
    const audioKbps = config.removeAudio || !hasAudio ? 0 : config.audioBitrateKbps;
    const totalKbps = Math.floor((config.targetSizeMb * 8192 * 0.92) / targetDuration);
    targetVideoBps = Math.max(250_000, (totalKbps - audioKbps) * 1000);
  } else {
    // Map CRF (14..38) to bitrate scaled by resolution
    const pixelFactor = (canvasW * canvasH) / (1920 * 1080);
    const qualityFactor = Math.pow(2, (23 - config.crf) / 6);
    targetVideoBps = Math.round(Math.max(400_000, Math.min(35_000_000, 5_500_000 * pixelFactor * qualityFactor)));
  }

  // Optional audio decoding via Web Audio API + AudioEncoder
  let decodedAudio: AudioBuffer | null = null;
  let audioEnabled = false;
  const audioCodecWeb = config.format === 'webm' ? 'opus' : 'mp4a.40.2';

  if (hasAudio && !config.removeAudio && config.audioCodec !== 'none' && typeof AudioEncoder !== 'undefined') {
    try {
      const audioSupport = await AudioEncoder.isConfigSupported({
        codec: audioCodecWeb,
        sampleRate: 48000,
        numberOfChannels: 2,
        bitrate: Math.max(64000, config.audioBitrateKbps * 1000),
      });
      if (audioSupport.supported) {
        const resp = await fetch(sourceUrl);
        const arrBuf = await resp.arrayBuffer();
        const audioCtx = new AudioContext({ sampleRate: 48000 });
        decodedAudio = await audioCtx.decodeAudioData(arrBuf);
        await audioCtx.close();
        audioEnabled = true;
      }
    } catch {
      decodedAudio = null;
      audioEnabled = false;
    }
  }

  // Create muxer
  const mp4Target = config.format === 'mp4' ? new Mp4Target() : null;
  const webmTarget = config.format === 'webm' ? new WebmTarget() : null;

  const mp4Muxer =
    config.format === 'mp4' && mp4Target
      ? new Mp4Muxer({
          target: mp4Target,
          video: {
            codec: muxVideoCodec as 'avc' | 'hevc' | 'av1',
            width: canvasW,
            height: canvasH,
          },
          audio: audioEnabled
            ? {
                codec: 'aac',
                numberOfChannels: Math.min(2, decodedAudio?.numberOfChannels || 2),
                sampleRate: decodedAudio?.sampleRate || 48000,
              }
            : undefined,
          fastStart: config.compatibilityMode ? 'in-memory' : false,
        })
      : null;

  const webmMuxer =
    config.format === 'webm' && webmTarget
      ? new WebmMuxer({
          target: webmTarget,
          video: {
            codec: muxVideoCodec as 'V_VP9' | 'V_AV1',
            width: canvasW,
            height: canvasH,
            frameRate: fps,
          },
          audio: audioEnabled
            ? {
                codec: 'A_OPUS',
                numberOfChannels: Math.min(2, decodedAudio?.numberOfChannels || 2),
                sampleRate: decodedAudio?.sampleRate || 48000,
              }
            : undefined,
        })
      : null;

  const encoderErrorRef: { current: Error | null } = { current: null };
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (mp4Muxer) mp4Muxer.addVideoChunk(chunk, meta);
      else if (webmMuxer) webmMuxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderErrorRef.current = err instanceof Error ? err : new Error(String(err));
    },
  });

  try {
    videoEncoder.configure({
      codec: webCodec,
      width: canvasW,
      height: canvasH,
      bitrate: targetVideoBps,
      framerate: fps,
      hardwareAcceleration: 'prefer-hardware',
    });
  } catch {
    throw new GpuFallbackError('GPU 硬件编码器不支持当前参数，已自动切换至 FFmpeg 服务端');
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new GpuFallbackError('无法初始化画布渲染器');

  const startWall = performance.now();

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    if (abortSignal?.aborted) {
      videoEncoder.close();
      throw new Error('已取消转换');
    }
    if (encoderErrorRef.current) {
      videoEncoder.close();
      throw new GpuFallbackError(encoderErrorRef.current.message);
    }

    const mediaTime = Math.min(trimEnd - 0.001, trimStart + frameIdx / fps);
    await seekVideo(video, mediaTime);

    ctx.save();
    ctx.clearRect(0, 0, canvasW, canvasH);
    ctx.translate(canvasW / 2, canvasH / 2);
    if (config.rotation === '90') ctx.rotate(Math.PI / 2);
    else if (config.rotation === '180') ctx.rotate(Math.PI);
    else if (config.rotation === '270') ctx.rotate(-Math.PI / 2);
    else if (config.rotation === 'hflip') ctx.scale(-1, 1);
    else if (config.rotation === 'vflip') ctx.scale(1, -1);

    ctx.drawImage(video, -outW / 2, -outH / 2, outW, outH);
    ctx.restore();

    const frame = new VideoFrame(canvas, {
      timestamp: Math.round((frameIdx * 1_000_000) / fps),
      duration: Math.round(1_000_000 / fps),
    });
    videoEncoder.encode(frame, { keyFrame: frameIdx % (fps * 2) === 0 });
    frame.close();

    if (videoEncoder.encodeQueueSize > 6) {
      await new Promise((r) => setTimeout(r, 0));
    }

    if (frameIdx % 4 === 0 || frameIdx === totalFrames - 1) {
      const elapsedSec = Math.max(0.05, (performance.now() - startWall) / 1000);
      const processedMediaSec = (frameIdx + 1) / fps;
      const speedVal = processedMediaSec / elapsedSec;
      const pct = Math.min(audioEnabled ? 92 : 99, Math.round(((frameIdx + 1) / totalFrames) * (audioEnabled ? 92 : 99)));
      const remainingSec = Math.max(0, Math.round((targetDuration - processedMediaSec) / Math.max(0.1, speedVal)));
      onProgress({
        progress: pct,
        speed: `${speedVal.toFixed(2)}x`,
        etaSeconds: remainingSec,
      });
    }
  }

  await videoEncoder.flush();
  videoEncoder.close();
  if (encoderErrorRef.current) throw new GpuFallbackError(encoderErrorRef.current.message);

  // Encode audio track if available
  if (audioEnabled && decodedAudio && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
    const channels = Math.min(2, decodedAudio.numberOfChannels);
    const sampleRate = decodedAudio.sampleRate;
    const startSample = Math.floor(trimStart * sampleRate);
    const endSample = Math.min(decodedAudio.length, Math.floor(trimEnd * sampleRate));
    const totalSamples = Math.max(0, endSample - startSample);

    if (totalSamples > 0) {
      const audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          if (mp4Muxer) mp4Muxer.addAudioChunk(chunk, meta);
          else if (webmMuxer) webmMuxer.addAudioChunk(chunk, meta);
        },
        error: () => {
          // Non-fatal audio encode issue
        },
      });
      audioEncoder.configure({
        codec: audioCodecWeb,
        numberOfChannels: channels,
        sampleRate,
        bitrate: Math.max(64000, config.audioBitrateKbps * 1000),
      });

      const chunkSize = 4096;
      const gainLinear = config.volumeDb !== 0 ? Math.pow(10, config.volumeDb / 20) : 1;

      for (let offset = 0; offset < totalSamples; offset += chunkSize) {
        const frames = Math.min(chunkSize, totalSamples - offset);
        const planar = new Float32Array(frames * channels);
        for (let ch = 0; ch < channels; ch++) {
          const chData = decodedAudio.getChannelData(ch);
          for (let i = 0; i < frames; i++) {
            const sample = chData[startSample + offset + i] * gainLinear;
            planar[ch * frames + i] = Math.max(-1, Math.min(1, sample));
          }
        }
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: frames,
          numberOfChannels: channels,
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }
      await audioEncoder.flush();
      audioEncoder.close();
    }
  }

  let buffer: ArrayBuffer;
  let mimeType: string;
  if (mp4Muxer && mp4Target) {
    mp4Muxer.finalize();
    buffer = mp4Target.buffer;
    mimeType = 'video/mp4';
  } else if (webmMuxer && webmTarget) {
    webmMuxer.finalize();
    buffer = webmTarget.buffer;
    mimeType = 'video/webm';
  } else {
    throw new GpuFallbackError('封装器初始化失败');
  }

  const blob = new Blob([buffer], { type: mimeType });
  const blobUrl = URL.createObjectURL(blob);
  const baseName = originalFileName.replace(/\.[^.]+$/, '') || 'output';
  const elapsedMs = Math.round(performance.now() - startWall);

  onProgress({ progress: 100, speed: `${(targetDuration / Math.max(0.05, elapsedMs / 1000)).toFixed(2)}x`, etaSeconds: 0 });

  return {
    blob,
    blobUrl,
    outputFileName: `${baseName}.${config.format}`,
    outputSize: blob.size,
    actualEncoder: encoderLabel,
    elapsedMs,
  };
}
