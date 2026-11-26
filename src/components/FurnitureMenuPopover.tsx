import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { FURNITURE_DIRECTORY } from '../data/furnitureDirectory';
import { WorkPiece } from '../types/work';

interface FurnitureMenuPopoverProps {
  isOpen: boolean;
  activeQuery: string;
  works: WorkPiece[];
  onSelectTerm: (term: string) => void;
  onClose: () => void;
}

export function FurnitureMenuPopover({
  isOpen,
  activeQuery,
  works,
  onSelectTerm,
  onClose,
}: FurnitureMenuPopoverProps) {
  const [menuFilter, setMenuFilter] = useState('');
  const [selectedLetter, setSelectedLetter] = useState<string>('ALL');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const matchCountByTerm = useMemo(() => {
    const counts = new Map<string, number>();
    for (const group of FURNITURE_DIRECTORY) {
      for (const term of group.items) {
        const lower = term.toLowerCase();
        const count = works.filter(
          (w) =>
            (w.furnitureType && w.furnitureType.toLowerCase() === lower) ||
            w.title.toLowerCase().includes(lower) ||
            w.category.toLowerCase().includes(lower) ||
            w.notes.toLowerCase().includes(lower)
        ).length;
        if (count > 0) {
          counts.set(lower, count);
        }
      }
    }
    return counts;
  }, [works]);

  const filteredGroups = useMemo(() => {
    const q = menuFilter.trim().toLowerCase();
    return FURNITURE_DIRECTORY.filter(
      (group) => selectedLetter === 'ALL' || group.letter === selectedLetter
    )
      .map((group) => ({
        letter: group.letter,
        items: q
          ? group.items.filter((item) => item.toLowerCase().includes(q))
          : group.items,
      }))
      .filter((group) => group.items.length > 0);
  }, [menuFilter, selectedLetter]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-start justify-center pt-20 sm:pt-24 px-4 pb-6 bg-[#141916]/30 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="A to W Furniture Menu"
    >
      <div
        className="w-full max-w-5xl max-h-[78vh] flex flex-col bg-white rounded-3xl border border-[#141916]/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header + Inline Menu Filter */}
        <div className="p-4 sm:p-6 border-b border-[#141916]/[0.08] space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-[#141916]">
                Furniture Menu (A–W)
              </h2>
              <p className="text-xs text-[#5b655e] mt-0.5">
                Select any furniture type to search and filter your office showcase.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full border border-[#141916]/10 text-[#141916] flex items-center justify-center hover:bg-[#141916] hover:text-white transition-colors shrink-0"
              aria-label="Close furniture menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-4 h-4 text-[#5b655e] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={menuFilter}
                onChange={(e) => setMenuFilter(e.target.value)}
                placeholder="Find in A–W menu..."
                autoFocus
                className="w-full h-10 pl-10 pr-8 rounded-full bg-[#f4f7f4] border border-[#141916]/[0.08] text-sm text-[#141916] placeholder:text-[#86918a] focus:outline-none focus:border-[#141916]/40"
              />
              {menuFilter && (
                <button
                  type="button"
                  onClick={() => setMenuFilter('')}
                  aria-label="Clear menu filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5b655e] hover:text-[#141916]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* A–W Letter Bar */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() => setSelectedLetter('ALL')}
                className={`px-2.5 h-8 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  selectedLetter === 'ALL'
                    ? 'bg-[#141916] text-white'
                    : 'text-[#5b655e] hover:bg-[#ebf0ec] hover:text-[#141916]'
                }`}
              >
                All
              </button>
              {FURNITURE_DIRECTORY.map((g) => (
                <button
                  key={g.letter}
                  type="button"
                  onClick={() => setSelectedLetter(g.letter)}
                  className={`w-8 h-8 rounded-lg text-xs font-semibold transition-colors shrink-0 ${
                    selectedLetter === g.letter
                      ? 'bg-[#141916] text-white'
                      : 'text-[#5b655e] hover:bg-[#ebf0ec] hover:text-[#141916]'
                  }`}
                >
                  {g.letter}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Directory Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-7">
          {filteredGroups.length > 0 ? (
            filteredGroups.map((group) => (
              <div
                key={group.letter}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-6 pb-6 border-b border-[#141916]/[0.06] last:border-b-0 last:pb-0"
              >
                <div className="sm:col-span-1">
                  <span className="font-serif italic text-2xl font-semibold text-[#141916]">
                    {group.letter}
                  </span>
                </div>
                <div className="sm:col-span-11 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-3 gap-y-1.5">
                  {group.items.map((item) => {
                    const isSelected =
                      activeQuery.trim().toLowerCase() === item.toLowerCase();
                    const count = matchCountByTerm.get(item.toLowerCase()) ?? 0;

                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          onSelectTerm(item);
                          onClose();
                        }}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[13px] transition-colors ${
                          isSelected
                            ? 'bg-[#141916] text-white font-medium'
                            : 'text-[#141916] hover:bg-[#ebf0ec]'
                        }`}
                      >
                        <span className="truncate">{item}</span>
                        {count > 0 && (
                          <span
                            className={`text-[11px] tabular-nums shrink-0 ${
                              isSelected ? 'text-white/80' : 'text-[#5b655e]'
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          ) : (
            <div className="py-12 text-center text-sm text-[#5b655e]">
              No furniture terms match &ldquo;{menuFilter}&rdquo;.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
