/**
 * DriveControl — D-pad + E-stop with 100ms repeat loop and keyboard support.
 * Restyled in flat mission-control aesthetics (no gradients, no shadows, no emoji).
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, OctagonAlert, Square } from 'lucide-react';
import { sendDriveCommand } from '../../hooks/usePiApi';
import { useControlStats } from '../../hooks/useControlStats';
import { useKeybindings } from '../../hooks/useKeybindings';
import { noteControlActivity } from '../../lib/dashboardMode';
import StatusTag from '../ui/StatusTag';

const isMobile = () => typeof window !== 'undefined' && window.innerWidth < 768;

function isFormField(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function sendDrive(speed, steer) {
  sendDriveCommand({ speed, steer, estop: false });
}

export default function DriveControl({ disabled = false, driveSpeed = 70, link = 'disconnected' }) {
  const { bindings } = useKeybindings();
  const [estop, setEstop] = useState(false);
  const [heldKeys, setHeldKeys] = useState({ forward: false, backward: false, left: false, right: false });
  const mobile = isMobile();

  const pressedRef = useRef({ forward: false, backward: false, left: false, right: false });
  const estopRef = useRef(false);
  const driveSpeedRef = useRef(driveSpeed);
  const disabledRef = useRef(disabled);
  const bindingsRef = useRef(bindings);

  estopRef.current = estop;
  driveSpeedRef.current = driveSpeed;
  disabledRef.current = disabled;
  bindingsRef.current = bindings;

  function computeCmd() {
    const p = pressedRef.current;
    let speed = 0;
    let steer = 0;
    if (p.forward) speed = -driveSpeedRef.current;
    if (p.backward) speed = driveSpeedRef.current;
    if (p.left) steer = -100;
    if (p.right) steer = 100;
    return { speed, steer };
  }

  useEffect(() => {
    const iv = setInterval(() => {
      if (estopRef.current || disabledRef.current) return;
      const p = pressedRef.current;
      if (!p.forward && !p.backward && !p.left && !p.right) return;
      const { speed, steer } = computeCmd();
      noteControlActivity();
      sendDrive(speed, steer);
    }, 100);
    return () => clearInterval(iv);
  }, []);

  const press = (key) => {
    if (estopRef.current || disabledRef.current) return;
    pressedRef.current[key] = true;
    setHeldKeys((prev) => ({ ...prev, [key]: true }));
    const { speed, steer } = computeCmd();
    noteControlActivity();
    sendDrive(speed, steer);
  };

  const release = (key) => {
    pressedRef.current[key] = false;
    setHeldKeys((prev) => {
      const next = { ...prev, [key]: false };
      if (!next.forward && !next.backward && !next.left && !next.right) {
        if (!estopRef.current) sendDrive(0, 0);
      }
      return next;
    });
  };

  useEffect(() => {
    const SCROLL_PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
    const down = new Set();

    function codeToDir(code) {
      const b = bindingsRef.current;
      if (code === b.driveForward || code === b.driveForwardAlt) return 'forward';
      if (code === b.driveBack || code === b.driveBackAlt) return 'backward';
      if (code === b.driveLeft || code === b.driveLeftAlt) return 'left';
      if (code === b.driveRight || code === b.driveRightAlt) return 'right';
      return null;
    }

    function onKeyDown(e) {
      if (isFormField(document.activeElement)) return;
      if (SCROLL_PREVENT.has(e.code)) e.preventDefault();
      if (e.code === bindingsRef.current.eStop) {
        if (down.has(e.code)) return;
        down.add(e.code);
        pressedRef.current = { forward: false, backward: false, left: false, right: false };
        setHeldKeys({ forward: false, backward: false, left: false, right: false });
        estopRef.current = true;
        setEstop(true);
        sendDriveCommand({ speed: 0, steer: 0, estop: true });
        document.body.style.overflow = '';
        return;
      }
      const dir = codeToDir(e.code);
      if (!dir || down.has(e.code)) return;
      down.add(e.code);
      press(dir);
      document.body.style.overflow = 'hidden';
    }

    function onKeyUp(e) {
      if (isFormField(document.activeElement)) return;
      down.delete(e.code);
      const dir = codeToDir(e.code);
      if (!dir) return;
      release(dir);
      if (down.size === 0) document.body.style.overflow = '';
    }

    function onBlur() {
      down.clear();
      pressedRef.current = { forward: false, backward: false, left: false, right: false };
      setHeldKeys({ forward: false, backward: false, left: false, right: false });
      if (!estopRef.current) sendDrive(0, 0);
      document.body.style.overflow = '';
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.body.style.overflow = '';
    };
  }, []);

  function handleEstop() {
    pressedRef.current = { forward: false, backward: false, left: false, right: false };
    setHeldKeys({ forward: false, backward: false, left: false, right: false });
    setEstop(true);
    sendDriveCommand({ speed: 0, steer: 0, estop: true });
    document.body.style.overflow = '';
  }

  function liftEstop() {
    setEstop(false);
    sendDriveCommand({ speed: 0, steer: 0, estop: false });
  }

  function btnProps(key) {
    return {
      onPointerDown: (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        press(key);
      },
      onPointerUp: (e) => {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        release(key);
      },
      onPointerCancel: () => release(key),
      onContextMenu: (e) => e.preventDefault(),
    };
  }

  const stats = useControlStats();
  const isDisabled = disabled || estop;
  const anyHeld = heldKeys.forward || heldKeys.backward || heldKeys.left || heldKeys.right;

  const fmtKey = (code) => {
    if (!code) return '?';
    const m = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'SPC' };
    return m[code] || (code.startsWith('Key') ? code.slice(3) : code);
  };

  const dpadBtnClass = (active) =>
    `flex h-14 w-14 flex-col items-center justify-center gap-0.5 rounded-[2px] border select-none touch-none ${
      active
        ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
        : 'border-[var(--line)] bg-[var(--panel-2)] text-[var(--text)] hover:border-[var(--muted)]'
    } disabled:opacity-30 disabled:cursor-not-allowed`;

  return (
    <div
      className="space-y-2.5 rounded-[2px] border border-[var(--line)] bg-[var(--bg)] p-2.5 select-none touch-none"
      aria-label="Rover drive controls"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
          Drive Control
        </span>
        <div className="flex items-center gap-2">
          <StatusTag
            status={estop ? 'alarm' : disabled ? 'offline' : anyHeld ? 'nominal' : 'accent'}
            label={estop ? 'E-STOP' : disabled ? link.toUpperCase() : anyHeld ? 'DRIVING' : 'READY'}
          />
          {stats.lastRttMs !== null && (
            <span className="font-mono text-[10px] tabular-nums text-[var(--muted)]">
              {stats.lastRttMs}ms
            </span>
          )}
        </div>
      </div>

      {/* D-pad */}
      <div className="mx-auto grid w-fit grid-cols-3 grid-rows-3 gap-1.5">
        <div />
        <button type="button" disabled={isDisabled} className={dpadBtnClass(heldKeys.forward)} {...btnProps('forward')} tabIndex={-1} aria-label="Drive forward">
          <ArrowUp className="h-4 w-4" strokeWidth={1.5} />
          {!mobile && <span className="font-mono text-[9px] text-[var(--muted)]">{fmtKey(bindings.driveForwardAlt)}</span>}
        </button>
        <div />

        <button type="button" disabled={isDisabled} className={dpadBtnClass(heldKeys.left)} {...btnProps('left')} tabIndex={-1} aria-label="Steer left">
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          {!mobile && <span className="font-mono text-[9px] text-[var(--muted)]">{fmtKey(bindings.driveLeftAlt)}</span>}
        </button>
        <div className="flex h-14 w-14 items-center justify-center rounded-[2px] border border-[var(--line)] bg-[var(--panel)] text-[var(--muted)]">
          <Square className="h-3.5 w-3.5" strokeWidth={1.5} />
        </div>
        <button type="button" disabled={isDisabled} className={dpadBtnClass(heldKeys.right)} {...btnProps('right')} tabIndex={-1} aria-label="Steer right">
          <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          {!mobile && <span className="font-mono text-[9px] text-[var(--muted)]">{fmtKey(bindings.driveRightAlt)}</span>}
        </button>

        <div />
        <button type="button" disabled={isDisabled} className={dpadBtnClass(heldKeys.backward)} {...btnProps('backward')} tabIndex={-1} aria-label="Drive backward">
          <ArrowDown className="h-4 w-4" strokeWidth={1.5} />
          {!mobile && <span className="font-mono text-[9px] text-[var(--muted)]">{fmtKey(bindings.driveBackAlt)}</span>}
        </button>
        <div />
      </div>

      <button
        type="button"
        onClick={estop ? liftEstop : handleEstop}
        aria-label="Emergency stop"
        className={`flex w-full items-center justify-center gap-2 rounded-[2px] border py-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] ${
          estop
            ? 'border-[var(--danger)] bg-[var(--danger)] text-[var(--bg)]'
            : 'border-[var(--danger)] bg-[var(--alert-bg)] text-[var(--danger)] hover:bg-[var(--danger)] hover:text-[var(--bg)]'
        }`}
      >
        <OctagonAlert className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        <span>{estop ? 'Lift E-Stop' : 'Emergency Stop'}</span>
      </button>
    </div>
  );
}
