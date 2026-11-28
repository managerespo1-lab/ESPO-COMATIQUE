import { Home, LayoutGrid, UserCircle2 } from 'lucide-react';
import React from 'react';
import type { BottomNavTab } from '../types';

interface BottomNavBarProps {
  activeTab: BottomNavTab;
  hasActiveFeature: boolean;
  onSelectTab: (tab: BottomNavTab) => void;
}

const NAV_ITEMS: {
  id: BottomNavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'accueil', label: 'Accueil', icon: Home },
  { id: 'fonctions', label: 'Fonctions', icon: LayoutGrid },
  { id: 'profil', label: 'Profil', icon: UserCircle2 },
];

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeTab,
  hasActiveFeature,
  onSelectTab,
}) => {
  return (
    <nav
      aria-label="Navigation principale en bas"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md no-print"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="mx-auto grid max-w-6xl grid-cols-3 h-13 sm:h-16">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isCurrent =
            item.id === 'fonctions'
              ? activeTab === 'fonctions' || hasActiveFeature
              : activeTab === item.id && !hasActiveFeature;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isCurrent ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-inset ${
                isCurrent
                  ? 'text-emerald-700 font-bold'
                  : 'text-slate-500 font-medium hover:text-slate-900'
              }`}
            >
              {isCurrent && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-10 rounded-b-full bg-emerald-700"
                />
              )}
              <Icon className="h-5 w-5 shrink-0" />
              <span className="text-[11px] leading-none tracking-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
