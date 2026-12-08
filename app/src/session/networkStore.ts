import { create } from 'zustand';

interface NetworkState {
  isOffline: boolean;
  setOffline: (offline: boolean) => void;
}

export const useNetworkStore = create<NetworkState>((set) => ({
  isOffline: false,
  setOffline: (isOffline) => set((prev) => (prev.isOffline === isOffline ? prev : { isOffline })),
}));

