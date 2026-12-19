import { useEffect, useState } from 'react';
import {
  getPiConnectionSnapshot,
  setPiAutoMode,
  setPiBaseUrl,
  subscribePiConnection,
} from '../lib/piConnection';

/**
 * Reactive hook for the currently active Raspberry Pi backend URL.
 * Updates automatically when Firestore `rover_config/live` changes (in AUTO/PUBLIC mode)
 * or when the operator picks a manual override (LAN, TS, or custom URL).
 */
export function usePiConnection() {
  const [conn, setConn] = useState(getPiConnectionSnapshot);

  useEffect(() => {
    setConn(getPiConnectionSnapshot());
    return subscribePiConnection(setConn);
  }, []);

  return {
    ...conn,
    setBaseUrl: setPiBaseUrl,
    setAutoMode: setPiAutoMode,
  };
}
