import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, firestore } from './firebase';
import { EVENTS_COLLECTION } from '../config/constants';
import { saveLocalEvent } from '../services/localMongo';

/**
 * Append an event document to Firestore (primary) and mirror to local MongoDB.
 * If Firestore fails or is unconfigured, local MongoDB still retains the event.
 */
export async function writeEvent({ type, label, confidence = null, message }) {
  const clientTs = Date.now();
  await saveLocalEvent({
    type,
    label,
    confidence,
    message,
    clientTs,
    source: 'dashboard',
  });

  if (!firestore || !auth?.currentUser) return;
  await addDoc(collection(firestore, EVENTS_COLLECTION), {
    type,
    label,
    confidence,
    message,
    timestamp: serverTimestamp(),
    clientTs,
    source: 'dashboard',
    createdBy: auth.currentUser.uid,
  });
}
