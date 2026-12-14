/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GamepadControls, ReservePowerItem } from '../game/types.ts';
import { canPersistOptionalLocalData } from '../game/legalCompliance.ts';
import {
  ArrowLeft,
  ArrowRight,
  ArrowDown,
  ArrowUp,
  Volume2,
  VolumeX,
  Pause,
  Play,
  Zap,
  Vibrate,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sliders,
  Users,
  Settings,
} from 'lucide-react';

interface TouchControlsProps {
  controls: GamepadControls;
  onControlChange: (key: keyof GamepadControls, active: boolean) => void;
  isPaused?: boolean;
  onTogglePause?: () => void;
  onSelectAction?: () => void;
  reservePowerUp?: ReservePowerItem | null;
  canExitClearedWorldStage?: boolean;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onRestart?: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onOpenMultiplayer?: () => void;
  onOpenSettings?: () => void;
  multiplayerConnected?: boolean;
  /** 'canvas-overlay' renders transparent controls directly over the canvas; 'docked' renders the solid gamepad bar below */
  variant?: 'canvas-overlay' | 'docked';
}

interface ActionHitResult {
  a: boolean;
  b: boolean;
  combo: boolean;
  spin: boolean;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  controls,
  onControlChange,
  isPaused = false,
  onTogglePause,
  onSelectAction,
  reservePowerUp = null,
  canExitClearedWorldStage = false,
  isMuted = false,
  onToggleMute,
  onRestart,
  isFullscreen = false,
  onToggleFullscreen,
  onOpenMultiplayer,
  onOpenSettings,
  multiplayerConnected = false,
  variant = 'docked',
}) => {
  // Mobile preferences (persisted in localStorage)
  const [hapticEnabled, setHapticEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('smb_mobile_haptic');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const [autoRunEnabled, setAutoRunEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('smb_mobile_autorun');
      return saved === 'true';
    } catch {
      return false;
    }
  });

  const [controlSize, setControlSize] = useState<'normal' | 'large' | 'xl'>(() => {
    try {
      const saved = localStorage.getItem('smb_mobile_size');
      if (saved === 'xl' || saved === 'large') return saved;
      return 'normal';
    } catch {
      return 'normal';
    }
  });

  const [isCompactLandscape, setIsCompactLandscape] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth > window.innerHeight && window.innerHeight <= 540;
  });

  const [isCompactPortrait, setIsCompactPortrait] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 520 && window.innerHeight >= window.innerWidth;
  });

  useEffect(() => {
    const updateOrientationLayout = () => {
      setIsCompactLandscape(window.innerWidth > window.innerHeight && window.innerHeight <= 540);
      setIsCompactPortrait(window.innerWidth < 520 && window.innerHeight >= window.innerWidth);
    };
    window.addEventListener('resize', updateOrientationLayout);
    window.addEventListener('orientationchange', updateOrientationLayout);
    return () => {
      window.removeEventListener('resize', updateOrientationLayout);
      window.removeEventListener('orientationchange', updateOrientationLayout);
    };
  }, []);

  // D-Pad Touch / Mouse State & Visual Knob Position
  const dpadRef = useRef<HTMLDivElement>(null);
  const dpadTouchIdRef = useRef<number | null>(null);
  const dpadMouseActiveRef = useRef<boolean>(false);
  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const activeDirectionsRef = useRef<{ left: boolean; right: boolean; up: boolean; down: boolean }>({
    left: false,
    right: false,
    up: false,
    down: false,
  });

  // Action Buttons Zone & Multi-Touch / Slide Hit-Detection Refs
  const actionZoneRef = useRef<HTMLDivElement>(null);
  const btnBRef = useRef<HTMLButtonElement>(null);
  const btnARef = useRef<HTMLButtonElement>(null);
  const btnComboRef = useRef<HTMLButtonElement>(null);
  const btnSpinRef = useRef<HTMLButtonElement>(null);
  const actionTouchIdsRef = useRef<Set<number>>(new Set());
  const actionMouseActiveRef = useRef<boolean>(false);
  const activeActionsRef = useRef<{ jump: boolean; run: boolean; spinJump: boolean }>({
    jump: false,
    run: false,
    spinJump: false,
  });
  const [pressedButtons, setPressedButtons] = useState<ActionHitResult>({
    a: false,
    b: false,
    combo: false,
    spin: false,
  });

  // Haptic Feedback Helper
  const triggerHaptic = useCallback(
    (ms: number = 10) => {
      if (!hapticEnabled) return;
      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(ms);
        }
      } catch {
        // Haptics not allowed
      }
    },
    [hapticEnabled]
  );

  // Sync Auto-Run state with GameEngine controls
  useEffect(() => {
    if (autoRunEnabled) {
      activeActionsRef.current.run = true;
      onControlChange('run', true);
    } else if (!pressedButtons.b && !pressedButtons.combo) {
      activeActionsRef.current.run = false;
      onControlChange('run', false);
    }
    try {
      if (canPersistOptionalLocalData()) {
        localStorage.setItem('smb_mobile_autorun', String(autoRunEnabled));
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRunEnabled, onControlChange]);

  // Persist Haptic Preference
  const toggleHaptic = () => {
    const next = !hapticEnabled;
    setHapticEnabled(next);
    if (next) triggerHaptic(20);
    try {
      if (canPersistOptionalLocalData()) {
        localStorage.setItem('smb_mobile_haptic', String(next));
      }
    } catch {
      // ignore
    }
  };

  // Toggle Auto-Run
  const toggleAutoRun = () => {
    const next = !autoRunEnabled;
    setAutoRunEnabled(next);
    triggerHaptic(next ? 25 : 15);
  };

  // Toggle Size (normal -> large -> xl -> normal)
  const toggleSize = () => {
    const next: 'normal' | 'large' | 'xl' =
      controlSize === 'normal' ? 'large' : controlSize === 'large' ? 'xl' : 'normal';
    setControlSize(next);
    triggerHaptic(15);
    try {
      if (canPersistOptionalLocalData()) {
        localStorage.setItem('smb_mobile_size', next);
      }
    } catch {
      // ignore
    }
  };

  // --- PROPORTIONAL GEOMETRIC D-PAD HIT-DETECTION ---
  const processDpadPoint = useCallback(
    (clientX: number, clientY: number) => {
      if (!dpadRef.current) return;
      const rect = dpadRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const radius = Math.min(rect.width, rect.height) / 2;

      const dx = clientX - centerX;
      const dy = clientY - centerY;
      const dist = Math.hypot(dx, dy);
      const maxRadius = Math.max(12, radius - Math.max(8, radius * 0.16));

      const clampedDist = Math.min(dist, maxRadius);
      const angle = Math.atan2(dy, dx);
      setKnobPos({
        x: clampedDist * Math.cos(angle),
        y: clampedDist * Math.sin(angle),
      });

      const deadzone = Math.max(5, radius * 0.13);
      const horizThreshold = Math.max(7, radius * 0.17);
      // Require more deliberate vertical deflection so running left/right does not accidentally duck
      const vertThreshold = Math.max(12, radius * 0.31);

      let nextLeft = false;
      let nextRight = false;
      let nextUp = false;
      let nextDown = false;

      if (dist > deadzone) {
        if (dx < -horizThreshold) nextLeft = true;
        else if (dx > horizThreshold) nextRight = true;

        const strongHorizontalRun = Math.abs(dx) > Math.abs(dy) * 1.45;
        const effectiveVertThreshold = strongHorizontalRun ? Math.max(vertThreshold, radius * 0.44) : vertThreshold;

        if (dy < -effectiveVertThreshold) nextUp = true;
        else if (dy > effectiveVertThreshold) nextDown = true;

        // Ensure zero dead-spots along diagonals just outside the deadzone ring
        if (!nextLeft && !nextRight && !nextUp && !nextDown) {
          if (Math.abs(dx) >= Math.abs(dy)) {
            if (dx < 0) nextLeft = true;
            else nextRight = true;
          } else {
            if (dy < 0) nextUp = true;
            else nextDown = true;
          }
        }
      }

      const prev = activeDirectionsRef.current;
      let directionChanged = false;

      if (prev.left !== nextLeft) {
        activeDirectionsRef.current.left = nextLeft;
        onControlChange('left', nextLeft);
        directionChanged = true;
      }
      if (prev.right !== nextRight) {
        activeDirectionsRef.current.right = nextRight;
        onControlChange('right', nextRight);
        directionChanged = true;
      }
      if (prev.up !== nextUp) {
        activeDirectionsRef.current.up = nextUp;
        onControlChange('up', nextUp);
        directionChanged = true;
      }
      if (prev.down !== nextDown) {
        activeDirectionsRef.current.down = nextDown;
        onControlChange('down', nextDown);
        directionChanged = true;
      }

      if (directionChanged && (nextLeft || nextRight || nextUp || nextDown)) {
        triggerHaptic(8);
      }
    },
    [onControlChange, triggerHaptic]
  );

  const releaseDpad = useCallback(() => {
    dpadTouchIdRef.current = null;
    dpadMouseActiveRef.current = false;
    setKnobPos({ x: 0, y: 0 });

    if (activeDirectionsRef.current.left) {
      activeDirectionsRef.current.left = false;
      onControlChange('left', false);
    }
    if (activeDirectionsRef.current.right) {
      activeDirectionsRef.current.right = false;
      onControlChange('right', false);
    }
    if (activeDirectionsRef.current.up) {
      activeDirectionsRef.current.up = false;
      onControlChange('up', false);
    }
    if (activeDirectionsRef.current.down) {
      activeDirectionsRef.current.down = false;
      onControlChange('down', false);
    }
  }, [onControlChange]);

  const handleDpadTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    // Recover cleanly if a previous touch ID went stale without firing touchend
    if (dpadTouchIdRef.current !== null) {
      let stillActive = false;
      for (let i = 0; i < e.touches.length; i++) {
        if (e.touches[i].identifier === dpadTouchIdRef.current) {
          stillActive = true;
          break;
        }
      }
      if (stillActive) return;
    }
    const touch = e.changedTouches[0];
    if (!touch) return;
    dpadTouchIdRef.current = touch.identifier;
    processDpadPoint(touch.clientX, touch.clientY);
  };

  const handleDpadTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (dpadTouchIdRef.current === null) return;
    for (let i = 0; i < e.touches.length; i++) {
      const touch = e.touches[i];
      if (touch.identifier === dpadTouchIdRef.current) {
        processDpadPoint(touch.clientX, touch.clientY);
        return;
      }
    }
  };

  const handleDpadTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (dpadTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === dpadTouchIdRef.current) {
        releaseDpad();
        return;
      }
    }
    // Also check if the tracked touch disappeared from active touches
    let stillActive = false;
    for (let i = 0; i < e.touches.length; i++) {
      if (e.touches[i].identifier === dpadTouchIdRef.current) {
        stillActive = true;
        break;
      }
    }
    if (!stillActive) {
      releaseDpad();
    }
  };

  const handleDpadMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dpadTouchIdRef.current !== null) return;
    e.preventDefault();
    dpadMouseActiveRef.current = true;
    processDpadPoint(e.clientX, e.clientY);
  };

  // --- UNIFIED GEOMETRIC HIT-DETECTION FOR ACTION BUTTONS (A / B / B+A) ---
  const evaluateActionPoint = useCallback((clientX: number, clientY: number, allowNearestFallback: boolean): ActionHitResult => {
    const checkCircle = (el: HTMLButtonElement | null, padPx: number): { hit: boolean; dist: number; radius: number } => {
      if (!el) return { hit: false, dist: Infinity, radius: 0 };
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const radius = Math.max(r.width, r.height) / 2;
      const dist = Math.hypot(clientX - cx, clientY - cy);
      return { hit: dist <= radius + padPx, dist, radius };
    };

    const hitA = checkCircle(btnARef.current, 10);
    const hitB = checkCircle(btnBRef.current, 10);
    const hitCombo = checkCircle(btnComboRef.current, 7);
    const hitSpin = checkCircle(btnSpinRef.current, 7);

    let a = hitA.hit;
    let b = hitB.hit;
    let combo = hitCombo.hit;
    let spin = hitSpin.hit;

    // Ergonomic thumb-roll bridge between B (Run) and A (Jump): sliding between both holds B+A smoothly
    if (
      hitA.radius > 0 &&
      hitB.radius > 0 &&
      hitA.dist <= hitA.radius + 14 &&
      hitB.dist <= hitB.radius + 14
    ) {
      a = true;
      b = true;
    }

    // Fallback to nearest button within generous outer margin so fast edge taps never drop
    if (!a && !b && !combo && !spin && allowNearestFallback) {
      const candidates: { key: keyof ActionHitResult; dist: number; limit: number }[] = [
        { key: 'a', dist: hitA.dist, limit: hitA.radius + 20 },
        { key: 'b', dist: hitB.dist, limit: hitB.radius + 20 },
        { key: 'combo', dist: hitCombo.dist, limit: hitCombo.radius + 14 },
        { key: 'spin', dist: hitSpin.dist, limit: hitSpin.radius + 14 },
      ];
      candidates.sort((x, y) => x.dist - y.dist);
      if (candidates[0].dist <= candidates[0].limit) {
        if (candidates[0].key === 'a') a = true;
        else if (candidates[0].key === 'b') b = true;
        else if (candidates[0].key === 'spin') spin = true;
        else combo = true;
      }
    }

    return { a, b, combo, spin };
  }, []);

  const applyActionAggregate = useCallback(
    (agg: ActionHitResult) => {
      const nextJump = agg.a || agg.combo;
      const nextRun = autoRunEnabled || agg.b || agg.combo;
      const nextSpin = agg.spin;

      setPressedButtons(prev =>
        prev.a === agg.a && prev.b === agg.b && prev.combo === agg.combo && prev.spin === agg.spin ? prev : agg
      );

      if (activeActionsRef.current.jump !== nextJump) {
        activeActionsRef.current.jump = nextJump;
        onControlChange('jump', nextJump);
        if (nextJump) triggerHaptic(14);
      }

      if (activeActionsRef.current.run !== nextRun) {
        activeActionsRef.current.run = nextRun;
        onControlChange('run', nextRun);
        if (nextRun) triggerHaptic(10);
      }

      if (activeActionsRef.current.spinJump !== nextSpin) {
        activeActionsRef.current.spinJump = nextSpin;
        onControlChange('spinJump', nextSpin);
        if (nextSpin) triggerHaptic(16);
      }
    },
    [autoRunEnabled, onControlChange, triggerHaptic]
  );

  const releaseAllActionButtons = useCallback(
    (forceClearRun: boolean = false) => {
      actionTouchIdsRef.current.clear();
      actionMouseActiveRef.current = false;
      setPressedButtons({ a: false, b: false, combo: false, spin: false });

      if (activeActionsRef.current.jump) {
        activeActionsRef.current.jump = false;
        onControlChange('jump', false);
      }
      if (activeActionsRef.current.spinJump) {
        activeActionsRef.current.spinJump = false;
        onControlChange('spinJump', false);
      }
      const keepRun = !forceClearRun && autoRunEnabled;
      if (activeActionsRef.current.run !== keepRun) {
        activeActionsRef.current.run = keepRun;
        onControlChange('run', keepRun);
      }
    },
    [autoRunEnabled, onControlChange]
  );

  const syncActionTouches = useCallback(
    (touches: React.TouchList) => {
      const zoneRect = actionZoneRef.current?.getBoundingClientRect();
      const margin = 14;
      const nextTrackedIds = new Set<number>();
      let anyA = false;
      let anyB = false;
      let anyCombo = false;
      let anySpin = false;

      for (let i = 0; i < touches.length; i++) {
        const t = touches[i];
        if (t.identifier === dpadTouchIdRef.current) continue;

        const wasTracked = actionTouchIdsRef.current.has(t.identifier);
        const insideZone = zoneRect
          ? t.clientX >= zoneRect.left - margin &&
            t.clientX <= zoneRect.right + margin &&
            t.clientY >= zoneRect.top - margin &&
            t.clientY <= zoneRect.bottom + margin
          : false;

        if (!wasTracked && !insideZone) continue;

        nextTrackedIds.add(t.identifier);
        const hit = evaluateActionPoint(t.clientX, t.clientY, !wasTracked || insideZone);
        if (hit.a) anyA = true;
        if (hit.b) anyB = true;
        if (hit.combo) anyCombo = true;
        if (hit.spin) anySpin = true;
      }

      actionTouchIdsRef.current = nextTrackedIds;
      applyActionAggregate({ a: anyA, b: anyB, combo: anyCombo, spin: anySpin });
    },
    [applyActionAggregate, evaluateActionPoint]
  );

  const handleActionTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    syncActionTouches(e.touches);
  };

  const handleActionTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    syncActionTouches(e.touches);
  };

  const handleActionTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    syncActionTouches(e.touches);
  };

  const handleActionMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (actionTouchIdsRef.current.size > 0) return;
    e.preventDefault();
    actionMouseActiveRef.current = true;
    const hit = evaluateActionPoint(e.clientX, e.clientY, true);
    applyActionAggregate(hit);
  };

  // Global mouse drag & release safety for both D-pad and Action Zone
  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      if (dpadMouseActiveRef.current) {
        processDpadPoint(e.clientX, e.clientY);
      }
      if (actionMouseActiveRef.current) {
        const hit = evaluateActionPoint(e.clientX, e.clientY, false);
        applyActionAggregate(hit);
      }
    };
    const handleWindowMouseUp = () => {
      if (dpadMouseActiveRef.current) {
        releaseDpad();
      }
      if (actionMouseActiveRef.current) {
        releaseAllActionButtons(false);
      }
    };
    const handleWindowBlur = () => {
      releaseDpad();
      releaseAllActionButtons(false);
    };
    const handleVisibilityChange = () => {
      if (document.hidden) {
        releaseDpad();
        releaseAllActionButtons(false);
      }
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [applyActionAggregate, evaluateActionPoint, processDpadPoint, releaseAllActionButtons, releaseDpad]);

  // Prevent stuck controls if TouchControls unmounts mid-press (pause, death, modal, stage clear)
  useEffect(() => {
    return () => {
      releaseDpad();
      releaseAllActionButtons(true);
    };
  }, [releaseDpad, releaseAllActionButtons]);

  // Layout & Size scales (all interactive targets >= 44px on mobile for thumb comfort)
  const isLarge = controlSize === 'large';
  const isXl = controlSize === 'xl';
  const isCanvasOverlay = variant === 'canvas-overlay';
  const isOverlayLandscape = isFullscreen && isCompactLandscape;
  const isTranslucentOverlay = isCanvasOverlay || isOverlayLandscape;

  const dpadSizeClass = isCanvasOverlay
    ? isCompactPortrait
      ? isXl
        ? 'w-38 h-38'
        : isLarge
        ? 'w-34 h-34'
        : 'w-30 h-30'
      : isXl
      ? 'w-44 h-44 sm:w-48 sm:h-48'
      : isLarge
      ? 'w-38 h-38 sm:w-42 sm:h-42'
      : 'w-34 h-34 sm:w-38 sm:h-38'
    : isOverlayLandscape
    ? isXl
      ? 'w-44 h-44'
      : isLarge
      ? 'w-40 h-40'
      : 'w-36 h-36'
    : isXl
    ? 'w-52 h-52 sm:w-56 sm:h-56'
    : isLarge
    ? 'w-46 h-46 sm:w-50 sm:h-50'
    : 'w-40 h-40 sm:w-44 sm:h-44';

  const btnSizeClass = isCanvasOverlay
    ? isCompactPortrait
      ? isXl
        ? 'w-[70px] h-[70px] text-lg'
        : isLarge
        ? 'w-16 h-16 text-base'
        : 'w-14 h-14 text-sm'
      : isXl
      ? 'w-[76px] h-[76px] sm:w-20 sm:h-20 text-lg'
      : isLarge
      ? 'w-[68px] h-[68px] sm:w-[74px] sm:h-[74px] text-base'
      : 'w-15 h-15 sm:w-16 sm:h-16 text-base'
    : isOverlayLandscape
    ? isXl
      ? 'w-20 h-20 text-xl'
      : isLarge
      ? 'w-[72px] h-[72px] text-lg'
      : 'w-16 h-16 text-base'
    : isXl
    ? 'w-[86px] h-[86px] sm:w-24 sm:h-24 text-2xl'
    : isLarge
    ? 'w-[76px] h-[76px] sm:w-[84px] sm:h-[84px] text-xl'
    : 'w-[66px] h-[66px] sm:w-[72px] sm:h-[72px] text-lg';

  const comboBtnSizeClass = isCanvasOverlay
    ? isCompactPortrait
      ? isXl
        ? 'w-12 h-12 text-[9px]'
        : 'w-11 h-11 text-[8px]'
      : isXl
      ? 'w-14 h-14 text-[10px]'
      : 'w-12 h-12 sm:w-13 sm:h-13 text-[9px]'
    : isXl
    ? 'w-16 h-16 sm:w-17 sm:h-17 text-[10px]'
    : 'w-13 h-13 sm:w-14 sm:h-14 text-[9px]';

  const sizeLabel = isXl ? 'EXTRA' : isLarge ? 'GRANDE' : 'NORMAL';

  const isJumpActive = controls.jump || pressedButtons.a || pressedButtons.combo;
  const isRunActive = controls.run || autoRunEnabled || pressedButtons.b || pressedButtons.combo;
  const isSpinActive = Boolean(controls.spinJump) || pressedButtons.spin;

  // --- TRANSPARENT ON-CANVAS OVERLAY LAYOUT ---
  if (isCanvasOverlay) {
    return (
      <div
        aria-label="Controles táteis transparentes na tela"
        style={{
          paddingTop: 'max(0.45rem, env(safe-area-inset-top))',
          paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))',
          paddingLeft: 'max(0.65rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.65rem, env(safe-area-inset-right))',
        }}
        className="pointer-events-none absolute inset-0 z-[15] flex flex-col justify-between sm:p-3 select-none touch-none"
      >
        {/* Top Comfortable Quick-Actions Strip (split into left/right corner zones) */}
        <div className="w-full flex items-center justify-between gap-2 opacity-90 hover:opacity-100 transition-opacity">
          <div className="pointer-events-auto flex items-center gap-1.5 bg-black/35 backdrop-blur-xs border border-white/20 rounded-xl px-1.5 py-1 text-[10px]">
            <button
              type="button"
              onClick={toggleAutoRun}
              aria-label="Alternar Auto-Correr"
              aria-pressed={autoRunEnabled}
              title="Trava de Corrida (Auto-Run)"
              className={`min-h-[36px] sm:min-h-[40px] px-2.5 py-1 rounded-lg font-mono font-bold flex items-center gap-1 border transition cursor-pointer whitespace-nowrap shrink-0 ${
                autoRunEnabled
                  ? 'bg-amber-500/45 border-amber-300/90 text-amber-100'
                  : 'bg-black/30 border-white/20 text-white/85'
              }`}
            >
              <Zap className={`w-3.5 h-3.5 ${autoRunEnabled ? 'text-amber-300 fill-amber-300' : 'text-white/70'}`} />
              <span>AUTO</span>
            </button>

            <button
              type="button"
              onClick={toggleHaptic}
              aria-label={hapticEnabled ? 'Desativar Vibração' : 'Ativar Vibração'}
              aria-pressed={hapticEnabled}
              title={hapticEnabled ? 'Vibração Ativada' : 'Vibração Desativada'}
              className={`min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] p-1.5 rounded-lg border flex items-center justify-center transition cursor-pointer shrink-0 ${
                hapticEnabled
                  ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                  : 'bg-black/30 border-white/20 text-white/55'
              }`}
            >
              <Vibrate className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleSize}
              aria-label={`Alternar Tamanho dos Botões (${sizeLabel})`}
              title={`Tamanho dos Botões: ${sizeLabel}`}
              className="min-h-[36px] sm:min-h-[40px] px-2 py-1 rounded-lg bg-black/30 border border-white/20 text-white/90 font-mono font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">{sizeLabel}</span>
            </button>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 bg-black/35 backdrop-blur-xs border border-white/20 rounded-xl px-1.5 py-1 overflow-x-auto max-w-[62%]">
            {onOpenMultiplayer && (
              <button
                type="button"
                onClick={onOpenMultiplayer}
                aria-label="Abrir Multiplayer"
                title="Multiplayer"
                className={`min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] p-1.5 rounded-lg border flex items-center justify-center transition cursor-pointer shrink-0 ${
                  multiplayerConnected
                    ? 'bg-emerald-600/50 border-emerald-400/85 text-emerald-100'
                    : 'bg-black/30 border-white/20 text-emerald-300'
                }`}
              >
                <Users className="w-4 h-4" />
              </button>
            )}

            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Abrir Configurações"
                title="Configurações"
                className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] p-1.5 rounded-lg bg-black/30 border border-white/20 text-amber-300 flex items-center justify-center cursor-pointer shrink-0"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}

            {onToggleMute && (
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? 'Desmutar Som' : 'Mutar Som'}
                title={isMuted ? 'Desmutar Som' : 'Mutar Som'}
                className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] p-1.5 rounded-lg bg-black/30 border border-white/20 text-white/90 flex items-center justify-center cursor-pointer shrink-0"
              >
                {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
              </button>
            )}

            {onSelectAction && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(15);
                  onSelectAction();
                }}
                aria-label="Botão Select"
                title={
                  reservePowerUp
                    ? 'Select: Usar Power-Up da Carteira'
                    : canExitClearedWorldStage
                    ? 'Select: Sair da fase já passada (ou use Pausa + Select)'
                    : 'Select: Usar Power-Up da Carteira (em jogo) / Sair de fase já passada no Modo World'
                }
                className={`min-h-[36px] sm:min-h-[40px] px-2.5 py-1 rounded-lg border font-['Press_Start_2P',monospace] text-[9px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap shrink-0 ${
                  controls.select
                    ? 'bg-amber-400 text-black border-amber-200 font-bold'
                    : reservePowerUp
                    ? 'bg-amber-500/50 border-amber-300/90 text-amber-100'
                    : canExitClearedWorldStage
                    ? 'bg-emerald-600/50 border-emerald-300/85 text-emerald-100'
                    : 'bg-black/35 border-white/25 text-white/95'
                }`}
              >
                <span>SELECT</span>
              </button>
            )}

            {onTogglePause && (
              <button
                type="button"
                onClick={onTogglePause}
                aria-label={isPaused ? 'Continuar Jogo' : 'Pausar Jogo'}
                title={isPaused ? 'Continuar' : 'Pausar'}
                className={`min-h-[36px] sm:min-h-[40px] px-2.5 py-1 rounded-lg border font-['Press_Start_2P',monospace] text-[9px] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                  isPaused
                    ? 'bg-amber-500/80 text-black border-amber-300 font-bold'
                    : 'bg-black/35 border-white/25 text-white/95'
                }`}
              >
                {isPaused ? <Play className="w-3 h-3 fill-black" /> : <Pause className="w-3 h-3" />}
                <span>{isPaused ? 'VOLTAR' : 'PAUSA'}</span>
              </button>
            )}

            {onRestart && (
              <button
                type="button"
                onClick={onRestart}
                aria-label="Reiniciar Fase"
                title="Reiniciar"
                className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] p-1.5 rounded-lg bg-black/30 border border-white/20 text-white/90 flex items-center justify-center cursor-pointer shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}

            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label={isFullscreen ? 'Sair da Tela Cheia' : 'Tela Cheia'}
                title={isFullscreen ? 'Sair da Tela Cheia' : 'Tela Cheia'}
                className={`min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] p-1.5 rounded-lg border flex items-center justify-center cursor-pointer shrink-0 ${
                  isFullscreen
                    ? 'bg-emerald-600/45 border-emerald-400/85 text-emerald-100'
                    : 'bg-black/30 border-amber-400/60 text-amber-300'
                }`}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>

        {/* Bottom Ergonomic Thumb-Zone: D-Pad (Left) & Angled SNES Action Cluster (Right) */}
        <div className="w-full flex items-end justify-between pb-1.5 px-1 sm:px-2">
          {/* Transparent Virtual D-Pad */}
          <div className="pointer-events-auto flex flex-col items-center p-1">
            <div
              ref={dpadRef}
              aria-label="Direcional D-Pad"
              className={`relative ${dpadSizeClass} rounded-full bg-black/20 backdrop-blur-[2px] border-2 border-white/30 shadow-[0_4px_16px_rgba(0,0,0,0.35)] touch-none flex items-center justify-center select-none`}
              onTouchStart={handleDpadTouchStart}
              onTouchMove={handleDpadTouchMove}
              onTouchEnd={handleDpadTouchEnd}
              onTouchCancel={handleDpadTouchEnd}
              onMouseDown={handleDpadMouseDown}
            >
              {/* Transparent Cross Guides */}
              <div className="absolute inset-2.5 flex items-center justify-center pointer-events-none">
                <div className="w-9 h-full bg-white/[0.10] border border-white/20 rounded-lg" />
                <div className="absolute h-9 w-full bg-white/[0.10] border border-white/20 rounded-lg" />
              </div>

              {/* UP */}
              <div
                aria-label="Direcional Cima"
                data-direction="up"
                className={`pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                  controls.up
                    ? 'bg-amber-300/90 text-black scale-110 shadow-[0_0_12px_rgba(252,211,77,0.85)]'
                    : 'text-white/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                }`}
              >
                <ArrowUp className="w-4 h-4" />
              </div>

              {/* DOWN / DUCK */}
              <div
                aria-label="Direcional Agachar"
                data-direction="down"
                className={`pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                  controls.down
                    ? 'bg-amber-300/90 text-black scale-110 shadow-[0_0_12px_rgba(252,211,77,0.85)]'
                    : 'text-white/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                }`}
              >
                <ArrowDown className="w-4 h-4" />
              </div>

              {/* LEFT */}
              <div
                aria-label="Direcional Esquerda"
                data-direction="left"
                className={`pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                  controls.left
                    ? 'bg-amber-300/90 text-black scale-110 shadow-[0_0_12px_rgba(252,211,77,0.85)]'
                    : 'text-white/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                }`}
              >
                <ArrowLeft className="w-4 h-4" />
              </div>

              {/* RIGHT */}
              <div
                aria-label="Direcional Direita"
                data-direction="right"
                className={`pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                  controls.right
                    ? 'bg-amber-300/90 text-black scale-110 shadow-[0_0_12px_rgba(252,211,77,0.85)]'
                    : 'text-white/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                }`}
              >
                <ArrowRight className="w-4 h-4" />
              </div>

              {/* Transparent Center Thumb Puck */}
              <div
                className="pointer-events-none absolute w-10 h-10 rounded-full bg-white/20 border border-white/45 shadow-md flex items-center justify-center transition-transform duration-75"
                style={{
                  transform: `translate(${knobPos.x}px, ${knobPos.y}px)`,
                }}
              >
                <div
                  className={`w-3 h-3 rounded-full ${
                    controls.left || controls.right || controls.up || controls.down
                      ? 'bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.95)]'
                      : 'bg-white/55'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Unified Action Hit-Zone: Ergonomic Arc (B+A Combo, B Run/Fire, C Spin, A Jump) */}
          <div
            ref={actionZoneRef}
            aria-label="Botões de Ação A e B"
            className="pointer-events-auto flex items-end gap-3 sm:gap-4 p-1.5 touch-none select-none"
            onTouchStart={handleActionTouchStart}
            onTouchMove={handleActionTouchMove}
            onTouchEnd={handleActionTouchEnd}
            onTouchCancel={handleActionTouchEnd}
            onMouseDown={handleActionMouseDown}
          >
            {/* Combo B+A (Bottom-Left of thumb arc) */}
            <div className="flex flex-col items-center mb-1">
              <button
                ref={btnComboRef}
                type="button"
                aria-label="Botão Combo Correr e Pular"
                onClick={(e) => e.preventDefault()}
                className={`${comboBtnSizeClass} rounded-full backdrop-blur-[2px] border-2 flex items-center justify-center text-white font-['Press_Start_2P',monospace] font-bold shadow-md transition-all select-none touch-none ${
                  pressedButtons.combo
                    ? 'bg-purple-500/70 border-purple-100 scale-95 shadow-[0_0_14px_rgba(168,85,247,0.75)]'
                    : 'bg-purple-600/25 border-purple-200/60'
                }`}
              >
                <span className="pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">B+A</span>
              </button>
            </div>

            {/* B Button (Run / Fire) — Lower-Middle of thumb sweep */}
            <div className="flex flex-col items-center">
              <button
                ref={btnBRef}
                type="button"
                aria-label="Botão B Correr"
                onClick={(e) => e.preventDefault()}
                className={`${btnSizeClass} rounded-full border-2 backdrop-blur-[2px] flex items-center justify-center font-['Press_Start_2P',monospace] text-white font-bold shadow-lg transition-all select-none touch-none ${
                  isRunActive
                    ? 'bg-red-500/70 border-red-100 scale-95 shadow-[0_0_16px_rgba(248,113,113,0.8)]'
                    : 'bg-red-500/25 border-red-200/70'
                }`}
              >
                <span className="pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">B</span>
              </button>
              <span className="pointer-events-none text-[8px] font-['Press_Start_2P',monospace] text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] mt-1">
                {autoRunEnabled ? 'AUTO' : 'CORRER'}
              </span>
            </div>

            {/* A Button (Jump) & Spin Jump (C) — Generous vertical separation to avoid accidental taps */}
            <div className="flex flex-col items-center -translate-y-3.5 gap-2.5">
              <button
                ref={btnSpinRef}
                type="button"
                aria-label="Botão C Pulo Carpado"
                onClick={(e) => e.preventDefault()}
                className={`${comboBtnSizeClass} rounded-full border-2 backdrop-blur-[2px] flex items-center justify-center font-['Press_Start_2P',monospace] font-bold shadow-md transition-all select-none touch-none ${
                  isSpinActive
                    ? 'bg-cyan-400/75 border-cyan-100 text-black scale-95 shadow-[0_0_14px_rgba(34,211,238,0.8)]'
                    : 'bg-cyan-500/25 border-cyan-200/65 text-cyan-100'
                }`}
              >
                <span className="pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">C</span>
              </button>

              <button
                ref={btnARef}
                type="button"
                aria-label="Botão A Pular"
                onClick={(e) => e.preventDefault()}
                className={`${btnSizeClass} rounded-full border-2 backdrop-blur-[2px] flex items-center justify-center font-['Press_Start_2P',monospace] font-bold shadow-lg transition-all select-none touch-none ${
                  isJumpActive
                    ? 'bg-amber-400/75 border-amber-100 text-black scale-95 shadow-[0_0_18px_rgba(251,191,36,0.85)]'
                    : 'bg-amber-400/25 border-amber-200/75 text-white'
                }`}
              >
                <span className="pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">A</span>
              </button>
              <span className="pointer-events-none text-[8px] font-['Press_Start_2P',monospace] text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] -mt-1">
                PULAR
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- DOCKED / LANDSCAPE GAMEPAD BAR LAYOUT ---
  return (
    <div
      style={{
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
      className={
        isOverlayLandscape
          ? 'pointer-events-none absolute inset-x-0 bottom-0 z-30 w-full select-none touch-none px-3 pb-2 pt-1 transition-all'
          : 'w-full bg-stone-950/95 backdrop-blur-md select-none touch-none border-t border-stone-800/80 sm:px-6 py-3 sm:py-4 transition-all'
      }
    >
      {/* Top Mobile Quick-Actions Bar (All targets >= 40px–44px for effortless thumb taps) */}
      <div
        className={`pointer-events-auto max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs ${
          isOverlayLandscape
            ? 'pb-1.5 mb-1.5 bg-stone-950/75 backdrop-blur-xs px-2.5 py-1.5 rounded-xl border border-stone-800/75'
            : 'pb-2.5 mb-2 border-b border-stone-800/60'
        }`}
      >
        {/* Left: Auto-Run, Haptics & Size Toggles */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={toggleAutoRun}
            aria-label="Alternar Auto-Correr"
            aria-pressed={autoRunEnabled}
            title="Trava de Corrida (Auto-Run)"
            className={`min-h-[44px] px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap shrink-0 ${
              autoRunEnabled
                ? 'bg-amber-500/25 border-amber-400 text-amber-200 shadow-[0_0_10px_rgba(245,158,11,0.3)]'
                : 'bg-stone-900 border-stone-700 text-stone-300 hover:text-white'
            }`}
          >
            <Zap className={`w-4 h-4 ${autoRunEnabled ? 'text-amber-400 fill-amber-400' : 'text-stone-400'}`} />
            <span>{autoRunEnabled ? 'AUTO: ON' : 'AUTO-CORRER'}</span>
          </button>

          <button
            type="button"
            onClick={toggleHaptic}
            aria-label={hapticEnabled ? 'Desativar Vibração' : 'Ativar Vibração'}
            aria-pressed={hapticEnabled}
            title={hapticEnabled ? 'Vibração Ativada' : 'Vibração Desativada'}
            className={`min-h-[44px] min-w-[44px] px-2.5 py-1.5 rounded-lg border text-[11px] font-mono flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0 ${
              hapticEnabled
                ? 'bg-stone-900 border-emerald-500/70 text-emerald-300'
                : 'bg-stone-900 border-stone-700 text-stone-400'
            }`}
          >
            <Vibrate className="w-4 h-4" />
            <span className="hidden xs:inline">{hapticEnabled ? 'VIBRAR' : 'MUDO'}</span>
          </button>

          <button
            type="button"
            onClick={toggleSize}
            aria-label={`Alternar Tamanho dos Botões (${sizeLabel})`}
            title={`Tamanho dos Botões: ${sizeLabel}`}
            className="min-h-[44px] min-w-[44px] px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-[11px] font-mono font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sliders className="w-4 h-4 text-amber-300" />
            <span className="hidden xs:inline">{sizeLabel}</span>
          </button>
        </div>

        {/* Right: Quick In-Game Controls */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {onOpenMultiplayer && (
            <button
              type="button"
              onClick={onOpenMultiplayer}
              aria-label="Abrir Multiplayer"
              title="Multiplayer Online (Login Google)"
              className={`min-h-[44px] min-w-[44px] p-2 rounded-lg border flex items-center justify-center transition cursor-pointer shrink-0 ${
                multiplayerConnected
                  ? 'bg-emerald-950/90 border-emerald-500 text-emerald-300'
                  : 'bg-stone-900 border-emerald-700/60 text-emerald-400 hover:text-emerald-200'
              }`}
            >
              <Users className="w-4 h-4" />
            </button>
          )}

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Abrir Configurações"
              title="Fases, Modo Infinito e Configurações"
              className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-stone-900 border border-stone-700 text-amber-400 hover:text-amber-300 flex items-center justify-center cursor-pointer shrink-0"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}

          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Desmutar Som' : 'Mutar Som'}
              title={isMuted ? 'Desmutar Som' : 'Mutar Som'}
              className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-stone-900 border border-stone-700 text-stone-200 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            </button>
          )}

          {onSelectAction && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(15);
                onSelectAction();
              }}
              aria-label="Botão Select"
              title={
                reservePowerUp
                  ? 'Select (V / Tab): Soltar Power-Up da Carteira'
                  : canExitClearedWorldStage
                  ? 'Select (V / Tab): Sair da fase já passada no Modo World'
                  : 'Select (V / Tab): Usar Power-Up da Carteira / Sair de fase já passada no Modo World'
              }
              className={`min-h-[44px] px-3 py-1.5 rounded-lg border font-['Press_Start_2P',monospace] text-[9px] flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                controls.select
                  ? 'bg-amber-500 text-black border-amber-300 font-bold scale-95'
                  : reservePowerUp
                  ? 'bg-amber-950/90 border-amber-400 text-amber-200 shadow-[0_0_8px_rgba(245,158,11,0.35)]'
                  : canExitClearedWorldStage
                  ? 'bg-emerald-950/90 border-emerald-400/80 text-emerald-200 hover:bg-emerald-900'
                  : 'bg-stone-900 border-stone-700 text-stone-200 hover:text-white hover:border-stone-500'
              }`}
            >
              <span>SELECT</span>
            </button>
          )}

          {onTogglePause && (
            <button
              type="button"
              onClick={onTogglePause}
              aria-label={isPaused ? 'Continuar Jogo' : 'Pausar Jogo'}
              title={isPaused ? 'Continuar' : 'Pausar'}
              className={`min-h-[44px] px-3 py-1.5 rounded-lg border font-['Press_Start_2P',monospace] text-[9px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                isPaused
                  ? 'bg-amber-600 text-black border-amber-400 font-bold'
                  : 'bg-stone-900 border-stone-700 text-stone-200'
              }`}
            >
              {isPaused ? <Play className="w-3.5 h-3.5 fill-black" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{isPaused ? 'VOLTAR' : 'PAUSA'}</span>
            </button>
          )}

          {onRestart && (
            <button
              type="button"
              onClick={onRestart}
              aria-label="Reiniciar Fase"
              title="Reiniciar Jogo"
              className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-stone-900 border border-stone-700 text-stone-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Sair da Tela Cheia' : 'Tela Cheia'}
              title={isFullscreen ? 'Sair da Tela Cheia' : 'Tela Cheia'}
              className={`min-h-[44px] px-2.5 py-1.5 rounded-lg border flex items-center gap-1 text-[10px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                isFullscreen
                  ? 'bg-emerald-950/90 border-emerald-500 text-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.35)]'
                  : 'bg-stone-900 border-amber-500/60 text-amber-300 hover:text-white'
              }`}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span className="hidden xs:inline">{isFullscreen ? 'SAIR' : 'TELA'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Gamepad Surface: D-Pad (Left) and Ergonomic SNES Action Arc (Right) */}
      <div
        className={`max-w-4xl mx-auto flex items-end justify-between px-1 sm:px-2 pt-1 select-none ${
          isTranslucentOverlay ? 'opacity-90' : ''
        }`}
      >
        {/* --- CONTINUOUS ERGONOMIC VIRTUAL D-PAD --- */}
        <div className="pointer-events-auto flex flex-col items-center">
          <div
            ref={dpadRef}
            aria-label="Direcional D-Pad"
            className={`relative ${dpadSizeClass} rounded-full bg-stone-900/90 border-4 border-stone-700/90 shadow-[inset_0_3px_12px_rgba(0,0,0,0.85),0_6px_16px_rgba(0,0,0,0.55)] touch-none flex items-center justify-center select-none active:border-stone-600`}
            onTouchStart={handleDpadTouchStart}
            onTouchMove={handleDpadTouchMove}
            onTouchEnd={handleDpadTouchEnd}
            onTouchCancel={handleDpadTouchEnd}
            onMouseDown={handleDpadMouseDown}
          >
            <div className="absolute inset-2.5 flex items-center justify-center pointer-events-none opacity-45">
              <div className="w-11 h-full bg-stone-800 border border-stone-700/60 rounded-md" />
              <div className="absolute h-11 w-full bg-stone-800 border border-stone-700/60 rounded-md" />
            </div>

            <div
              aria-label="Direcional Cima"
              data-direction="up"
              className={`pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                controls.up ? 'bg-amber-400 text-black scale-110 shadow-[0_0_10px_rgba(245,158,11,0.85)]' : 'text-stone-400'
              }`}
            >
              <ArrowUp className="w-5 h-5" />
            </div>

            <div
              aria-label="Direcional Agachar"
              data-direction="down"
              className={`pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                controls.down ? 'bg-amber-400 text-black scale-110 shadow-[0_0_10px_rgba(245,158,11,0.85)]' : 'text-stone-400'
              }`}
            >
              <ArrowDown className="w-5 h-5" />
            </div>

            <div
              aria-label="Direcional Esquerda"
              data-direction="left"
              className={`pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                controls.left ? 'bg-amber-400 text-black scale-110 shadow-[0_0_10px_rgba(245,158,11,0.85)]' : 'text-stone-400'
              }`}
            >
              <ArrowLeft className="w-5 h-5" />
            </div>

            <div
              aria-label="Direcional Direita"
              data-direction="right"
              className={`pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                controls.right ? 'bg-amber-400 text-black scale-110 shadow-[0_0_10px_rgba(245,158,11,0.85)]' : 'text-stone-400'
              }`}
            >
              <ArrowRight className="w-5 h-5" />
            </div>

            <div
              className="absolute w-14 h-14 rounded-full bg-gradient-to-br from-stone-600 via-stone-800 to-stone-900 border-2 border-stone-500 shadow-[0_3px_10px_rgba(0,0,0,0.65)] flex items-center justify-center pointer-events-none transition-transform duration-75"
              style={{
                transform: `translate(${knobPos.x}px, ${knobPos.y}px)`,
              }}
            >
              <div className="w-6 h-6 rounded-full bg-gradient-to-tl from-stone-900 to-stone-700 border border-stone-600/70 shadow-inner flex items-center justify-center">
                <div
                  className={`w-2.5 h-2.5 rounded-full transition-colors ${
                    controls.left || controls.right || controls.up || controls.down ? 'bg-amber-400' : 'bg-stone-500'
                  }`}
                />
              </div>
            </div>
          </div>
          <span className="text-[10px] font-mono text-stone-400 mt-1.5 uppercase tracking-wider">Direcional</span>
        </div>

        {/* --- ERGONOMIC ACTION BUTTONS ZONE (RIGHT THUMB) --- */}
        <div
          ref={actionZoneRef}
          aria-label="Botões de Ação A e B"
          className="pointer-events-auto flex flex-col items-end touch-none select-none p-1"
          onTouchStart={handleActionTouchStart}
          onTouchMove={handleActionTouchMove}
          onTouchEnd={handleActionTouchEnd}
          onTouchCancel={handleActionTouchEnd}
          onMouseDown={handleActionMouseDown}
        >
          <div className="relative flex items-end gap-3.5 sm:gap-5 pr-1">
            <div className="flex flex-col items-center mb-1">
              <button
                ref={btnComboRef}
                type="button"
                aria-label="Botão Combo Correr e Pular"
                onClick={(e) => e.preventDefault()}
                className={`${comboBtnSizeClass} rounded-full border-2 shadow-[0_4px_10px_rgba(147,51,234,0.32)] flex flex-col items-center justify-center text-white font-['Press_Start_2P',monospace] font-bold transition-all select-none touch-none ${
                  pressedButtons.combo
                    ? 'bg-gradient-to-br from-purple-700 to-purple-900 border-purple-200 scale-95'
                    : 'bg-gradient-to-br from-purple-600/90 to-purple-800/90 border-purple-400/85'
                }`}
              >
                <span className="pointer-events-none">B+A</span>
              </button>
              <span className="pointer-events-none text-[9px] font-mono text-purple-300 font-bold mt-1.5">COMBO</span>
            </div>

            <div className="flex flex-col items-center">
              <button
                ref={btnBRef}
                type="button"
                aria-label="Botão B Correr"
                onClick={(e) => e.preventDefault()}
                className={`${btnSizeClass} rounded-full border-4 border-stone-900 flex flex-col items-center justify-center font-['Press_Start_2P',monospace] text-white font-bold shadow-[0_5px_12px_rgba(0,0,0,0.65)] transition-all select-none touch-none ${
                  isRunActive
                    ? 'bg-gradient-to-br from-red-600 to-red-800 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6),0_0_14px_rgba(239,68,68,0.6)] translate-y-0.5'
                    : 'bg-gradient-to-br from-red-500/90 to-red-700/90'
                }`}
              >
                <span className="pointer-events-none">B</span>
              </button>
              <span className="pointer-events-none text-[9px] font-['Press_Start_2P',monospace] text-stone-300 mt-1.5">
                {autoRunEnabled ? 'AUTO' : 'CORRER'}
              </span>
            </div>

            <div className="flex flex-col items-center -translate-y-4 gap-2.5">
              <button
                ref={btnSpinRef}
                type="button"
                aria-label="Botão C Pulo Carpado"
                onClick={(e) => e.preventDefault()}
                className={`${comboBtnSizeClass} rounded-full border-2 shadow-[0_4px_10px_rgba(6,182,212,0.32)] flex flex-col items-center justify-center font-['Press_Start_2P',monospace] font-bold transition-all select-none touch-none ${
                  isSpinActive
                    ? 'bg-gradient-to-br from-cyan-400 to-teal-600 border-cyan-100 text-black scale-95'
                    : 'bg-gradient-to-br from-cyan-600/90 to-teal-800/90 border-cyan-300/85 text-white'
                }`}
              >
                <span className="pointer-events-none">C</span>
              </button>

              <button
                ref={btnARef}
                type="button"
                aria-label="Botão A Pular"
                onClick={(e) => e.preventDefault()}
                className={`${btnSizeClass} rounded-full border-4 border-stone-900 flex flex-col items-center justify-center font-['Press_Start_2P',monospace] text-white font-bold shadow-[0_6px_16px_rgba(0,0,0,0.72)] transition-all select-none touch-none ${
                  isJumpActive
                    ? 'bg-gradient-to-br from-amber-500 to-amber-700 text-black shadow-[inset_0_2px_6px_rgba(0,0,0,0.5),0_0_16px_rgba(251,191,36,0.7)] translate-y-0.5'
                    : 'bg-gradient-to-br from-amber-500/90 to-red-600/90'
                }`}
              >
                <span className="pointer-events-none">A</span>
              </button>
              <span className="pointer-events-none text-[9px] font-['Press_Start_2P',monospace] text-amber-300 font-bold -mt-1">PULAR</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
