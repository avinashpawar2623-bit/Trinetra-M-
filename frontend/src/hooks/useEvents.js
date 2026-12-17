import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { firestore, firebaseConfigError } from '../lib/firebase';
import { EVENTS_COLLECTION, EVENT_LOG_LIMIT, USE_MOCK_DATA } from '../config/constants';
import { fetchLocalEvents } from '../services/localMongo';

/** Convert a Firestore Timestamp / number / null into ms epoch. */
function toMillis(value, fallback) {
  if (value && typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value === 'number') return value;
  return fallback ?? null;
}

/**
 * Live list of the most recent events from Firestore (primary),
 * falling back to local MongoDB when Firestore is empty or unavailable.
 */
export function useEvents(max = EVENT_LOG_LIMIT) {
  const [state, setState] = useState({ events: [], loading: true, error: null });

  useEffect(() => {
    let cancelled = false;

    async function loadMongoFallback(fallbackErr = null) {
      const localItems = await fetchLocalEvents(max);
      if (cancelled) return;
      if (localItems.length > 0) {
        setState({ events: localItems, loading: false, error: null });
      } else {
        setState({ events: [], loading: false, error: fallbackErr });
      }
    }

    if (!firestore) {
      loadMongoFallback(USE_MOCK_DATA ? null : firebaseConfigError);
      return () => {
        cancelled = true;
      };
    }

    const q = query(
      collection(firestore, EVENTS_COLLECTION),
      orderBy('timestamp', 'desc'),
      limit(max),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const events = snapshot.docs.map((doc) => {
          const d = doc.data({ serverTimestamps: 'estimate' });
          return {
            id: doc.id,
            type: d.type || 'unknown',
            label: d.label || null,
            confidence: typeof d.confidence === 'number' ? d.confidence : null,
            message: d.message || null,
            timestamp: toMillis(d.timestamp, d.clientTs),
          };
        });
        if (events.length === 0) {
          loadMongoFallback(null);
        } else {
          setState({ events, loading: false, error: null });
        }
      },
      (err) => {
        loadMongoFallback(err?.message || 'Failed to load events');
      },
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [max]);

  return state;
}
