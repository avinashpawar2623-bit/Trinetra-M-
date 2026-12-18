import { useEffect, useState } from 'react';
import {
  getPiConnectionSnapshot,
  setPiBaseUrl,
  subscribePiConnection,
} from '../lib/piConnection';

/**
 * Reactive hook for the currently selected Raspberry Pi backend URL.
 * Updates automatically when the operator switches between Local Wi-Fi,
 * Remote Tailscale, or a custom URL.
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
  };
}

