'use client';

import { useState } from 'react';
import PlayerLookupTab from './PlayerLookupTab';

export default function TabsWrapper({ statsContent }: { statsContent: React.ReactNode }) {
  const [activeTab, setActiveTab] = useState<'stats' | 'players'>('stats');

  return (
    <div>
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setActiveTab('stats')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'stats'
              ? 'bg-orange-500/10 text-orange-400 border border-orange-500/20'
              : 'text-zinc-400 hover:text-white border border-transparent'
          }`}
        >
          Stats Overview
        </button>
        <button
          onClick={() => setActiveTab('players')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'players'
              ? 'bg-orange-500/10 text-orange-400 border border-orange-500/20'
              : 'text-zinc-400 hover:text-white border border-transparent'
          }`}
        >
          Player Lookup
        </button>
      </div>

      {activeTab === 'stats' ? statsContent : <PlayerLookupTab />}
    </div>
  );
}
