import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Film,
  FolderPlus,
  Loader2,
  MonitorDown,
  Music,
  Play,
  Sparkles,
  Trash2,
  Upload,
  WifiOff,
} from 'lucide-react';
import { InspectorPanel } from './components/InspectorPanel';
import { QueueRow } from './components/QueueRow';
import { PreviewCompareModal } from './components/PreviewCompareModal';
import { PresetsLibraryView } from './components/PresetsLibraryView';
import { HardwareDiagnosticsView } from './components/HardwareDiagnosticsView';
import { CliWorkshopView } from './components/CliWorkshopView';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import {
  canUseBrowserGpuForConfig,
  detectBrowserGpuCapabilities,
  GpuFallbackError,
  transcodeWithBrowserGpu,
} from './lib/browserGpuEngine';
import { DEFAULT_CONFIG, formatBytes, generateClientId, SMART_PRESETS } from './lib/presets';
import type {
  BrowserGpuCapabilities,
  MediaProbeInfo,
  QueueItem,
  ServerCapabilities,
  SmartPreset,
  TranscodeConfig,
} from './types/media';

type ActiveTab = 'workbench' | 'presets' | 'hardware' | 'cli';
type QueueFilter = 'all' | 'pending' | 'converting' | 'done';

const CUSTOM_PRESETS_KEY = 'prismflow_custom_presets_v1';

function loadCustomPresets(): SmartPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('workbench');
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [globalConfig, setGlobalConfig] = useState<TranscodeConfig>(DEFAULT_CONFIG);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [browserGpu, setBrowserGpu] = useState<BrowserGpuCapabilities | null>(null);
  const [serverCaps, setServerCaps] = useState<ServerCapabilities | null>(null);
  const [customPresets, setCustomPresets] = useState<SmartPreset[]>(loadCustomPresets);
  const [generatingSample, setGeneratingSample] = useState<'video' | 'audio' | null>(null);
  const [batchZipping, setBatchZipping] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { isInstallable, isInstalled, install: triggerDesktopInstall } = usePWAInstall();
  const isOnline = useOnlineStatus();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const eventSourcesRef = useRef<Map<string, EventSource>>(new Map());

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const refreshCapabilities = useCallback(async () => {
    const [gpuRes, serverRes] = await Promise.allSettled([
      detectBrowserGpuCapabilities(),
      fetch('/api/capabilities').then((r) => (r.ok ? r.json() : null)),
    ]);
    if (gpuRes.status === 'fulfilled') setBrowserGpu(gpuRes.value);
    if (serverRes.status === 'fulfilled' && serverRes.value) setServerCaps(serverRes.value);
  }, []);

  useEffect(() => {
    void refreshCapabilities();
  }, [refreshCapabilities]);

  // Keyboard shortcut Cmd/Ctrl + O to add files
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        fileInputRef.current?.click();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const selectedItem = useMemo(
    () => queue.find((item) => item.id === selectedId) || null,
    [queue, selectedId]
  );

  const activeConfig = selectedItem ? selectedItem.config : globalConfig;

  const allPresets = useMemo(
    () => [...customPresets, ...SMART_PRESETS],
    [customPresets]
  );

  const updateActiveConfig = useCallback(
    (patch: Partial<TranscodeConfig>) => {
      if (selectedId) {
        setQueue((prev) =>
          prev.map((item) =>
            item.id === selectedId
              ? {
                  ...item,
                  config: { ...item.config, ...patch },
                  status: item.status === 'done' || item.status === 'error' ? 'ready' : item.status,
                }
              : item
          )
        );
      } else {
        setGlobalConfig((prev) => ({ ...prev, ...patch }));
      }
    },
    [selectedId]
  );

  const handleApplyToAll = useCallback(() => {
    const cfg = selectedItem ? selectedItem.config : globalConfig;
    setGlobalConfig(cfg);
    setQueue((prev) =>
      prev.map((item) =>
        item.status === 'converting'
          ? item
          : {
              ...item,
              config: { ...cfg },
              status: item.status === 'done' || item.status === 'error' ? 'ready' : item.status,
            }
      )
    );
    showNotice('已将当前参数同步应用到队列中的所有文件');
  }, [selectedItem, globalConfig, showNotice]);

  const handleSaveCustomPreset = useCallback(
    (name: string) => {
      const cfg = selectedItem ? selectedItem.config : globalConfig;
      const newPreset: SmartPreset = {
        id: `custom-${Date.now()}`,
        name,
        subtitle: `${cfg.format.toUpperCase()} · ${
          cfg.category === 'audio' ? cfg.audioCodec.toUpperCase() : cfg.videoCodec.toUpperCase()
        } · ${cfg.resolution === 'original' ? '原画' : cfg.resolution}`,
        category: cfg.category,
        targetScenario: '用户自定义工作流预设',
        compatibilityNote: '保存在本地浏览器，可随时一键调用或同步至批量队列。',
        isCustom: true,
        config: { ...cfg },
      };
      const updated = [newPreset, ...customPresets];
      setCustomPresets(updated);
      try {
        localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage quota error
      }
      showNotice(`已保存预设「${name}」`);
    },
    [selectedItem, globalConfig, customPresets, showNotice]
  );

  const handleDeleteCustomPreset = useCallback(
    (id: string) => {
      const updated = customPresets.filter((p) => p.id !== id);
      setCustomPresets(updated);
      try {
        localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(updated));
      } catch {
        // Ignore
      }
    },
    [customPresets]
  );

  const addFilesToQueue = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      setActiveTab('workbench');

      for (const file of list) {
        const tempId = generateClientId();
        const localPreviewUrl = URL.createObjectURL(file);
        const placeholderProbe: MediaProbeInfo = {
          sourceId: '',
          fileName: file.name,
          fileSize: file.size,
          container: file.name.split('.').pop()?.toUpperCase() || 'MEDIA',
          duration: 0,
          bitrateKbps: 0,
          hasVideo: !file.type.startsWith('audio/'),
          hasAudio: true,
          previewUrl: localPreviewUrl,
          localFile: file,
        };

        const initialItem: QueueItem = {
          id: tempId,
          probe: placeholderProbe,
          config: { ...globalConfig },
          status: 'probing',
          progress: 0,
        };

        setQueue((prev) => [...prev, initialItem]);
        setSelectedId((prev) => prev || tempId);

        const formData = new FormData();
        formData.append('file', file);

        try {
          const resp = await fetch('/api/probe', { method: 'POST', body: formData });
          const data = await resp.json();
          if (!resp.ok) {
            throw new Error(data.error || '媒体解析失败');
          }
          const probed: MediaProbeInfo = {
            ...data,
            localFile: file,
          };

          // Smart auto-adjust if user drops audio-only file while config is video
          setQueue((prev) =>
            prev.map((item) => {
              if (item.id !== tempId) return item;
              const autoCfg: TranscodeConfig =
                !probed.hasVideo && item.config.category !== 'audio'
                  ? {
                      ...item.config,
                      category: 'audio',
                      format: 'mp3',
                      audioCodec: 'mp3',
                      audioBitrateKbps: 320,
                    }
                  : item.config;
              return {
                ...item,
                probe: probed,
                config: autoCfg,
                status: 'ready',
              };
            })
          );
        } catch (err) {
          setQueue((prev) =>
            prev.map((item) =>
              item.id === tempId
                ? {
                    ...item,
                    status: 'error',
                    errorMessage: err instanceof Error ? err.message : '解析文件失败',
                  }
                : item
            )
          );
        }
      }
    },
    [globalConfig]
  );

  const handleGenerateSample = async (kind: 'video' | 'audio') => {
    setGeneratingSample(kind);
    try {
      const resp = await fetch('/api/sample', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || '生成样片失败');

      const newId = generateClientId();
      const cfg: TranscodeConfig =
        kind === 'audio'
          ? {
              ...globalConfig,
              category: 'audio',
              format: 'mp3',
              audioCodec: 'mp3',
              audioBitrateKbps: 320,
            }
          : { ...globalConfig };

      const item: QueueItem = {
        id: newId,
        probe: data,
        config: cfg,
        status: 'ready',
        progress: 0,
      };
      setQueue((prev) => [...prev, item]);
      setSelectedId(newId);
      showNotice(kind === 'video' ? '已生成 720p30 测试视频样片，点击「转换」即可体验' : '已生成 48kHz 无损 WAV 测试音频');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : '生成样片失败');
    } finally {
      setGeneratingSample(null);
    }
  };

  const runServerTranscode = useCallback(async (item: QueueItem) => {
    setQueue((prev) =>
      prev.map((q) =>
        q.id === item.id
          ? {
              ...q,
              status: 'converting',
              progress: 1,
              speed: '启动中',
              engineUsed: 'FFmpeg 服务端引擎',
              errorMessage: undefined,
            }
          : q
      )
    );

    const resp = await fetch('/api/convert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sourceId: item.probe.sourceId,
        config: item.config,
      }),
    });

    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || '启动服务端转码失败');
    }

    const serverJobId: string = data.jobId;
    setQueue((prev) =>
      prev.map((q) =>
        q.id === item.id
          ? {
              ...q,
              serverJobId,
              actualEncoder: data.actualEncoder,
              outputFileName: data.outputFileName,
            }
          : q
      )
    );

    const applyStatusPayload = (payload: Record<string, unknown>) => {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? {
                ...q,
                status: payload.status as QueueItem['status'],
                progress: typeof payload.progress === 'number' ? payload.progress : q.progress,
                speed: typeof payload.speed === 'string' ? payload.speed : q.speed,
                etaSeconds: typeof payload.etaSeconds === 'number' ? payload.etaSeconds : q.etaSeconds,
                actualEncoder: typeof payload.actualEncoder === 'string' ? payload.actualEncoder : q.actualEncoder,
                outputFileName: typeof payload.outputFileName === 'string' ? payload.outputFileName : q.outputFileName,
                outputSize: typeof payload.outputSize === 'number' ? payload.outputSize : q.outputSize,
                outputDownloadUrl: typeof payload.outputDownloadUrl === 'string' ? payload.outputDownloadUrl : undefined,
                outputPreviewUrl: typeof payload.outputPreviewUrl === 'string' ? payload.outputPreviewUrl : undefined,
                outputBlobUrl: undefined,
                elapsedMs: typeof payload.elapsedMs === 'number' ? payload.elapsedMs : q.elapsedMs,
                errorMessage: typeof payload.errorMessage === 'string' ? payload.errorMessage : undefined,
              }
            : q
        )
      );
    };

    // Universal polling fallback for older browsers/WebViews where EventSource is unavailable or drops
    const pollUntilDone = async () => {
      while (true) {
        await new Promise((r) => setTimeout(r, 450));
        const r = await fetch(`/api/jobs/${serverJobId}/status`);
        if (!r.ok) return;
        const payload = await r.json();
        applyStatusPayload(payload);
        if (payload.status === 'done' || payload.status === 'cancelled') return;
        if (payload.status === 'error') throw new Error(payload.errorMessage || '转码失败');
      }
    };

    if (typeof EventSource === 'undefined') {
      await pollUntilDone();
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const es = new EventSource(`/api/jobs/${serverJobId}/progress`);
      eventSourcesRef.current.set(item.id, es);
      let settled = false;

      es.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          applyStatusPayload(payload);

          if (payload.status === 'done' || payload.status === 'cancelled') {
            settled = true;
            es.close();
            eventSourcesRef.current.delete(item.id);
            resolve();
          } else if (payload.status === 'error') {
            settled = true;
            es.close();
            eventSourcesRef.current.delete(item.id);
            reject(new Error(payload.errorMessage || '转码失败'));
          }
        } catch {
          // Ignore malformed SSE event
        }
      };

      es.onerror = () => {
        es.close();
        eventSourcesRef.current.delete(item.id);
        if (!settled) {
          void pollUntilDone().then(resolve).catch(reject);
        }
      };
    });
  }, []);

  const startItemConversion = useCallback(
    async (itemId: string) => {
      const item = queue.find((q) => q.id === itemId);
      if (!item || item.status === 'probing' || item.status === 'converting') return;

      const tryBrowserGpu =
        (item.config.engine === 'browser-gpu' ||
          (item.config.engine === 'auto' &&
            item.probe.hasVideo &&
            canUseBrowserGpuForConfig(item.config, browserGpu))) &&
        Boolean(item.probe.previewUrl);

      if (tryBrowserGpu) {
        const controller = new AbortController();
        abortControllersRef.current.set(item.id, controller);

        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'converting',
                  progress: 1,
                  speed: 'GPU 初始化',
                  engineUsed: '本机 GPU WebCodecs',
                  actualEncoder: `本机 GPU (${item.config.videoCodec.toUpperCase()})`,
                  errorMessage: undefined,
                }
              : q
          )
        );

        try {
          const sourceUrl = item.probe.localFile
            ? URL.createObjectURL(item.probe.localFile)
            : item.probe.previewUrl!;
          const result = await transcodeWithBrowserGpu(
            sourceUrl,
            item.probe.fileName,
            item.config,
            item.probe.hasAudio,
            ({ progress, speed, etaSeconds }) => {
              setQueue((prev) =>
                prev.map((q) =>
                  q.id === item.id ? { ...q, progress, speed, etaSeconds } : q
                )
              );
            },
            controller.signal
          );
          if (item.probe.localFile) URL.revokeObjectURL(sourceUrl);

          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    status: 'done',
                    progress: 100,
                    etaSeconds: 0,
                    actualEncoder: result.actualEncoder,
                    outputFileName: result.outputFileName,
                    outputSize: result.outputSize,
                    outputBlobUrl: result.blobUrl,
                    outputPreviewUrl: result.blobUrl,
                    outputDownloadUrl: result.blobUrl,
                    elapsedMs: result.elapsedMs,
                  }
                : q
            )
          );
          abortControllersRef.current.delete(item.id);
          return;
        } catch (err) {
          abortControllersRef.current.delete(item.id);
          if (controller.signal.aborted) {
            setQueue((prev) =>
              prev.map((q) => (q.id === item.id ? { ...q, status: 'cancelled' } : q))
            );
            return;
          }
          // Seamless fallback to server FFmpeg when browser GPU cannot decode container/codec
          if (err instanceof GpuFallbackError && item.probe.sourceId) {
            showNotice(`${err.message}，已无缝切至服务端 FFmpeg 继续转换`);
          } else if (!item.probe.sourceId) {
            setQueue((prev) =>
              prev.map((q) =>
                q.id === item.id
                  ? { ...q, status: 'error', errorMessage: err instanceof Error ? err.message : '转换失败' }
                  : q
              )
            );
            return;
          }
        }
      }

      // Server FFmpeg execution
      try {
        await runServerTranscode(item);
      } catch (err) {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'error',
                  errorMessage: err instanceof Error ? err.message : '转码失败',
                }
              : q
          )
        );
      }
    },
    [queue, browserGpu, runServerTranscode, showNotice]
  );

  const handleStartAll = async () => {
    const pending = queue.filter((q) => q.status === 'ready' || q.status === 'error' || q.status === 'cancelled');
    if (pending.length === 0) return;

    setQueue((prev) =>
      prev.map((q) =>
        pending.some((p) => p.id === q.id) ? { ...q, status: 'queued' } : q
      )
    );

    // Run up to 2 conversions concurrently for optimal throughput
    const ids = pending.map((p) => p.id);
    const workers = [0, 1].map(async () => {
      while (ids.length > 0) {
        const nextId = ids.shift();
        if (nextId) {
          await startItemConversion(nextId);
        }
      }
    });
    await Promise.all(workers);
  };

  const handleCancelItem = async (item: QueueItem) => {
    const controller = abortControllersRef.current.get(item.id);
    if (controller) {
      controller.abort();
      abortControllersRef.current.delete(item.id);
    }
    const es = eventSourcesRef.current.get(item.id);
    if (es) {
      es.close();
      eventSourcesRef.current.delete(item.id);
    }
    if (item.serverJobId) {
      await fetch(`/api/jobs/${item.serverJobId}/cancel`, { method: 'POST' }).catch(() => {});
    }
    setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'cancelled' } : q)));
  };

  const handleRemoveItem = async (item: QueueItem) => {
    if (item.status === 'converting') {
      await handleCancelItem(item);
    }
    if (item.outputBlobUrl) URL.revokeObjectURL(item.outputBlobUrl);
    if (item.probe.sourceId) {
      void fetch(`/api/sources/${item.probe.sourceId}`, { method: 'DELETE' }).catch(() => {});
    }
    setQueue((prev) => {
      const next = prev.filter((q) => q.id !== item.id);
      if (selectedId === item.id) {
        setSelectedId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleClearCompleted = () => {
    const completed = queue.filter((q) => q.status === 'done');
    completed.forEach((c) => {
      if (c.outputBlobUrl) URL.revokeObjectURL(c.outputBlobUrl);
    });
    setQueue((prev) => {
      const next = prev.filter((q) => q.status !== 'done');
      if (selectedId && !next.some((n) => n.id === selectedId)) {
        setSelectedId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleBatchZipDownload = async () => {
    const serverDoneIds = queue
      .filter((q) => q.status === 'done' && q.serverJobId && !q.outputBlobUrl)
      .map((q) => q.serverJobId!);
    const localDoneItems = queue.filter((q) => q.status === 'done' && q.outputBlobUrl);

    if (serverDoneIds.length === 0 && localDoneItems.length === 0) return;

    // Trigger direct downloads for browser-local GPU blobs
    for (const loc of localDoneItems) {
      const a = document.createElement('a');
      a.href = loc.outputBlobUrl!;
      a.download = loc.outputFileName || 'output.mp4';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }

    if (serverDoneIds.length > 0) {
      setBatchZipping(true);
      try {
        const resp = await fetch('/api/batch-download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jobIds: serverDoneIds }),
        });
        if (!resp.ok) throw new Error('打包下载失败');
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'PrismFlow_Batch_Export.zip';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : '打包下载失败');
      } finally {
        setBatchZipping(false);
      }
    }
  };

  const handleApplyPresetFromLibrary = (preset: SmartPreset, applyToAll: boolean) => {
    const merged: TranscodeConfig = { ...DEFAULT_CONFIG, ...preset.config };
    setGlobalConfig(merged);
    if (applyToAll) {
      setQueue((prev) =>
        prev.map((q) =>
          q.status === 'converting'
            ? q
            : { ...q, config: { ...merged }, status: q.status === 'done' ? 'ready' : q.status }
        )
      );
      showNotice(`已将预设「${preset.name}」应用到全部队列文件`);
    } else if (selectedId) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === selectedId
            ? { ...q, config: { ...merged }, status: q.status === 'done' ? 'ready' : q.status }
            : q
        )
      );
      showNotice(`已为当前文件应用预设「${preset.name}」`);
    } else {
      showNotice(`已切换全局默认预设为「${preset.name}」`);
    }
    setActiveTab('workbench');
  };

  const filteredQueue = useMemo(() => {
    return queue.filter((item) => {
      if (queueFilter === 'pending') return ['probing', 'ready', 'queued', 'cancelled', 'error'].includes(item.status);
      if (queueFilter === 'converting') return item.status === 'converting';
      if (queueFilter === 'done') return item.status === 'done';
      return true;
    });
  }, [queue, queueFilter]);

  const counts = useMemo(() => {
    const done = queue.filter((q) => q.status === 'done').length;
    const converting = queue.filter((q) => q.status === 'converting').length;
    const ready = queue.filter((q) => ['ready', 'error', 'cancelled'].includes(q.status)).length;
    const totalInputBytes = queue.reduce((acc, q) => acc + q.probe.fileSize, 0);
    const totalOutputBytes = queue.reduce((acc, q) => acc + (q.outputSize || 0), 0);
    return { done, converting, ready, totalInputBytes, totalOutputBytes };
  }, [queue]);

  const previewItem = useMemo(
    () => queue.find((q) => q.id === previewItemId) || null,
    [queue, previewItemId]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0D11] text-[#E6EAF2]">
      {/* Hidden Global File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,audio/*,.mkv,.flv,.avi,.ts,.mov,.m4v,.webm,.flac,.wav,.ogg,.opus,.m4a,.aiff,.wma"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            void addFilesToQueue(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top Bar Contract: 1-row, 3 zones separated by gap-8 */}
      <header className="h-14 px-6 border-b border-[#242B38] bg-[#0B0D11] flex items-center justify-between gap-8 sticky top-0 z-30">
        {/* Zone 1: Brand wordmark (single text element, no subtitle chips) */}
        <button
          type="button"
          onClick={() => setActiveTab('workbench')}
          className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-amber-400 transition-colors"
        >
          PrismFlow
        </button>

        {/* Zone 2: 4 clean single-line navigation links */}
        <nav className="flex items-center gap-6 overflow-x-auto">
          {(
            [
              { id: 'workbench', label: '转码工作台' },
              { id: 'presets', label: '场景预设库' },
              { id: 'hardware', label: '硬件加速' },
              { id: 'cli', label: '命令行工坊' },
            ] as { id: ActiveTab; label: string }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`h-14 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-amber-500 text-white'
                    : 'border-transparent text-[#8A94A6] hover:text-[#E2E8F0]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-4 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            添加媒体文件
          </button>
        </div>
      </header>

      {/* Transient Feedback Notice */}
      {notice && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg bg-[#191E29] border border-amber-500/40 text-xs text-[#F1F5F9] shadow-xl">
          {notice}
        </div>
      )}

      {/* Offline Connectivity Indicator */}
      {!isOnline && (
        <div className="fixed bottom-5 left-5 z-50 px-3.5 py-2 rounded-lg bg-amber-500 text-[#0B0D11] text-xs font-semibold flex items-center gap-2 shadow-lg">
          <WifiOff className="w-3.5 h-3.5" />
          离线模式：本机 GPU WebCodecs 转码仍可继续使用
        </div>
      )}

      {/* Main Content Viewport */}
      {activeTab === 'workbench' && (
        <main className="flex-1 flex flex-col lg:flex-row min-h-[calc(100vh-3.5rem)]">
          {/* Left/Center Queue Workspace */}
          <div
            className={`flex-1 flex flex-col min-w-0 transition-colors ${
              isDragging ? 'bg-amber-500/5' : ''
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget === e.target) setIsDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void addFilesToQueue(e.dataTransfer.files);
              }
            }}
          >
            {/* Workspace Action Toolbar */}
            <div className="px-5 py-3 border-b border-[#242B38] bg-[#0E1117] flex flex-wrap items-center justify-between gap-3">
              {/* Filter Segmented Control */}
              <div className="flex items-center gap-1 p-1 bg-[#0B0D11] border border-[#1E2430] rounded-md">
                {(
                  [
                    { id: 'all', label: `全部 (${queue.length})` },
                    { id: 'pending', label: `待处理 (${counts.ready})` },
                    { id: 'converting', label: `转换中 (${counts.converting})` },
                    { id: 'done', label: `已完成 (${counts.done})` },
                  ] as { id: QueueFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setQueueFilter(f.id)}
                    className={`h-7 px-2.5 rounded text-xs font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                      queueFilter === f.id
                        ? 'bg-[#1D2433] text-amber-400'
                        : 'text-[#8A94A6] hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Batch Queue Actions */}
              <div className="flex items-center gap-2 flex-wrap">
                {isInstallable && !isInstalled && (
                  <button
                    type="button"
                    onClick={() => void triggerDesktopInstall()}
                    className="h-8 px-3 rounded-md bg-[#131720] hover:bg-[#1C2230] border border-[#242B38] text-xs font-medium text-amber-300 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <MonitorDown className="w-3.5 h-3.5" />
                    安装桌面版
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleGenerateSample('video')}
                  disabled={generatingSample !== null}
                  className="h-8 px-3 rounded-md bg-[#131720] hover:bg-[#1C2230] border border-[#242B38] text-xs font-medium text-[#CBD5E1] hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  {generatingSample === 'video' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  ) : (
                    <Film className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  测试视频样片
                </button>

                {counts.done > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleBatchZipDownload()}
                      disabled={batchZipping}
                      className="h-8 px-3 rounded-md bg-[#131720] hover:bg-[#1C2230] border border-[#242B38] text-xs font-medium text-emerald-400 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                    >
                      {batchZipping ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Archive className="w-3.5 h-3.5" />
                      )}
                      批量导出 ({counts.done})
                    </button>

                    <button
                      type="button"
                      onClick={handleClearCompleted}
                      className="h-8 px-2.5 rounded-md text-xs text-[#8A94A6] hover:text-white hover:bg-[#191E29] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      清空已完成
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => void handleStartAll()}
                  disabled={counts.ready === 0}
                  className="h-8 px-3.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-35 disabled:cursor-not-allowed text-[#0B0D11] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  全部开始转换
                </button>
              </div>
            </div>

            {/* Empty State Studio Hero Canvas OR Active Media Queue */}
            {queue.length === 0 ? (
              <div className="flex-1 flex flex-col justify-center p-6 xl:p-8 max-w-4xl mx-auto w-full space-y-5">
                {/* Signature Studio Hardware Hero Dropzone */}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`relative rounded-xl overflow-hidden border transition-all cursor-pointer group ${
                    isDragging
                      ? 'border-amber-500 ring-2 ring-amber-500/30'
                      : 'border-[#262E3D] hover:border-amber-500/50'
                  }`}
                >
                  {/* Bespoke Studio Visual Backdrop + Calibrated Scrim */}
                  <div className="absolute inset-0 bg-[#0E1118]">
                    <img
                      src="/src/assets/images/studio_optical_prism_1797997130969.jpg"
                      alt="PrismFlow 专业音视频转码控制台"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-right opacity-85 group-hover:scale-[1.015] transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D11] via-[#0B0D11]/90 to-[#0B0D11]/25" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D11]/85 via-transparent to-transparent" />
                  </div>

                  {/* Hero Foreground Content */}
                  <div className="relative z-10 p-8 sm:p-10 max-w-xl">
                    <div className="flex items-center gap-2 text-xs font-mono text-amber-400 mb-3">
                      <Upload className="w-3.5 h-3.5" />
                      <span>拖拽任意音视频文件到此处，或点击导入</span>
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight leading-snug text-balance">
                      专业级全格式音视频转码与 GPU 硬件加速
                    </h1>

                    <p className="text-sm text-[#B4BECE] mt-3 leading-relaxed">
                      原生支持 MP4、MKV、MOV ProRes、WebM、TS、FLAC、WAV、MP3、OPUS 与高画质 GIF/WebP。自动匹配本机 GPU 硬编与全兼容 FFmpeg 引擎，老旧设备与低系统版本同样流畅运行。
                    </p>

                    <div
                      className="mt-6 flex flex-wrap items-center gap-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-10 px-5 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-sm font-semibold shadow-lg shadow-amber-500/15 transition-colors whitespace-nowrap"
                      >
                        选择本地音视频文件
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGenerateSample('video')}
                        disabled={generatingSample !== null}
                        className="h-10 px-4 rounded-md bg-[#161B26]/90 hover:bg-[#202838] border border-[#323C4F] text-[#F1F5F9] text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap backdrop-blur-sm"
                      >
                        {generatingSample === 'video' ? (
                          <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-amber-400" />
                        )}
                        生成测试视频
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGenerateSample('audio')}
                        disabled={generatingSample !== null}
                        className="h-10 px-4 rounded-md bg-[#161B26]/90 hover:bg-[#202838] border border-[#323C4F] text-[#F1F5F9] text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap backdrop-blur-sm"
                      >
                        {generatingSample === 'audio' ? (
                          <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                        ) : (
                          <Music className="w-4 h-4 text-amber-400" />
                        )}
                        生成无损 WAV
                      </button>
                    </div>

                    {/* Clean unboxed capabilities footer line */}
                    <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-[#94A3B8]">
                      <span>
                        {browserGpu?.hardwareEncoders.h264
                          ? `本机 GPU 硬编就绪`
                          : '双引擎渐进兼容就绪'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>ES2019 低门槛兼容</span>
                      <span aria-hidden="true">·</span>
                      <span>无损极速直通</span>
                      <span aria-hidden="true">·</span>
                      <span>Ctrl/⌘+O 快速导入</span>
                    </div>
                  </div>
                </div>

                {/* 4-Column Quick-Start Compatibility Scenarios */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                  {[
                    {
                      presetId: 'wechat-universal',
                      title: '微信 / 全平台零黑屏',
                      spec: 'MP4 · H.264 Main L4.0',
                    },
                    {
                      presetId: 'lossless-remux-mp4',
                      title: '无损极速转封装',
                      spec: 'Stream Copy · 0 损耗',
                    },
                    {
                      presetId: 'target-size-10mb',
                      title: '精准压制至 10MB',
                      spec: '智能码率 · 邮件/社群',
                    },
                    {
                      presetId: 'legacy-low-sdk-mp4',
                      title: '旧设备 / 低版本通用',
                      spec: 'Baseline L3.1 · 车载/老机',
                    },
                  ].map((card) => {
                    const preset = SMART_PRESETS.find((p) => p.id === card.presetId);
                    const isSelected =
                      preset &&
                      activeConfig.format === preset.config.format &&
                      activeConfig.videoCodec === preset.config.videoCodec &&
                      Boolean(activeConfig.legacyDeviceMode) === Boolean(preset.config.legacyDeviceMode) &&
                      activeConfig.qualityMode === (preset.config.qualityMode || activeConfig.qualityMode);
                    return (
                      <button
                        key={card.presetId}
                        type="button"
                        onClick={() => {
                          if (preset) {
                            const merged = { ...DEFAULT_CONFIG, ...preset.config };
                            setGlobalConfig(merged);
                            showNotice(`已切换至「${preset.name}」，导入文件即可转换`);
                          }
                        }}
                        className={`p-3.5 rounded-lg border text-left transition-colors ${
                          isSelected
                            ? 'bg-amber-500/10 border-amber-500/60'
                            : 'bg-[#121620] border-[#242B38] hover:border-[#364154] hover:bg-[#161B26]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[#F1F5F9] truncate">{card.title}</div>
                        <div className="text-[11px] font-mono text-[#8A94A6] mt-1 truncate">{card.spec}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col">
                {/* Compact Add-More Strip */}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`mx-5 mt-4 mb-2 px-4 py-2.5 rounded-md border border-dashed flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                    isDragging
                      ? 'border-amber-500 bg-amber-500/10'
                      : 'border-[#242B38] bg-[#11151D] hover:border-[#3A4559]'
                  }`}
                >
                  <span className="text-xs text-[#94A3B8] flex items-center gap-2">
                    <Upload className="w-3.5 h-3.5 text-amber-400" />
                    继续拖拽文件或点击此处批量追加到转码队列
                  </span>
                  <span className="text-xs font-mono text-[#64748B] tabular-nums hidden sm:inline">
                    总输入 {formatBytes(counts.totalInputBytes)}
                    {counts.totalOutputBytes > 0 ? ` · 已输出 ${formatBytes(counts.totalOutputBytes)}` : ''}
                  </span>
                </div>

                {/* Queue List */}
                <div className="flex-1 overflow-y-auto">
                  {filteredQueue.length === 0 ? (
                    <div className="py-16 text-center text-xs text-[#64748B]">
                      当前筛选条件下暂无任务
                    </div>
                  ) : (
                    filteredQueue.map((item) => (
                      <QueueRow
                        key={item.id}
                        item={item}
                        selected={item.id === selectedId}
                        onSelect={() => setSelectedId(item.id)}
                        onStart={() => void startItemConversion(item.id)}
                        onCancel={() => void handleCancelItem(item)}
                        onPreview={() => setPreviewItemId(item.id)}
                        onRemove={() => void handleRemoveItem(item)}
                      />
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Studio Inspector */}
          <InspectorPanel
            config={activeConfig}
            selectedFileName={selectedItem?.probe.fileName}
            selectedDuration={selectedItem?.probe.duration}
            queueCount={queue.length}
            browserGpu={browserGpu}
            serverCaps={serverCaps}
            onChange={updateActiveConfig}
            onApplyToAll={handleApplyToAll}
            onSaveCustomPreset={handleSaveCustomPreset}
          />
        </main>
      )}

      {activeTab === 'presets' && (
        <main className="flex-1">
          <PresetsLibraryView
            presets={allPresets}
            onApplyPreset={handleApplyPresetFromLibrary}
            onDeleteCustomPreset={handleDeleteCustomPreset}
          />
        </main>
      )}

      {activeTab === 'hardware' && (
        <main className="flex-1">
          <HardwareDiagnosticsView
            browserGpu={browserGpu}
            serverCaps={serverCaps}
            onRefresh={refreshCapabilities}
          />
        </main>
      )}

      {activeTab === 'cli' && (
        <main className="flex-1">
          <CliWorkshopView
            config={activeConfig}
            sampleFileName={selectedItem?.probe.fileName || 'input_video.mkv'}
          />
        </main>
      )}

      {/* Source vs Output Playback & Comparison Modal */}
      <PreviewCompareModal item={previewItem} onClose={() => setPreviewItemId(null)} />
    </div>
  );
}
