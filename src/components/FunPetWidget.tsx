import React, {
  type CSSProperties,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  HAUNTED_THEMES,
  getThemeLabel,
  validateInlineSvg,
  type FunTheme,
} from '../lib/fun-themes';
import { attachBuiltInSprites, HAUNTED_ORB_SPRITE } from './pet-sprites';
import { getBeijingBusinessDate, getTodayTheme } from '../lib/fun-cst';
import {
  API_BATCH_SIZE,
  ClickBatcher,
  SlidingWindowRateLimiter,
  applyLocalClick,
  loadPersistedState,
  reconcileServerSnapshot,
  savePersistedState,
  type ApiSyncResponse,
  type CounterSnapshot,
  type DockEdge,
  type WidgetPositionRatio,
} from '../lib/fun-counter';
import { getDisplayCounts } from '../lib/buzz-simulation';
import {
  PREFERENCE_CHANGE_EVENT,
  loadPreferences,
  savePreferences,
  type WidgetLanguage,
  type WidgetPreferences,
} from '../lib/fun-theme-preference';
import {
  playCooldownSound,
  playMilestoneSound,
  playThemeClickSound,
  setSoundMuted,
} from '../lib/fun-sound';
import {
  checkMilestoneCrossing,
  triggerFullscreenEasterEgg,
  type MilestoneValue,
} from '../lib/fun-easter-eggs';
import './FunPetWidget.css';

export interface ApiTelemetryEvent {
  type: 'sync_ok' | 'sync_error' | 'rate_limited' | 'snapshot_loaded';
  delta: number;
  acceptedDelta?: number;
  todayCount?: number;
  totalCount?: number;
  message: string;
  at: string;
}

export interface FunPetWidgetProps {
  mode?: 'standalone' | 'api';
  apiEndpoint?: string;
  customTransport?: (delta: number) => Promise<ApiSyncResponse>;
  customSnapshotLoader?: () => Promise<ApiSyncResponse>;
  storagePrefix?: string;
  themes?: readonly FunTheme[];
  lang?: WidgetLanguage;
  initialMuted?: boolean;
  initialCollapsed?: boolean;
  enableSimulation?: boolean;
  enableHotkey?: boolean;
  initialEdgeOffset?: { bottom?: number; right?: number };
  externalThemeId?: string | null;
  onCountChange?: (snapshot: CounterSnapshot, displayToday: number) => void;
  onThemeChange?: (theme: FunTheme) => void;
  onApiTelemetry?: (event: ApiTelemetryEvent) => void;
  className?: string;
  style?: CSSProperties;
}

interface FloatingTextItem {
  id: number;
  text: string;
  color: string;
  xOffset: number;
  isMega: boolean;
}

const DRAG_THRESHOLD_PX = 5;
const WIDGET_WIDTH = 172;
const WIDGET_HEIGHT = 158;
const ORB_SIZE = 54;
const VIEWPORT_MARGIN = 12;

function getWidgetBoxSize(collapsed: boolean): { w: number; h: number } {
  return collapsed ? { w: ORB_SIZE, h: ORB_SIZE } : { w: WIDGET_WIDTH, h: WIDGET_HEIGHT };
}

function clampCoords(
  left: number,
  top: number,
  collapsed: boolean,
): { left: number; top: number } {
  if (typeof window === 'undefined') return { left: 20, top: 20 };
  const { w, h } = getWidgetBoxSize(collapsed);
  const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - w - VIEWPORT_MARGIN);
  const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - h - VIEWPORT_MARGIN);
  return {
    left: Math.min(maxLeft, Math.max(VIEWPORT_MARGIN, left)),
    top: Math.min(maxTop, Math.max(VIEWPORT_MARGIN, top)),
  };
}

function ratioToCoords(
  pos: WidgetPositionRatio | null,
  collapsed: boolean,
  edgeOffset: { bottom: number; right: number },
): { left: number; top: number } {
  if (typeof window === 'undefined') return { left: 24, top: 24 };
  const { w, h } = getWidgetBoxSize(collapsed);
  const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - w - VIEWPORT_MARGIN);
  const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - h - VIEWPORT_MARGIN);

  if (!pos) {
    return clampCoords(
      window.innerWidth - w - edgeOffset.right,
      window.innerHeight - h - edgeOffset.bottom,
      collapsed,
    );
  }

  return clampCoords(pos.xRatio * maxLeft, pos.yRatio * maxTop, collapsed);
}

function coordsToRatio(
  left: number,
  top: number,
  edge: DockEdge,
  collapsed: boolean,
): WidgetPositionRatio {
  if (typeof window === 'undefined') return { xRatio: 0.95, yRatio: 0.78, edge };
  const { w, h } = getWidgetBoxSize(collapsed);
  const maxLeft = Math.max(1, window.innerWidth - w - VIEWPORT_MARGIN * 2);
  const maxTop = Math.max(1, window.innerHeight - h - VIEWPORT_MARGIN * 2);
  return {
    xRatio: Math.min(1, Math.max(0, (left - VIEWPORT_MARGIN) / maxLeft)),
    yRatio: Math.min(1, Math.max(0, (top - VIEWPORT_MARGIN) / maxTop)),
    edge,
  };
}

function snapToEdge(
  left: number,
  top: number,
  collapsed: boolean,
  preferTopEdge: boolean,
  edgeOffset: { bottom: number; right: number },
): { left: number; top: number; edge: DockEdge } {
  if (typeof window === 'undefined') return { left, top, edge: 'right' };
  const { w } = getWidgetBoxSize(collapsed);
  const clamped = clampCoords(left, top, collapsed);
  const distLeft = clamped.left - VIEWPORT_MARGIN;
  const distRight = window.innerWidth - (clamped.left + w) - VIEWPORT_MARGIN;

  if (preferTopEdge && clamped.top < 110) {
    return {
      left: clamped.left,
      top: VIEWPORT_MARGIN + 4,
      edge: 'top',
    };
  }

  const edge: DockEdge = distLeft < distRight ? 'left' : 'right';
  const snappedLeft =
    edge === 'left'
      ? VIEWPORT_MARGIN
      : Math.max(VIEWPORT_MARGIN, window.innerWidth - w - edgeOffset.right);
  return {
    left: snappedLeft,
    top: clamped.top,
    edge,
  };
}

export const FunPetWidget: React.FC<FunPetWidgetProps> = ({
  mode = 'standalone',
  apiEndpoint,
  customTransport,
  customSnapshotLoader,
  storagePrefix = 'haunted_pet_',
  themes: rawThemes,
  lang: propLang,
  initialMuted = false,
  initialCollapsed,
  enableSimulation = true,
  enableHotkey = true,
  initialEdgeOffset,
  externalThemeId,
  onCountChange,
  onThemeChange,
  onApiTelemetry,
  className,
  style,
}) => {
  const edgeOffset = useMemo(
    () => ({
      bottom: initialEdgeOffset?.bottom ?? 136,
      right: initialEdgeOffset?.right ?? 20,
    }),
    [initialEdgeOffset?.bottom, initialEdgeOffset?.right],
  );

  const resolvedThemes = useMemo(
    () => attachBuiltInSprites(rawThemes && rawThemes.length > 0 ? rawThemes : HAUNTED_THEMES),
    [rawThemes],
  );

  const defaultCollapsed = useMemo(() => {
    if (typeof initialCollapsed === 'boolean') return initialCollapsed;
    if (typeof window !== 'undefined' && window.innerWidth <= 640) return true;
    return false;
  }, [initialCollapsed]);

  const [prefs, setPrefs] = useState<WidgetPreferences>(() =>
    loadPreferences(storagePrefix, {
      themeId: 'auto',
      muted: initialMuted,
      collapsed: defaultCollapsed,
      lang: propLang ?? 'en',
    }),
  );

  const activeLang: WidgetLanguage = propLang ?? prefs.lang;

  const [persisted, setPersisted] = useState(() => loadPersistedState(storagePrefix));
  const [coords, setCoords] = useState<{ left: number; top: number }>(() =>
    ratioToCoords(persisted.position, prefs.collapsed, edgeOffset),
  );

  const [isDragging, setIsDragging] = useState(false);
  const [isActivePose, setIsActivePose] = useState(false);
  const [isPhaseBounce, setIsPhaseBounce] = useState(false);
  const [comboCount, setComboCount] = useState(0);
  const [floats, setFloats] = useState<FloatingTextItem[]>([]);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [popoverCoords, setPopoverCoords] = useState<{ left: number; top: number }>({
    left: 16,
    top: 16,
  });
  const [statusAnnouncement, setStatusAnnouncement] = useState('');

  const rootRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();
  const rateLimiterRef = useRef(new SlidingWindowRateLimiter());
  const snapshotRef = useRef<CounterSnapshot>(persisted.counter);
  const activePoseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comboTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const floatIdRef = useRef(1);
  const lastClickAtRef = useRef(0);

  const dragOriginRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseLeft: number;
    baseTop: number;
    moved: boolean;
  } | null>(null);

  const activeTheme: FunTheme = useMemo(() => {
    const requestedId = externalThemeId ?? prefs.themeId;
    if (requestedId && requestedId !== 'auto') {
      const found = resolvedThemes.find((t) => t.id === requestedId);
      if (found) return found;
    }
    return getTodayTheme(resolvedThemes);
  }, [externalThemeId, prefs.themeId, resolvedThemes]);

  // Sync mute state into Web Audio synthesizer
  useEffect(() => {
    setSoundMuted(prefs.muted);
  }, [prefs.muted]);

  // Sync external preference events across instances
  useEffect(() => {
    const onPrefChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{ storagePrefix: string; prefs: WidgetPreferences }>).detail;
      if (detail && detail.storagePrefix === storagePrefix) {
        setPrefs(detail.prefs);
      }
    };
    window.addEventListener(PREFERENCE_CHANGE_EVENT, onPrefChange);
    return () => window.removeEventListener(PREFERENCE_CHANGE_EVENT, onPrefChange);
  }, [storagePrefix]);

  // Re-notify parent whenever active theme changes
  useEffect(() => {
    onThemeChange?.(activeTheme);
  }, [activeTheme, onThemeChange]);

  // Notify parent of initial / mode-switched display count on mount
  useEffect(() => {
    const disp = getDisplayCounts(
      snapshotRef.current.todayCount,
      snapshotRef.current.yesterdayCount,
      mode === 'standalone' && enableSimulation,
    );
    onCountChange?.(snapshotRef.current, disp.today);
  }, [enableSimulation, mode, onCountChange]);

  // Keep snapshot ref and persistence synchronized
  const commitSnapshot = useCallback(
    (nextCounter: CounterSnapshot, nextPos: WidgetPositionRatio | null = persisted.position) => {
      snapshotRef.current = nextCounter;
      const nextState = {
        version: 1 as const,
        counter: nextCounter,
        position: nextPos,
      };
      setPersisted(nextState);
      savePersistedState(nextState, storagePrefix);
      const disp = getDisplayCounts(
        nextCounter.todayCount,
        nextCounter.yesterdayCount,
        mode === 'standalone' && enableSimulation,
      );
      onCountChange?.(nextCounter, disp.today);
    },
    [enableSimulation, mode, onCountChange, persisted.position, storagePrefix],
  );

  // Batcher setup for API mode
  const batcherRef = useRef<ClickBatcher | null>(null);
  useEffect(() => {
    if (mode !== 'api') {
      batcherRef.current?.dispose();
      batcherRef.current = null;
      return;
    }

    const transport = async (delta: number): Promise<ApiSyncResponse> => {
      if (customTransport) {
        return customTransport(delta);
      }
      if (!apiEndpoint) {
        throw new Error('apiEndpoint or customTransport is required in api mode');
      }
      const res = await fetch(apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta }),
      });
      const json = (await res.json()) as ApiSyncResponse;
      if (res.status === 429) {
        return { ...json, success: false, rateLimited: true };
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return json;
    };

    const batcher = new ClickBatcher(
      transport,
      (result, remaining) => {
        if (result.response?.rateLimited) {
          const waitSec = Math.max(5, result.response.retryAfterSeconds ?? 30);
          rateLimiterRef.current.forceCooldown(waitSec);
          setCooldownSec(waitSec);
          onApiTelemetry?.({
            type: 'rate_limited',
            delta: result.sentDelta,
            message: `429 Rate Limited · cooldown ${waitSec}s`,
            at: new Date().toLocaleTimeString(),
          });
          return;
        }

        if (result.synced && result.response) {
          const prevDisplay = getDisplayCounts(
            snapshotRef.current.todayCount,
            snapshotRef.current.yesterdayCount,
            false,
          ).today;
          const reconciled = reconcileServerSnapshot(
            snapshotRef.current,
            result.response,
            remaining,
          );
          commitSnapshot(reconciled);
          const crossed = checkMilestoneCrossing(prevDisplay, reconciled.todayCount);
          if (crossed) {
            playMilestoneSound(crossed);
            triggerFullscreenEasterEgg(crossed, { lang: activeLang });
          }
          onApiTelemetry?.({
            type: 'sync_ok',
            delta: result.sentDelta,
            acceptedDelta: result.response.acceptedDelta ?? result.sentDelta,
            todayCount: result.response.todayCount,
            totalCount: result.response.totalCount,
            message: `POST { delta: ${result.sentDelta} } -> accepted ${result.response.acceptedDelta ?? result.sentDelta}`,
            at: new Date().toLocaleTimeString(),
          });
        } else {
          onApiTelemetry?.({
            type: 'sync_error',
            delta: result.sentDelta,
            message: 'Sync failed — queued safely in local state',
            at: new Date().toLocaleTimeString(),
          });
        }
      },
      API_BATCH_SIZE,
    );

    batcherRef.current = batcher;

    // Initial GET snapshot hydration in API mode
    const loadInitial = async () => {
      try {
        const snap = customSnapshotLoader
          ? await customSnapshotLoader()
          : apiEndpoint
            ? ((await (await fetch(apiEndpoint, { cache: 'no-store' })).json()) as ApiSyncResponse)
            : null;
        if (snap && snap.success) {
          const merged = reconcileServerSnapshot(snapshotRef.current, snap, 0);
          commitSnapshot(merged);
          onApiTelemetry?.({
            type: 'snapshot_loaded',
            delta: 0,
            todayCount: snap.todayCount,
            totalCount: snap.totalCount,
            message: `GET snapshot · today ${snap.todayCount} / total ${snap.totalCount}`,
            at: new Date().toLocaleTimeString(),
          });
        }
      } catch {
        // Silent fallback to local state
      }
    };
    void loadInitial();

    return () => {
      batcher.dispose();
    };
  }, [activeLang, apiEndpoint, commitSnapshot, customSnapshotLoader, customTransport, mode, onApiTelemetry]);

  // Cooldown countdown ticker
  useEffect(() => {
    if (cooldownSec <= 0) return;
    const id = setInterval(() => {
      const rem = Math.ceil(rateLimiterRef.current.getCooldownRemainingMs() / 1000);
      setCooldownSec(rem);
    }, 500);
    return () => clearInterval(id);
  }, [cooldownSec]);

  // Keep widget inside viewport on window resize
  useEffect(() => {
    const onResize = () => {
      setCoords((prev) => clampCoords(prev.left, prev.top, prefs.collapsed));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [prefs.collapsed]);

  // Re-clamp when collapsing/expanding
  useEffect(() => {
    setCoords((prev) => clampCoords(prev.left, prev.top, prefs.collapsed));
  }, [prefs.collapsed]);

  const spawnFloatingText = useCallback(
    (text: string, color: string, isMega = false) => {
      const id = floatIdRef.current++;
      const xOffset = Math.round((Math.random() - 0.5) * 34);
      setFloats((prev) => [...prev.slice(-7), { id, text, color, xOffset, isMega }]);
      setTimeout(() => {
        setFloats((prev) => prev.filter((item) => item.id !== id));
      }, 900);
    },
    [],
  );

  const performPetClick = useCallback(() => {
    const now = Date.now();
    const rate = rateLimiterRef.current.recordClick(now);
    if (!rate.allowed) {
      const remSec = Math.max(1, Math.ceil(rate.cooldownRemainingMs / 1000));
      setCooldownSec(remSec);
      if (rate.trippedCooldown) {
        playCooldownSound();
        spawnFloatingText(
          activeLang === 'zh' ? `手速太快啦！休息 ${remSec}s` : `Whoa! Cooldown ${remSec}s`,
          '#ff8a2b',
          true,
        );
      }
      return;
    }

    const withinCombo = now - lastClickAtRef.current < 1600;
    lastClickAtRef.current = now;
    const nextCombo = withinCombo ? Math.min(25, comboCount + 1) : 1;
    setComboCount(nextCombo);

    if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
    comboTimerRef.current = setTimeout(() => setComboCount(0), 2200);

    // Active pose transition (420ms)
    setIsActivePose(true);
    if (activePoseTimerRef.current) clearTimeout(activePoseTimerRef.current);
    activePoseTimerRef.current = setTimeout(() => setIsActivePose(false), 420);

    const prevDisp = getDisplayCounts(
      snapshotRef.current.todayCount,
      snapshotRef.current.yesterdayCount,
      mode === 'standalone' && enableSimulation,
    ).today;

    const nextSnapshot = applyLocalClick(snapshotRef.current, 1, getBeijingBusinessDate());
    commitSnapshot(nextSnapshot);

    if (mode === 'api') {
      batcherRef.current?.enqueue(1);
    }

    const nextDisp = getDisplayCounts(
      nextSnapshot.todayCount,
      nextSnapshot.yesterdayCount,
      mode === 'standalone' && enableSimulation,
    ).today;

    // Web Audio sound
    playThemeClickSound(activeTheme.soundProfile, nextCombo);

    // Milestone check on displayed community total (never on initial page load)
    const crossed: MilestoneValue | null = checkMilestoneCrossing(prevDisp, nextDisp);
    if (crossed) {
      playMilestoneSound(crossed);
      triggerFullscreenEasterEgg(crossed, { lang: activeLang });
      spawnFloatingText(
        activeLang === 'zh' ? `里程碑 ${crossed} 达成！✨` : `Milestone ${crossed}! ✨`,
        activeTheme.accentColor,
        true,
      );
    } else {
      const bank = activeTheme.floatTexts[activeLang];
      const phrase = bank[Math.floor(Math.random() * bank.length)] ?? '+1';
      const isMega = nextCombo >= 10 && nextCombo % 5 === 0;
      const suffix = isMega ? ` ×${nextCombo}` : '';
      spawnFloatingText(`${phrase}${suffix}`, activeTheme.accentColor, isMega);
    }

    setStatusAnnouncement(`${getThemeLabel(activeTheme.name, activeLang)}: ${nextDisp}`);
  }, [activeLang, activeTheme, comboCount, commitSnapshot, enableSimulation, mode, spawnFloatingText]);

  // Global [ L ] hotkey (ignored inside editable inputs)
  useEffect(() => {
    if (!enableHotkey) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.key !== 'l' && ev.key !== 'L') return;
      const target = ev.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }
      performPetClick();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableHotkey, performPetClick]);

  // Pointer gesture state machine (5px threshold)
  const onPointerDown = (ev: React.PointerEvent<HTMLElement>) => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    const target = ev.currentTarget;
    try {
      target.setPointerCapture(ev.pointerId);
    } catch {
      // Ignore synthetic events
    }
    dragOriginRef.current = {
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      baseLeft: coords.left,
      baseTop: coords.top,
      moved: false,
    };
  };

  const onPointerMove = (ev: React.PointerEvent<HTMLElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== ev.pointerId) return;
    const dx = ev.clientX - origin.startX;
    const dy = ev.clientY - origin.startY;
    if (!origin.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      origin.moved = true;
      setIsDragging(true);
    }
    if (origin.moved) {
      setCoords(clampCoords(origin.baseLeft + dx, origin.baseTop + dy, prefs.collapsed));
    }
  };

  const finishPointerGesture = (ev: React.PointerEvent<HTMLElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== ev.pointerId) return;
    dragOriginRef.current = null;
    try {
      ev.currentTarget.releasePointerCapture(ev.pointerId);
    } catch {
      // Ignore
    }

    if (!origin.moved) {
      if (prefs.collapsed) {
        updatePrefs({ collapsed: false });
      } else {
        performPetClick();
      }
      return;
    }

    setIsDragging(false);
    const snapped = snapToEdge(
      coords.left,
      coords.top,
      prefs.collapsed,
      activeTheme.behaviour === 'inverted-hang',
      edgeOffset,
    );
    setCoords({ left: snapped.left, top: snapped.top });
    const nextRatio = coordsToRatio(snapped.left, snapped.top, snapped.edge, prefs.collapsed);
    commitSnapshot(snapshotRef.current, nextRatio);

    if (activeTheme.behaviour === 'spectral-float') {
      setIsPhaseBounce(true);
      setTimeout(() => setIsPhaseBounce(false), 450);
    }
  };

  const updatePrefs = (patch: Partial<WidgetPreferences>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    savePreferences(next, storagePrefix);
  };

  const togglePopover = () => {
    const pop = popoverRef.current as (HTMLDivElement & { togglePopover?: () => void }) | null;
    if (!pop) return;
    const rect = rootRef.current?.getBoundingClientRect();
    if (rect && typeof window !== 'undefined') {
      const popW = 248;
      const popH = 310;
      const left = Math.min(
        window.innerWidth - popW - 12,
        Math.max(12, rect.left > window.innerWidth / 2 ? rect.right - popW : rect.left),
      );
      const top = Math.max(
        12,
        rect.top > popH + 24 ? rect.top - popH - 10 : Math.min(window.innerHeight - popH - 12, rect.bottom + 10),
      );
      setPopoverCoords({ left, top });
    }
    if (typeof pop.togglePopover === 'function') {
      pop.togglePopover();
    }
  };

  const displayCounts = getDisplayCounts(
    persisted.counter.todayCount,
    persisted.counter.yesterdayCount,
    mode === 'standalone' && enableSimulation,
  );

  const comboHeat = activeTheme.behaviour === 'combo-glow' ? Math.min(1, comboCount / 14) : 0;
  const activeSpriteUrl = isActivePose ? activeTheme.activeSprite : activeTheme.idleSprite;
  const isSafeSvg = validateInlineSvg(activeTheme.svgFallback);

  const rootStyle: CSSProperties = {
    left: `${coords.left}px`,
    top: `${coords.top}px`,
    '--hpp-accent': activeTheme.accentColor,
    '--hpp-glow': activeTheme.glowColor,
    '--hpp-secondary': activeTheme.secondaryColor,
    '--hpp-combo-heat': comboHeat,
    ...style,
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className={[
        'hpp-root',
        isDragging ? 'hpp-dragging' : '',
        isActivePose ? 'hpp-active' : '',
        isPhaseBounce ? 'hpp-phase-bounce' : '',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-behaviour={activeTheme.behaviour}
      data-theme-id={activeTheme.id}
      style={rootStyle}
    >
      {prefs.collapsed ? (
        <button
          type="button"
          className="hpp-orb-btn"
          aria-label={activeLang === 'zh' ? '展开桌面页宠' : 'Expand Haunted Page Pet'}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishPointerGesture}
          onPointerCancel={finishPointerGesture}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              updatePrefs({ collapsed: false });
            }
          }}
        >
          <img
            src={HAUNTED_ORB_SPRITE}
            alt=""
            className="hpp-orb-img"
            draggable={false}
          />
          <span className="hpp-orb-pip">{displayCounts.today}</span>
        </button>
      ) : (
        <div className="hpp-stage">
          <div className="hpp-floats" aria-hidden="true">
            {floats.map((item) => (
              <span
                key={item.id}
                className={`hpp-float-item ${item.isMega ? 'hpp-mega' : ''}`}
                style={{
                  color: item.color,
                  marginLeft: `${item.xOffset}px`,
                }}
              >
                {item.text}
              </span>
            ))}
          </div>

          <button
            type="button"
            className="hpp-pet-btn"
            aria-label={`${getThemeLabel(activeTheme.name, activeLang)} — ${getThemeLabel(activeTheme.actionWord, activeLang)} (${displayCounts.today})`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishPointerGesture}
            onPointerCancel={finishPointerGesture}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                performPetClick();
              }
            }}
          >
            <span className="hpp-aura" aria-hidden="true" />
            {activeTheme.behaviour === 'crack-heal' && (
              <span className="hpp-fracture-ring" aria-hidden="true" />
            )}
            {activeTheme.behaviour === 'inverted-hang' && (
              <span className="hpp-sonic-ring" aria-hidden="true" />
            )}

            <span className="hpp-sprite-wrap">
              {activeSpriteUrl ? (
                <img
                  src={activeSpriteUrl}
                  alt={getThemeLabel(activeTheme.name, activeLang)}
                  className="hpp-sprite-img"
                  draggable={false}
                />
              ) : isSafeSvg ? (
                <span
                  className="hpp-sprite-svg"
                  dangerouslySetInnerHTML={{ __html: activeTheme.svgFallback }}
                />
              ) : null}
            </span>

            {cooldownSec > 0 && (
              <span className="hpp-cooldown-overlay" aria-live="polite">
                <span className="hpp-cooldown-text">{cooldownSec}s</span>
              </span>
            )}
          </button>

          <div className="hpp-pill" role="toolbar" aria-label="Pet controls">
            <span className="hpp-count-badge" title={getThemeLabel(activeTheme.subtitle, activeLang)}>
              <span className="hpp-dot" aria-hidden="true" />
              <span>{displayCounts.today}</span>
            </span>

            <button
              type="button"
              className="hpp-icon-btn"
              onClick={togglePopover}
              aria-label={activeLang === 'zh' ? '切换主题与统计' : 'Switch theme & stats'}
              title={activeLang === 'zh' ? '切换主题' : 'Themes'}
            >
              ✦
            </button>

            <button
              type="button"
              className="hpp-icon-btn"
              onClick={() => updatePrefs({ muted: !prefs.muted })}
              aria-pressed={prefs.muted}
              aria-label={prefs.muted ? 'Unmute synthesized sound' : 'Mute synthesized sound'}
              title={prefs.muted ? (activeLang === 'zh' ? '开启音效' : 'Unmute') : (activeLang === 'zh' ? '静音' : 'Mute')}
            >
              {prefs.muted ? '🔇' : '🔊'}
            </button>

            <button
              type="button"
              className="hpp-icon-btn"
              onClick={() => updatePrefs({ collapsed: true })}
              aria-label={activeLang === 'zh' ? '收起为灵球' : 'Collapse to orb'}
              title={activeLang === 'zh' ? '收起' : 'Collapse'}
            >
              −
            </button>

            {enableHotkey && <span className="hpp-hotkey-hint" aria-hidden="true">L</span>}
          </div>

          <div
            ref={popoverRef}
            id={popoverId}
            className="hpp-popover"
            {...({ popover: 'auto' } as Record<string, string>)}
            style={{
              position: 'fixed',
              left: `${popoverCoords.left}px`,
              top: `${popoverCoords.top}px`,
              zIndex: 1200,
            }}
          >
            <div className="hpp-popover-head">
              <span>{activeLang === 'zh' ? '暗夜页宠 · 切换装扮' : 'Haunted Costumes'}</span>
              <span>{persisted.counter.businessDate}</span>
            </div>

            <div className="hpp-popover-stats">
              <div>
                <span className="hpp-stat-val">{displayCounts.today}</span>
                <span className="hpp-stat-lbl">{activeLang === 'zh' ? '今日' : 'Today'}</span>
              </div>
              <div>
                <span className="hpp-stat-val">{displayCounts.yesterday}</span>
                <span className="hpp-stat-lbl">{activeLang === 'zh' ? '昨日' : 'Yesterday'}</span>
              </div>
              <div>
                <span className="hpp-stat-val">{persisted.counter.myCount}</span>
                <span className="hpp-stat-lbl">{activeLang === 'zh' ? '我的' : 'Mine'}</span>
              </div>
            </div>

            <div className="hpp-theme-list">
              <button
                type="button"
                className="hpp-theme-option"
                aria-pressed={prefs.themeId === 'auto' && !externalThemeId}
                onClick={() => updatePrefs({ themeId: 'auto' })}
              >
                <span>{activeLang === 'zh' ? '🌙 每日自动轮换 (04:00)' : '🌙 Daily Auto-Rotation'}</span>
                <span className="hpp-theme-swatch" style={{ background: activeTheme.accentColor }} />
              </button>

              {resolvedThemes.map((t) => {
                const selected = (externalThemeId ?? prefs.themeId) === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className="hpp-theme-option"
                    aria-pressed={selected}
                    onClick={() => updatePrefs({ themeId: t.id })}
                  >
                    <span>{getThemeLabel(t.name, activeLang)}</span>
                    <span className="hpp-theme-swatch" style={{ background: t.accentColor }} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <span className="hpp-sr-only" aria-live="polite">
        {statusAnnouncement}
      </span>
    </div>
  );
};

export default FunPetWidget;
