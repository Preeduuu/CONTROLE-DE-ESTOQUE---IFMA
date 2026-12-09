// Escolhe o adaptador: Firebase se houver configuração, senão modo demonstração local.
import { firebaseConfig, useEmulators } from '../config/firebase-config.js';

let promessa;

export function getStore() {
  if (!promessa) {
    promessa = (async () => {
      if (firebaseConfig) {
        const { createFirebaseStore } = await import('./firebase-store.js');
        return createFirebaseStore(firebaseConfig, { useEmulators });
      }
      const { createLocalStore } = await import('./local-store.js');
      return createLocalStore();
    })();
  }
  return promessa;
}
