import type HlsType from 'hls.js';
import { filterAdsWithReport } from './m3u8';
import { buildSegmentCacheKey, readCachedSegment, touchMeta, putCachedSegmentResilient, loadCacheSettings, enforceQuota } from './video-cache';

/**
 * hls.js loader 工厂：在同一个 loader 里组合「广告过滤」与「片段缓存命中」。
 *
 * - manifest / level：走基类网络加载；blockAd 开启时在 onSuccess 里剔除
 *   片头插入的广告段（整段移除，保留 DISCONTINUITY 时间轴标记）；
 * - fragment：cache-first——本地缓存命中直接合成响应（不回源），未命中走基类。
 *   BYTERANGE 分片（原文件切片）不缓存、直接回源。
 *
 * 关键细节：缓存命中时用预取阶段记录的**真实耗时**（costMs）合成 hls.js 的
 * loader stats——如果让加载时长为 0，ABR 会把它当成无限带宽，错误地拉高码率。
 *
 * hls.js 对每次请求都会 new 一个 loader 实例，因此实例上的 destroyed 标记
 * 生命周期安全（abort/destroy 后不再回调，防孤儿 onSuccess）。
 */
interface LoaderOptions {
  proxyFallback?: boolean;
  onFragmentRoute?: (route: 'direct' | 'proxy') => void;
  cacheEnabled?: boolean;
  episodeKey?: string;
  blockAd?: boolean;
  /** 缓存命中探针（设置面板展示命中率用），可缺省 */
  onProbe?: (hit: boolean) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type HlsLoaderCtor = new (config: any) => any;

export function createHlsLoader(
  HlsCtor: typeof HlsType,
  options: LoaderOptions = {}
): HlsLoaderCtor {
  const { blockAd = false, onProbe, cacheEnabled = true, episodeKey, proxyFallback = false, onFragmentRoute } = options;
  let lastQuotaCheck = 0;

  return class CacheFirstHlsLoader extends (HlsCtor.DefaultConfig.loader as HlsLoaderCtor) {
    private destroyed = false;
    private fallbackController?: AbortController;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(config: any) {
      super(config);
      const networkLoad = this.load.bind(this);
      // A failed key/playlist/fragment must not force every subsequent fragment
      // through the tunnel. Relay only this one request and preserve HLS state.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const load = (context: any, config: any, callbacks: any) => {
        let relaying = false;
        const isRelay = /\/api\/proxy[?/]/.test(context.url);
        const isFragment = typeof context.frag?.sn === 'number';
        const playlist = context.type === 'manifest' || context.type === 'level';
        const originalSuccess = callbacks.onSuccess;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const success = (response: any, stats: any, ctx: any, details: any) => {
          if (this.destroyed) return;
          if (isFragment) onFragmentRoute?.(relaying || isRelay ? 'proxy' : 'direct');
          originalSuccess(response, stats, ctx, details);
        };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const fallback = (event: 'onError' | 'onTimeout', args: any[]) => {
          if (this.destroyed) return;
          if (!proxyFallback || relaying || isRelay || !/^https?:\/\//.test(context.url)) { callbacks[event]?.(...args); return; }
          relaying = true;
          const controller = this.fallbackController = new AbortController();
          const headers: Record<string, string> = {};
          if (context.rangeEnd) headers.Range = `bytes=${context.rangeStart || 0}-${context.rangeEnd - 1}`;
          const target = `/api/proxy?${playlist ? 'direct=1&' : ''}url=${encodeURIComponent(context.url)}`;
          void (async () => {
            try {
              this.stats.aborted = false;
              const res = await fetch(target, { headers, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]) });
              if (!res.ok) throw new Error(`中转 HTTP ${res.status}`);
              this.stats.loading.first = performance.now();
              const data = playlist ? await res.text() : await res.arrayBuffer();
              if (this.destroyed) return;
              this.stats.loading.end = performance.now();
              this.stats.loaded = this.stats.total = typeof data === 'string' ? data.length : data.byteLength;
              // Root-relative key/init URLs belong to the app proxy origin.
              success({url:playlist ? res.url || context.url : context.url,data},this.stats,context,res);
            } catch {
              if (!this.destroyed) callbacks[event]?.(...args);
            }
          })();
        };
        networkLoad(context, config, {
          ...callbacks,
          onSuccess: success,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onError: (...args: any[]) => fallback('onError', args),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onTimeout: (...args: any[]) => fallback('onTimeout', args),
        });
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      this.load = (context: any, config: any, callbacks: any) => {
        const isPlaylist = context.type === 'manifest' || context.type === 'level';

        // —— 播放列表：网络加载 + 可选广告过滤 ——
        if (isPlaylist) {
           
          if (blockAd) {
             
            const onSuccess = callbacks.onSuccess;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            callbacks.onSuccess = function (response: any, stats: any, ctx: any, networkDetails: any) {
              if (response.data && typeof response.data === 'string') {
                const filtered = filterAdsWithReport(response.data);
                response.data = filtered.content;
              }
              onSuccess(response, stats, ctx, networkDetails);
            };
          }
          load(context, config, callbacks);
          return;
        }

        // —— BYTERANGE 分片：整文件切片，无法独立缓存，直接回源 ——
        if (!cacheEnabled || context.rangeStart || context.rangeEnd) {
          load(context, config, callbacks);
          return;
        }

        // —— 片段：cache-first ——
        const key = buildSegmentCacheKey(context.url);
        readCachedSegment(key).then((hit) => {
          if (this.destroyed) return;
          if (hit) {
            void touchMeta(key);
            onProbe?.(true);
            const now = performance.now();
            Object.assign(this.stats, {
              loading: { start: now - hit.costMs, first: now - hit.costMs + 1, end: now },
              total: hit.data.byteLength,
              loaded: hit.data.byteLength,
            });
            callbacks.onSuccess({ url: context.url, data: hit.data }, this.stats, context, undefined);
            return;
          }
          onProbe?.(false);
           
          const onSuccess = callbacks.onSuccess;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          callbacks.onSuccess = (response: any, stats: any, ctx: any, networkDetails: any) => {
            // Reuse the bytes HLS has already downloaded instead of fetching them twice.
            if (!this.destroyed && episodeKey && response.data instanceof ArrayBuffer && typeof context.frag?.sn === 'number') {
              const settings = loadCacheSettings();
              if (settings.enabled) void putCachedSegmentResilient(key, response.data.slice(0), {
                episodeKey, index: context.frag.sn, costMs: Math.max(1, stats.loading.end - stats.loading.start), settings,
              }).then(() => {
                if (Date.now() - lastQuotaCheck > 30_000) {
                  lastQuotaCheck = Date.now();
                  void enforceQuota(settings);
                }
              });
            }
            if (!this.destroyed) onSuccess(response, stats, ctx, networkDetails);
          };
          load(context, config, callbacks);
        });
      };
    }

    abort(): void {
      this.destroyed = true;
      this.fallbackController?.abort();
      super.abort();
    }

    destroy(): void {
      this.destroyed = true;
      this.fallbackController?.abort();
      super.destroy?.();
    }
  };
}
