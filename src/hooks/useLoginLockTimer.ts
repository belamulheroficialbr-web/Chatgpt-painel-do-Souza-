import { useCallback, useEffect, useRef, useState } from 'react';
import type { AuthRole, LoginAttemptOutcome } from '../store/useAuth';
import { useAuth } from '../store/useAuth';

export function formatCountdownMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function useLoginLockTimer(loginType: AuthRole, identifier: string) {
  const { getLoginLockStatus } = useAuth();
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [lockLevel, setLockLevel] = useState(0);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | undefined>(
    undefined
  );
  const lastFetchedKeyRef = useRef<string>('');

  const applyServerLockState = useCallback(
    (payload: {
      locked?: boolean;
      retryAfterSeconds?: number;
      lockedUntil?: number | null;
      lockLevel?: number;
      attemptsRemaining?: number;
    }) => {
      if (typeof payload.lockLevel === 'number') {
        setLockLevel(payload.lockLevel);
      }
      if (typeof payload.attemptsRemaining === 'number') {
        setAttemptsRemaining(payload.attemptsRemaining);
      }
      if (payload.locked && (payload.retryAfterSeconds || payload.lockedUntil)) {
        const targetTs =
          payload.lockedUntil && payload.lockedUntil > Date.now()
            ? payload.lockedUntil
            : Date.now() + Math.max(1, payload.retryAfterSeconds || 0) * 1000;
        setLockedUntil(targetTs);
        setRemainingSeconds(Math.max(1, Math.ceil((targetTs - Date.now()) / 1000)));
      } else if (payload.locked === false) {
        setLockedUntil(null);
        setRemainingSeconds(0);
      }
    },
    []
  );

  const syncFromLoginOutcome = useCallback(
    (outcome: LoginAttemptOutcome) => {
      if (outcome.ok) {
        setLockedUntil(null);
        setRemainingSeconds(0);
        setLockLevel(0);
        setAttemptsRemaining(undefined);
        return;
      }
      applyServerLockState(outcome);
    },
    [applyServerLockState]
  );

  // Sync lock status from server on mount & identifier change (survives page refresh / browser switch)
  useEffect(() => {
    const normalizedId = identifier.trim().toLowerCase();
    const lookupKey = `${loginType}::${normalizedId}`;
    let active = true;

    const runCheck = async () => {
      const status = await getLoginLockStatus({
        loginType,
        identifier: normalizedId,
      });
      if (!active) return;
      lastFetchedKeyRef.current = lookupKey;
      applyServerLockState(status);
    };

    const delayMs = lastFetchedKeyRef.current === '' ? 0 : 250;
    const timer = window.setTimeout(() => {
      void runCheck();
    }, delayMs);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [loginType, identifier, getLoginLockStatus, applyServerLockState]);

  // Live 1-second countdown driven by lockedUntil
  useEffect(() => {
    if (!lockedUntil) {
      setRemainingSeconds(0);
      return;
    }

    const updateTick = () => {
      const diff = Math.ceil((lockedUntil - Date.now()) / 1000);
      if (diff <= 0) {
        setRemainingSeconds(0);
        setLockedUntil(null);
        return false;
      }
      setRemainingSeconds(diff);
      return true;
    };

    if (!updateTick()) return;

    const interval = window.setInterval(() => {
      if (!updateTick()) {
        window.clearInterval(interval);
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [lockedUntil]);

  const isLocked = remainingSeconds > 0;

  return {
    isLocked,
    remainingSeconds,
    formattedCountdown: formatCountdownMMSS(remainingSeconds),
    lockLevel,
    attemptsRemaining,
    syncFromLoginOutcome,
  };
}
