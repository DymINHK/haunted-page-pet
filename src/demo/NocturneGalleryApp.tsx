import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FunPetWidget, { type ApiTelemetryEvent } from '../components/FunPetWidget';
import {
  HAUNTED_THEMES,
  getThemeLabel,
  type FunTheme,
} from '../lib/fun-themes';
import { attachBuiltInSprites } from '../components/pet-sprites';
import { playMilestoneSound, playThemeClickSound } from '../lib/fun-sound';
import {
  MILESTONES,
  triggerFullscreenEasterEgg,
  type MilestoneValue,
} from '../lib/fun-easter-eggs';
import type { ApiSyncResponse, CounterSnapshot } from '../lib/fun-counter';
import type { WidgetLanguage } from '../lib/fun-theme-preference';
import {
  MemoryCounterStore,
  ServerRateLimiter,
  handleClickerRequest,
} from '../../examples/backend-api/core';

import cover01Url from '../assets/gallery/cover-01.webp';
import cover02Url from '../assets/gallery/cover-02.webp';
import cover03Url from '../assets/gallery/cover-03.webp';
import cover04Url from '../assets/gallery/cover-04.webp';
import cover05Url from '../assets/gallery/cover-05.webp';
import cover06Url from '../assets/gallery/cover-06.webp';

import './site-themes.css';
import './nocturne-gallery.css';

type SiteThemeId =
  | 'dusk-purple'
  | 'deep-sea'
  | 'ink-gold'
  | 'warm-sun'
  | 'mint'
  | 'clear-sky';

type CategoryId = 'all' | 'editorial' | 'glasswork' | 'noir' | 'sculpture';

interface GalleryArtwork {
  id: string;
  image: string;
  category: Exclude<CategoryId, 'all'>;
  title: { en: string; zh: string };
  artist: string;
  series: { en: string; zh: string };
}

const SITE_THEMES: Array<{ id: SiteThemeId; dark: boolean; en: string; zh: string }> = [
  { id: 'dusk-purple', dark: true, en: 'Dusk Purple', zh: '暮紫夜幕' },
  { id: 'deep-sea', dark: true, en: 'Deep Sea', zh: '极夜深海' },
  { id: 'ink-gold', dark: true, en: 'Ink Gold', zh: '黑曜流金' },
  { id: 'warm-sun', dark: false, en: 'Warm Sun', zh: '暖阳晨曦' },
  { id: 'mint', dark: false, en: 'Mint Leaf', zh: '清新薄荷' },
  { id: 'clear-sky', dark: false, en: 'Clear Sky', zh: '晴空澄蓝' },
];

const ARTWORKS: GalleryArtwork[] = [
  {
    id: 'art-01',
    image: cover01Url,
    category: 'editorial',
    title: { en: 'Velvet Solstice', zh: '丝绒冬至' },
    artist: 'M. Valmont',
    series: { en: 'Nocturne Couture', zh: '夜幕高定系列' },
  },
  {
    id: 'art-02',
    image: cover02Url,
    category: 'glasswork',
    title: { en: 'Bioluminescent Ghost Orchids', zh: '幽蓝琉璃兰' },
    artist: 'S. Kurosawa',
    series: { en: 'Blown Glass Flora', zh: '琉璃植物标本' },
  },
  {
    id: 'art-03',
    image: cover03Url,
    category: 'noir',
    title: { en: 'Midnight Rain & Lanterns', zh: '雨夜灯笼巷' },
    artist: 'K. Aoyama',
    series: { en: 'Wet Cobblestone Noir', zh: '霓虹雨夜影集' },
  },
  {
    id: 'art-04',
    image: cover04Url,
    category: 'sculpture',
    title: { en: 'Porcelain Moon & Tuberose', zh: '瓷月与晚香玉' },
    artist: 'C. Moreau',
    series: { en: 'Chiaroscuro Still Life', zh: '暗室静物诗' },
  },
  {
    id: 'art-05',
    image: cover05Url,
    category: 'sculpture',
    title: { en: 'Obsidian Caustic Ribbon', zh: '黑曜石流金缎带' },
    artist: 'E. Lindqvist',
    series: { en: 'Kinetic Glass Forms', zh: '流体光学雕塑' },
  },
  {
    id: 'art-06',
    image: cover06Url,
    category: 'noir',
    title: { en: 'Twilight Glass Conservatory', zh: '暮色琉璃温室' },
    artist: 'H. Vance',
    series: { en: 'Iron & Candlelight', zh: '黄昏建筑档案' },
  },
];

const CATEGORIES: Array<{ id: CategoryId; en: string; zh: string }> = [
  { id: 'all', en: 'All Works', zh: '全部画册' },
  { id: 'editorial', en: 'Editorial', zh: '视觉人像' },
  { id: 'glasswork', en: 'Glasswork', zh: '琉璃博物' },
  { id: 'noir', en: 'Noir', zh: '暗夜街景' },
  { id: 'sculpture', en: 'Sculpture', zh: '静物雕塑' },
];

export const NocturneGalleryApp: React.FC = () => {
  const [lang, setLang] = useState<WidgetLanguage>('en');
  const [siteTheme, setSiteTheme] = useState<SiteThemeId>('dusk-purple');
  const [category, setCategory] = useState<CategoryId>('all');
  const [search, setSearch] = useState('');
  const [catBarCollapsed, setCatBarCollapsed] = useState(false);
  const [artOrder, setArtOrder] = useState<GalleryArtwork[]>(ARTWORKS);
  const [lightboxArt, setLightboxArt] = useState<GalleryArtwork | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [widgetMode, setWidgetMode] = useState<'standalone' | 'api'>('standalone');
  const [forcedPetThemeId, setForcedPetThemeId] = useState<string | null>(null);
  const [activePetTheme, setActivePetTheme] = useState<FunTheme>(HAUNTED_THEMES[0]);
  const [liveCount, setLiveCount] = useState(0);
  const [telemetry, setTelemetry] = useState<ApiTelemetryEvent[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const lastScrollY = useRef(0);
  const simStoreRef = useRef(
    new MemoryCounterStore({
      todayCount: 142,
      yesterdayCount: 388,
      totalCount: 1920,
    }),
  );
  const simLimiterRef = useRef(new ServerRateLimiter());

  const builtInThemes = useMemo(() => attachBuiltInSprites(HAUNTED_THEMES), []);

  // Apply 6-theme CSS token attribute & .dark class onto <html>
  useEffect(() => {
    const meta = SITE_THEMES.find((t) => t.id === siteTheme) ?? SITE_THEMES[0];
    document.documentElement.dataset.siteTheme = meta.id;
    document.documentElement.classList.toggle('dark', meta.dark);
  }, [siteTheme]);

  // Collapse category bar smoothly on scroll down, restore on scroll up
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      if (y > 90 && y > lastScrollY.current + 4) {
        setCatBarCollapsed(true);
      } else if (y < lastScrollY.current - 6 || y < 32) {
        setCatBarCollapsed(false);
      }
      lastScrollY.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const filteredArtworks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return artOrder.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.en.toLowerCase().includes(q) ||
        item.title.zh.toLowerCase().includes(q) ||
        item.artist.toLowerCase().includes(q) ||
        item.series.en.toLowerCase().includes(q)
      );
    });
  }, [artOrder, category, search]);

  const shuffleGallery = () => {
    setArtOrder((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });
  };

  // Simulated Multiplayer API backed by the real shared backend-api/core.ts engine
  const simulatedSnapshotLoader = useCallback(async (): Promise<ApiSyncResponse> => {
    await new Promise((r) => setTimeout(r, 70));
    const req = new Request('https://demo.local/api/fun-clicker', { method: 'GET' });
    const res = await handleClickerRequest(req, {
      store: simStoreRef.current,
      rateLimiter: simLimiterRef.current,
      getUserId: () => 'demo-visitor',
      skipCsrfCheck: true,
    });
    return (await res.json()) as ApiSyncResponse;
  }, []);

  const simulatedTransport = useCallback(async (delta: number): Promise<ApiSyncResponse> => {
    await new Promise((r) => setTimeout(r, 85));
    const req = new Request('https://demo.local/api/fun-clicker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delta }),
    });
    const res = await handleClickerRequest(req, {
      store: simStoreRef.current,
      rateLimiter: simLimiterRef.current,
      getUserId: () => 'demo-visitor',
      skipCsrfCheck: true,
    });
    return (await res.json()) as ApiSyncResponse;
  }, []);

  const handleTelemetry = useCallback((ev: ApiTelemetryEvent) => {
    setTelemetry((prev) => [ev, ...prev].slice(0, 12));
  }, []);

  const handleCountChange = useCallback((_snap: CounterSnapshot, displayToday: number) => {
    setLiveCount(displayToday);
  }, []);

  const handlePreviewMilestone = (m: MilestoneValue) => {
    playMilestoneSound(m);
    triggerFullscreenEasterEgg(m, { lang });
  };

  const copySnippet = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  const scriptSnippet = `<script src="./embed/haunted-page-pet.iife.js" data-lang="${lang}" data-theme="${activePetTheme.id}"></script>`;
  const reactSnippet = `<FunPetWidget mode="${widgetMode}" lang="${lang}" />`;

  return (
    <div className="ng-app">
      <div className="ng-ambient" aria-hidden="true" />

      <header className="ng-header">
        <div className="ng-header-row">
          <a
            href="#top"
            className="ng-brand"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <h1 className="ng-brand-title">Nocturne</h1>
            <span className="ng-brand-sub">
              {lang === 'zh'
                ? '暗夜视觉画廊 · Haunted Page Pet 实景演示'
                : 'Nocturnal Visual Gallery · Haunted Page Pet Live'}
            </span>
          </a>

          <div className="ng-search-wrap">
            <input
              type="search"
              className="ng-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                lang === 'zh'
                  ? '搜索作品或摄影师（此框内 [L] 不误触）'
                  : 'Search artworks or artists (L hotkey paused here)...'
              }
              aria-label={lang === 'zh' ? '搜索画作' : 'Search gallery artworks'}
            />
          </div>

          <div className="ng-toolbar-actions">
            <select
              className="ng-theme-select"
              value={siteTheme}
              onChange={(e) => setSiteTheme(e.target.value as SiteThemeId)}
              aria-label={lang === 'zh' ? '画廊配色主题' : 'Gallery color theme'}
            >
              {SITE_THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t[lang]}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="ng-btn"
              onClick={() => setLang((prev) => (prev === 'en' ? 'zh' : 'en'))}
              aria-label="Toggle language"
            >
              {lang === 'en' ? '中文' : 'EN'}
            </button>

            <button
              type="button"
              className="ng-btn ng-btn-primary"
              onClick={() => setStudioOpen(true)}
            >
              ✦ {lang === 'zh' ? '控制台' : 'Studio'}
            </button>
          </div>
        </div>

        <nav
          className={`ng-cat-bar ${catBarCollapsed ? 'is-collapsed' : ''}`}
          aria-label={lang === 'zh' ? '画册分类' : 'Gallery categories'}
        >
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className="ng-cat-chip"
              aria-pressed={category === c.id}
              onClick={() => setCategory(c.id)}
            >
              {c[lang]}
            </button>
          ))}
        </nav>
      </header>

      <main id="top" className="ng-main">
        <section className="ng-hero-strip" aria-label="Companion showcase summary">
          <div className="ng-hero-copy">
            <h2>
              {lang === 'zh'
                ? '把会呼吸的暗夜精灵放进真实网页'
                : 'A living Halloween companion built for real sites'}
            </h2>
            <p>
              {lang === 'zh'
                ? `右下角即是可拖拽、可发声的 Haunted Page Pet（当前：${getThemeLabel(activePetTheme.name, 'zh')} · 今日互动 ${liveCount}）。全部音效由 Web Audio 实时数学合成，零外部音频文件；点此开启「控制台」试放 666 迷雾彩蛋或切换联机批处理模式。`
                : `Meet ${getThemeLabel(activePetTheme.name, 'en')} in the lower-right corner (${liveCount} today). Every costume transforms its physics, floating whispers, and real-time Web Audio synth with zero external audio files.`}
            </p>
          </div>

          <div className="ng-hero-actions">
            <button
              type="button"
              className="ng-btn ng-btn-primary"
              onClick={() => handlePreviewMilestone(666)}
            >
              🎃 {lang === 'zh' ? '试放 666 主打彩蛋' : 'Preview 666 Effect'}
            </button>
            <button
              type="button"
              className="ng-btn"
              onClick={() => setStudioOpen(true)}
            >
              {lang === 'zh' ? '切换装扮 / 嵌入代码' : 'Costumes & Embed'}
            </button>
          </div>
        </section>

        <section className="ng-grid" aria-label={lang === 'zh' ? '3:4 视觉画册' : '3:4 Portrait Gallery'}>
          {filteredArtworks.map((art) => (
            <button
              key={art.id}
              type="button"
              className="ng-card"
              onClick={() => setLightboxArt(art)}
            >
              <div className="ng-card-media">
                <img
                  src={art.image}
                  alt={art.title[lang]}
                  className="ng-card-img"
                  loading="lazy"
                />
                <div className="ng-card-overlay">
                  <span className="ng-card-tag">{art.series[lang]}</span>
                  <h3 className="ng-card-title">{art.title[lang]}</h3>
                </div>
              </div>
            </button>
          ))}
        </section>

        <footer className="ng-footer">
          <div>
            <strong>Haunted Page Pet</strong> ·{' '}
            {lang === 'zh'
              ? 'Kiroween 2026 Costume Contest 参赛作品 · MIT 开源'
              : 'Built with Kiro spec-driven development for Kiroween 2026 (Costume Contest)'}
          </div>
          <div>
            {lang === 'zh'
              ? '支持 6 套主题变量兼容、Shadow DOM 一行嵌入、Web Audio 零音频合成与 40 次/批联机同步'
              : 'Shadow DOM script embed · React component · Zero external audio · Multi-runtime API kit'}
          </div>
        </footer>
      </main>

      {/* Coordinated floating actions strictly below the pet widget */}
      <div className="ng-floating-utilities">
        <button
          type="button"
          className="ng-util-btn"
          onClick={shuffleGallery}
          aria-label={lang === 'zh' ? '换一批排序' : 'Shuffle gallery'}
        >
          ↻ {lang === 'zh' ? '换一换' : 'Shuffle'}
        </button>
        <button
          type="button"
          className="ng-util-btn"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label={lang === 'zh' ? '回到顶部' : 'Back to top'}
        >
          ↑ {lang === 'zh' ? '顶部' : 'Top'}
        </button>
      </div>

      {/* Flagship Page Pet Widget */}
      <FunPetWidget
        mode={widgetMode}
        customTransport={widgetMode === 'api' ? simulatedTransport : undefined}
        customSnapshotLoader={widgetMode === 'api' ? simulatedSnapshotLoader : undefined}
        lang={lang}
        externalThemeId={forcedPetThemeId}
        initialEdgeOffset={{ bottom: 140, right: 20 }}
        onCountChange={handleCountChange}
        onThemeChange={setActivePetTheme}
        onApiTelemetry={handleTelemetry}
      />

      {/* Collapsible Haunted Studio Drawer */}
      {studioOpen && (
        <div
          className="ng-studio-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Haunted Studio"
          onClick={(e) => {
            if (e.target === e.currentTarget) setStudioOpen(false);
          }}
        >
          <aside className="ng-studio-drawer">
            <div className="ng-studio-head">
              <h3>✦ {lang === 'zh' ? 'Haunted Studio 控制台' : 'Haunted Studio'}</h3>
              <button
                type="button"
                className="ng-btn"
                onClick={() => setStudioOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="ng-studio-section">
              <h4>{lang === 'zh' ? '1. 选择万圣节装扮（形象+物理+音效）' : '1. Switch Costume (Art + Physics + Synth)'}</h4>
              <div className="ng-studio-grid-2">
                {builtInThemes.map((t) => {
                  const selected = activePetTheme.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`ng-btn ${selected ? 'ng-btn-primary' : ''}`}
                      onClick={() => {
                        setForcedPetThemeId(t.id);
                        playThemeClickSound(t.soundProfile, 1);
                      }}
                    >
                      {t.name[lang]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="ng-studio-section">
              <h4>{lang === 'zh' ? '2. 试放全屏 Canvas 里程碑彩蛋' : '2. Preview Canvas Milestone Celebrations'}</h4>
              <div className="ng-milestone-row">
                {MILESTONES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`ng-btn ${m === 666 ? 'ng-btn-primary' : ''}`}
                    onClick={() => handlePreviewMilestone(m)}
                  >
                    {m === 666 ? '🎃 666' : m}
                  </button>
                ))}
              </div>
            </div>

            <div className="ng-studio-section">
              <h4>{lang === 'zh' ? '3. 运行模式与批处理遥测' : '3. Sync Mode & Batch Telemetry'}</h4>
              <div className="ng-studio-grid-2">
                <button
                  type="button"
                  className={`ng-btn ${widgetMode === 'standalone' ? 'ng-btn-primary' : ''}`}
                  onClick={() => setWidgetMode('standalone')}
                >
                  Standalone (localStorage)
                </button>
                <button
                  type="button"
                  className={`ng-btn ${widgetMode === 'api' ? 'ng-btn-primary' : ''}`}
                  onClick={() => setWidgetMode('api')}
                >
                  Simulated Multiplayer API
                </button>
              </div>
              <div className="ng-telemetry-log" aria-live="polite">
                {telemetry.length === 0
                  ? (lang === 'zh'
                      ? '切换到 API 模式并点击宠物，即可查看 40 次/批与 1.2s 防抖同步回执。'
                      : 'Switch to API mode and click the pet to inspect batched POST { delta } sync logs.')
                  : telemetry.map((ev, i) => (
                      <div key={`${ev.at}-${i}`}>
                        [{ev.at}] {ev.message}
                      </div>
                    ))}
              </div>
            </div>

            <div className="ng-studio-section">
              <h4>{lang === 'zh' ? '4. 一行嵌入任何网页' : '4. Embed Anywhere'}</h4>
              <button
                type="button"
                className="ng-btn"
                onClick={() => copySnippet('script', scriptSnippet)}
              >
                {copiedKey === 'script' ? '✓ Copied Script' : 'Copy <script> Embed'}
              </button>
              <pre className="ng-code-block">{scriptSnippet}</pre>

              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="ng-btn"
                  onClick={() => copySnippet('react', reactSnippet)}
                >
                  {copiedKey === 'react' ? '✓ Copied React' : 'Copy React JSX'}
                </button>
                <pre className="ng-code-block">{reactSnippet}</pre>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxArt && (
        <div
          className="ng-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxArt.title[lang]}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxArt(null);
          }}
        >
          <div className="ng-lightbox-card">
            <img
              src={lightboxArt.image}
              alt={lightboxArt.title[lang]}
              className="ng-lightbox-img"
            />
            <div className="ng-lightbox-body">
              <div>
                <strong>{lightboxArt.title[lang]}</strong>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  {lightboxArt.artist} · {lightboxArt.series[lang]}
                </div>
              </div>
              <button
                type="button"
                className="ng-btn"
                onClick={() => setLightboxArt(null)}
              >
                {lang === 'zh' ? '关闭' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NocturneGalleryApp;
