import { create } from 'zustand';
import type { Me } from '@/lib/types';

interface AuthState {
  me: Me | null;
  status: 'idle' | 'loading' | 'authenticated' | 'unauthenticated' | 'error';
  setMe: (me: Me | null) => void;
  setStatus: (s: AuthState['status']) => void;
}

function tellServiceWorker(me: Me | null): void {
  // Fix-list item 37: the SW API cache is per-user; logout wipes it.
  navigator.serviceWorker?.controller?.postMessage(
    me ? { type: 'SYNKRA_USER', id: me.user_id } : { type: 'SYNKRA_LOGOUT' },
  );
}

export const useAuth = create<AuthState>((set) => ({
  me: null,
  status: 'idle',
  setMe: (me) => {
    tellServiceWorker(me);
    set({ me, status: me ? 'authenticated' : 'unauthenticated' });
  },
  setStatus: (status) => set({ status }),
}));
