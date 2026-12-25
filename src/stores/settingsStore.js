import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const touch = window.matchMedia('(pointer: coarse)').matches;

// Preferences are saved in this browser. Scores are saved in PostgreSQL.
export const useSettingsStore = create(
  persist(
    (set) => ({
      playerName: '',
      primary: 'carbine',
      difficulty: 'regular', // recruit | regular | veteran
      sensitivity: 1,
      fov: 75,
      view: 'first', // first | third person
      volume: 70,
      quality: touch ? 'low' : 'medium', // low | medium | high
      touchLayout: null, // null = the standard places, see ui/touch/layout.js
      touchOpacity: 80,
      autoFire: false,
      update: (changes) => set(changes),
    }),
    { name: 'nicanor-force-settings' },
  ),
);
