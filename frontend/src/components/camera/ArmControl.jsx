/**
 * ArmControl — Pi API /arm_control contract.
 * Restyled in flat mission-control aesthetics while preserving hold/pointer-capture logic.
 */
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Circle, CircleDot, RotateCcw, RotateCw } from 'lucide-react';
import { sendArmCommand, usePiApi } from '../../hooks/usePiApi';
import { useKeybindings } from '../../hooks/useKeybindings';
import { noteControlActivity, releaseToRemote, subscribeDashboardMode } from '../../lib/dashboardMode';
import StatusTag from '../ui/StatusTag';

const REPEAT_MS = 160;
const ZERO = { base: 0, arm: 0, wrist: 0, clawJ: 0, claw: 0, rot: 0, speed: 5, reset: false };

function makeCmd(overrides) {
  return { ...ZERO, ...overrides };
}

function clampAxis(v) {
  const n = Number(v);
  if (n > 0) return 1;
  if (n < 0) return -1;
  return 0;
}

function clampSpeed(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 5;
  return Math.max(1, Math.min(10, n));
}

function normalizeArmPayload(payload) {
  return {
    base: clampAxis(payload?.base),
    arm: clampAxis(payload?.arm),
    wrist: clampAxis(payload?.wrist),
    clawJ: clampAxis(payload?.clawJ),
    claw: clampAxis(payload?.claw),
    rot: clampAxis(payload?.rot),
    speed: clampSpeed(payload?.speed),
    reset: payload?.reset === true,
  };
}

function sendArm(payload) {
  sendArmCommand(normalizeArmPayload(payload));
}

const REMOTE_MODE_LABELS = {
  0: '0 · Drive',
  1: '1 · Arm',
  2: '2 · Dashboard (ONLINE)',
};

function isFormField(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

const ROWS = [
  {
    label: 'ROTATE',
    hint: 'Base spin',
    isRotate: true,
    neg: { Icon: RotateCcw, label: 'CCW', bindKey: 'baseCCW', payload: makeCmd({ rot: -1 }) },
    pos: { Icon: RotateCw, label: 'CW', bindKey: 'baseCW', payload: makeCmd({ rot: +1 }) },
  },
  {
    label: 'SHOULDER',
    hint: 'Hold UP to lift',
    neg: { Icon: ChevronDown, label: 'DOWN', bindKey: 'shoulderDown', payload: makeCmd({ arm: +1 }) },
    pos: { Icon: ChevronUp, label: 'UP', bindKey: 'shoulderUp', payload: makeCmd({ arm: -1 }) },
  },
  {
    label: 'SHOULDER 2',
    hint: 'Second pitch joint',
    neg: { Icon: ChevronDown, label: 'DOWN', bindKey: 'elbowDown', payload: makeCmd({ base: +1 }) },
    pos: { Icon: ChevronUp, label: 'UP', bindKey: 'elbowUp', payload: makeCmd({ base: -1 }) },
  },
  {
    label: 'WRIST',
    hint: '',
    neg: { Icon: ChevronDown, label: 'DOWN', bindKey: 'wristDown', payload: makeCmd({ wrist: -1 }) },
    pos: { Icon: ChevronUp, label: 'UP', bindKey: 'wristUp', payload: makeCmd({ wrist: +1 }) },
  },
  {
    label: 'CLAW JT',
    hint: '',
    neg: { Icon: ChevronDown, label: 'DOWN', bindKey: 'gripperClose', payload: makeCmd({ clawJ: -1 }) },
    pos: { Icon: ChevronUp, label: 'UP', bindKey: 'gripperOpen', payload: makeCmd({ clawJ: +1 }) },
  },
  {
    label: 'GRIPPER',
    hint: '',
    neg: { Icon: Circle, label: 'OPEN', bindKey: 'gripperOpen2', payload: makeCmd({ claw: -1 }) },
    pos: { Icon: CircleDot, label: 'CLOSE', bindKey: 'gripperClose2', payload: makeCmd({ claw: +1 }) },
  },
];

function ArmBtn({ label, Icon, keyHint, held, disabled, onPress, onRelease }) {
  const ref = useRef(null);

  function pointerDown(e) {
    if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors on unsupported devices
    }
    onPress?.();
  }

  function pointerUp(e) {
    try {
      if (ref.current?.hasPointerCapture?.(e.pointerId)) {
        ref.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    onRelease?.();
  }

  return (
    <button
      ref={ref}
      type="button"
      tabIndex={-1}
      disabled={disabled}
      aria-pressed={held}
      onPointerDown={pointerDown}
      onPointerUp={pointerUp}
      onPointerCancel={pointerUp}
      onLostPointerCapture={pointerUp}
      onContextMenu={(e) => e.preventDefault()}
      className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[2px] border px-2 py-1 font-mono text-[11px] font-medium select-none touch-none ${
        held
          ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
          : 'border-[var(--line)] bg-[var(--panel-2)] text-[var(--text)] hover:border-[var(--muted)]'
      } disabled:cursor-not-allowed disabled:opacity-35`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      <span>{label}</span>
      {keyHint && <span className="text-[10px] text-[var(--muted)]">{keyHint}</span>}
    </button>
  );
}

export default function ArmControl({ disabled = false, armSpeed = 5 }) {
  const { bindings } = useKeybindings();
  const { sensors } = usePiApi();
  const [heldIds, setHeldIds] = useState(() => new Set());
  const [rotSpeed, setRotSpeed] = useState(2);
  const [onlineOk, setOnlineOk] = useState(false);
  const remoteMode = sensors?.data?.remoteMode;
  const remoteModeLabel = remoteMode != null && REMOTE_MODE_LABELS[remoteMode]
    ? REMOTE_MODE_LABELS[remoteMode]
    : null;

  const intervalRef = useRef(null);
  const heldPayRef = useRef(null);
  const activeRef = useRef(new Map());
  const disabledRef = useRef(disabled);
  const armSpeedRef = useRef(armSpeed);
  const rotSpeedRef = useRef(2);
  const bindingsRef = useRef(bindings);

  disabledRef.current = disabled;
  armSpeedRef.current = armSpeed;
  bindingsRef.current = bindings;

  useEffect(() => subscribeDashboardMode(setOnlineOk), []);
  useEffect(() => () => clearInterval(intervalRef.current), []);

  function mergedPayload() {
    const merged = { ...ZERO, speed: armSpeedRef.current };
    let rotateSpeed = null;
    for (const payload of activeRef.current.values()) {
      for (const key of ['base', 'arm', 'wrist', 'clawJ', 'claw', 'rot']) {
        if (payload[key]) merged[key] = payload[key];
      }
      if (payload.rot) rotateSpeed = payload.speed;
    }
    if (
      rotateSpeed != null &&
      merged.base === 0 &&
      merged.arm === 0 &&
      merged.wrist === 0 &&
      merged.clawJ === 0 &&
      merged.claw === 0
    ) {
      merged.speed = rotateSpeed;
    }
    return merged;
  }

  function publish() {
    const ids = new Set(activeRef.current.keys());
    setHeldIds(ids);
    if (ids.size === 0) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
      heldPayRef.current = null;
      sendArm({ ...ZERO, speed: armSpeedRef.current });
      return;
    }
    const payload = mergedPayload();
    heldPayRef.current = payload;
    noteControlActivity();
    sendArm(payload);
    if (!intervalRef.current) {
      intervalRef.current = setInterval(() => {
        if (!heldPayRef.current) return;
        noteControlActivity();
        sendArm(heldPayRef.current);
      }, REPEAT_MS);
    }
  }

  function startHold(id, basePayload, isRotate) {
    if (disabledRef.current) return;
    const speed = isRotate ? rotSpeedRef.current : armSpeedRef.current;
    activeRef.current.set(id, { ...basePayload, speed });
    publish();
  }

  function stopHold(id) {
    if (id) {
      if (!activeRef.current.has(id)) return;
      activeRef.current.delete(id);
    } else {
      if (activeRef.current.size === 0) return;
      activeRef.current.clear();
    }
    publish();
  }

  function handleReset() {
    activeRef.current.clear();
    clearInterval(intervalRef.current);
    intervalRef.current = null;
    heldPayRef.current = null;
    setHeldIds(new Set());
    noteControlActivity();
    sendArm({ ...ZERO, speed: armSpeedRef.current, reset: true });
  }

  useEffect(() => {
    const heldKeys = new Set();

    function buildMap(b) {
      const map = {};
      ROWS.forEach((row, ri) => {
        [row.neg, row.pos].forEach((btn, bi) => {
          const code = b[btn.bindKey];
          if (code) map[code] = { id: `${ri}-${bi}`, payload: btn.payload, isRotate: !!row.isRotate };
        });
      });
      return map;
    }

    function onKeyDown(e) {
      if (isFormField(document.activeElement)) return;
      const info = buildMap(bindingsRef.current)[e.code];
      if (!info || heldKeys.has(e.code)) return;
      e.preventDefault();
      heldKeys.add(e.code);
      startHold(info.id, info.payload, info.isRotate);
    }

    function onKeyUp(e) {
      if (!heldKeys.has(e.code)) return;
      heldKeys.delete(e.code);
      const info = buildMap(bindingsRef.current)[e.code];
      if (info) stopHold(info.id);
    }

    function onBlur() {
      heldKeys.clear();
      stopHold();
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      heldKeys.clear();
    };
  }, []);

  function fmtKey(code) {
    if (!code) return '';
    const m = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'SPC' };
    return m[code] || (code.startsWith('Key') ? code.slice(3) : code);
  }

  const moving = heldIds.size > 0;

  return (
    <div
      className="space-y-2 rounded-[2px] border border-[var(--line)] bg-[var(--bg)] p-2.5 select-none touch-none"
      aria-label="Rover arm controls"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-1.5">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
            Manipulator Arm
          </span>
          {remoteModeLabel && (
            <span className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--muted)]">
              {remoteModeLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <StatusTag
            status={disabled ? 'offline' : moving ? 'accent' : onlineOk ? 'nominal' : 'unknown'}
            label={disabled ? 'PAUSED' : moving ? 'MOVING' : onlineOk ? 'ONLINE' : 'IDLE'}
          />
          <button
            type="button"
            tabIndex={-1}
            title="Give control back to the physical remote"
            onClick={() => {
              stopHold();
              releaseToRemote().catch(() => {});
            }}
            className="rounded-[2px] border border-[var(--danger)]/60 bg-[var(--alert-bg)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--danger)] hover:bg-[var(--danger)] hover:text-[var(--bg)]"
          >
            Release
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        {ROWS.map((row, ri) => (
          <div key={row.label} className="space-y-1">
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[var(--muted)]">
                {row.label}
              </span>
              {row.hint && <span className="font-mono text-[10px] text-[var(--muted)]">{row.hint}</span>}
            </div>
            <div className="flex gap-1.5">
              <ArmBtn
                Icon={row.neg.Icon}
                label={row.neg.label}
                keyHint={fmtKey(bindings[row.neg.bindKey])}
                held={heldIds.has(`${ri}-0`)}
                disabled={disabled}
                onPress={() => startHold(`${ri}-0`, row.neg.payload, !!row.isRotate)}
                onRelease={() => stopHold(`${ri}-0`)}
              />
              <ArmBtn
                Icon={row.pos.Icon}
                label={row.pos.label}
                keyHint={fmtKey(bindings[row.pos.bindKey])}
                held={heldIds.has(`${ri}-1`)}
                disabled={disabled}
                onPress={() => startHold(`${ri}-1`, row.pos.payload, !!row.isRotate)}
                onRelease={() => stopHold(`${ri}-1`)}
              />
            </div>
            {ri === 0 && (
              <label className="flex items-center gap-2 pt-0.5 font-mono text-[10px] text-[var(--muted)]">
                <span>SPIN</span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={rotSpeed}
                  tabIndex={-1}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setRotSpeed(v);
                    rotSpeedRef.current = v;
                  }}
                  className="speed-slider"
                />
                <span className="w-4 text-right text-[var(--accent)]">{rotSpeed}</span>
              </label>
            )}
          </div>
        ))}
      </div>

      <button
        type="button"
        tabIndex={-1}
        onClick={handleReset}
        disabled={disabled}
        className="w-full rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] py-1.5 font-mono text-[11px] font-medium text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)] disabled:opacity-35"
      >
        Reset arm to rest
      </button>
    </div>
  );
}
