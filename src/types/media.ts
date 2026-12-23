export type MediaCategory = 'video' | 'audio' | 'animated' | 'remux';

export type OutputFormat =
  | 'mp4'
  | 'mkv'
  | 'webm'
  | 'mov'
  | 'avi'
  | 'flv'
  | 'ts'
  | 'gif'
  | 'webp'
  | 'mp3'
  | 'flac'
  | 'wav'
  | 'm4a'
  | 'opus'
  | 'ogg'
  | 'aiff';

export type VideoCodec = 'h264' | 'hevc' | 'vp9' | 'av1' | 'prores' | 'copy';
export type AudioCodec = 'aac' | 'mp3' | 'opus' | 'flac' | 'pcm' | 'alac' | 'vorbis' | 'copy' | 'none';
export type QualityMode = 'crf' | 'bitrate' | 'targetSize';
export type EnginePreference = 'auto' | 'browser-gpu' | 'server-ffmpeg';
export type ServerHwPreference = 'auto' | 'nvenc' | 'qsv' | 'vaapi' | 'cpu';
export type ResolutionOption = 'original' | '3840x2160' | '2560x1440' | '1920x1080' | '1280x720' | '854x480' | '1080x1920';
export type RotationOption = '0' | '90' | '180' | '270' | 'hflip' | 'vflip';
export type EncodingSpeed = 'ultrafast' | 'fast' | 'medium' | 'slow';

export interface TranscodeConfig {
  format: OutputFormat;
  category: MediaCategory;
  engine: EnginePreference;
  serverHw: ServerHwPreference;
  videoCodec: VideoCodec;
  qualityMode: QualityMode;
  crf: number;
  videoBitrateKbps: number;
  targetSizeMb: number;
  encodingSpeed: EncodingSpeed;
  resolution: ResolutionOption;
  fps: number; // 0 = original
  rotation: RotationOption;
  compatibilityMode: boolean; // yuv420p + movflags faststart + Main L4.0
  legacyDeviceMode: boolean; // H.264 Baseline L3.1 for legacy Android/iOS/car players
  audioCodec: AudioCodec;
  audioBitrateKbps: number;
  audioSampleRate: number; // 0 = original
  audioChannels: number; // 0 = original, 1 = mono, 2 = stereo
  loudnessNormalize: boolean;
  volumeDb: number; // -20 to +20
  removeAudio: boolean;
  trimEnabled: boolean;
  trimStart: number; // seconds
  trimEnd: number; // seconds, 0 = end
  gifWidth: number;
  gifFps: number;
}

export interface MediaProbeInfo {
  sourceId: string;
  fileName: string;
  fileSize: number;
  container: string;
  duration: number;
  bitrateKbps: number;
  hasVideo: boolean;
  hasAudio: boolean;
  video?: {
    codec: string;
    profile?: string;
    width: number;
    height: number;
    fps: number;
    pixFmt?: string;
    bitrateKbps?: number;
  };
  audio?: {
    codec: string;
    sampleRate: number;
    channels: number;
    bitrateKbps?: number;
  };
  thumbnailUrl?: string;
  previewUrl?: string;
  localFile?: File;
}

export type JobStatus = 'probing' | 'ready' | 'queued' | 'converting' | 'done' | 'error' | 'cancelled';

export interface QueueItem {
  id: string;
  probe: MediaProbeInfo;
  config: TranscodeConfig;
  status: JobStatus;
  progress: number; // 0-100
  speed?: string; // e.g. "4.2x"
  etaSeconds?: number;
  elapsedMs?: number;
  engineUsed?: string;
  actualEncoder?: string;
  serverJobId?: string;
  outputFileName?: string;
  outputSize?: number;
  outputDownloadUrl?: string;
  outputPreviewUrl?: string;
  outputBlobUrl?: string;
  errorMessage?: string;
}

export interface SmartPreset {
  id: string;
  name: string;
  subtitle: string;
  category: MediaCategory;
  targetScenario: string;
  compatibilityNote: string;
  isCustom?: boolean;
  config: Partial<TranscodeConfig>;
}

export interface ServerCapabilities {
  ffmpegVersion: string;
  compiledHwAccels: string[];
  availableDevices: {
    nvidiaGpu: boolean;
    nvidiaGpuName?: string;
    vaapiDevice: boolean;
    qsvDevice: boolean;
  };
  encoders: {
    h264: boolean;
    hevc: boolean;
    vp9: boolean;
    av1: boolean;
    prores: boolean;
    h264_nvenc: boolean;
    hevc_nvenc: boolean;
    h264_qsv: boolean;
    h264_vaapi: boolean;
    aac: boolean;
    mp3: boolean;
    flac: boolean;
    opus: boolean;
  };
  cpuCores: number;
  platform: string;
}

export interface BrowserGpuCapabilities {
  webCodecsSupported: boolean;
  webGpuSupported: boolean;
  gpuVendor: string;
  gpuRenderer: string;
  hardwareEncoders: {
    h264: boolean;
    hevc: boolean;
    vp9: boolean;
    av1: boolean;
  };
  softwareEncoders: {
    h264: boolean;
    vp9: boolean;
  };
}
