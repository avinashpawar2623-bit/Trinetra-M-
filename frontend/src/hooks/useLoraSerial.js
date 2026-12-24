import { useEffect, useState } from 'react';
import {
  connectLoraSerial,
  disconnectLoraSerial,
  getLoraSerialState,
  sendCommand,
  subscribeLoraSerial,
} from '../lib/loraSerial';

export function useLoraSerial() {
  const [serial, setSerial] = useState(getLoraSerialState);

  useEffect(() => subscribeLoraSerial(setSerial), []);

  return {
    ...serial,
    connect: connectLoraSerial,
    disconnect: disconnectLoraSerial,
    sendCommand,
  };
}
