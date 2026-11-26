import { useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Archive,
  Armchair,
  BedDouble,
  ChevronDown,
  LampFloor,
  LayoutGrid,
  ListTree,
  LogIn,
  LogOut,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Share2,
  Sofa,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import { FurnitureMenuPopover } from './components/FurnitureMenuPopover';
import { ShareTeamModal } from './components/ShareTeamModal';
import { WorkCard } from './components/WorkCard';
import { WorkDetailModal } from './components/WorkDetailModal';
import { WorkFormModal } from './components/WorkFormModal';
import { ALL_FURNITURE_TYPES } from './data/furnitureDirectory';
import { INITIAL_WORKS } from './data/initialWorks';
import { auth, googleProvider } from './firebase';
import {
  deleteSharedWork,
  restoreSharedDefaultWorks,
  saveSharedWork,
  subscribeToSharedWorks,
} from './services/workSync';
import {
  CurrencyCode,
  SortOption,
  ViewDensity,
  WorkCategory,
  WorkPiece,
} from './types/work';

function getCategoryIcon(category: WorkCategory) {
  switch (category) {
    case WorkCategory.Chairs:
      return <Armchair className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case WorkCategory.Tables:
    case WorkCategory.Desks:
      return <Table2 className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case WorkCategory.Sofas:
      return <Sofa className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case WorkCategory.Storage:
      return <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case WorkCategory.Beds:
      return <BedDouble className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case WorkCategory.Lighting:
      return <LampFloor className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case WorkCategory.Decor:
      return <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />;
    default:
      return <LayoutGrid className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [syncError, setSyncError] = useState('');

  const [works, setWorks] = useState<WorkPiece[]>(INITIAL_WORKS);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isFurnitureMenuOpen, setIsFurnitureMenuOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<WorkCategory>(WorkCategory.All);
  const [sortOption, setSortOption] = useState<SortOption>(SortOption.Featured);
  const [currency, setCurrency] = useState<CurrencyCode>(CurrencyCode.USD);
  const [density, setDensity] = useState<ViewDensity>(ViewDensity.Pure);

  const [selectedWork, setSelectedWork] = useState<WorkPiece | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingWork, setEditingWork] = useState<WorkPiece | null>(null);
  const [presetFurnitureType, setPresetFurnitureType] = useState<string | undefined>(
    undefined
  );
  const [confirmingReset, setConfirmingReset] = useState(false);

  const searchWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !currentUser) {
      setWorks(INITIAL_WORKS);
      return;
    }

    setSyncError('');
    const unsub = subscribeToSharedWorks(
      currentUser,
      (liveWorks) => {
        setWorks(liveWorks);
        setSelectedWork((prev) =>
          prev ? liveWorks.find((item) => item.id === prev.id) || null : null
        );
      },
      (error) => {
        setSyncError(error.message);
      }
    );

    return () => unsub();
  }, [authReady, currentUser]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        searchWrapperRef.current &&
        !searchWrapperRef.current.contains(event.target as Node)
      ) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return ALL_FURNITURE_TYPES.slice(0, 12);
    }
    return ALL_FURNITURE_TYPES.filter((term) =>
      term.toLowerCase().includes(q)
    ).slice(0, 14);
  }, [searchQuery]);

  const availableCategories = useMemo(() => {
    const core: WorkCategory[] = [
      WorkCategory.All,
      WorkCategory.Chairs,
      WorkCategory.Tables,
      WorkCategory.Sofas,
      WorkCategory.Desks,
    ];
    const extras = new Set<WorkCategory>();
    works.forEach((w) => {
      if (!core.includes(w.category)) {
        extras.add(w.category);
      }
    });
    return [...core, ...Array.from(extras)];
  }, [works]);

  const filteredWorks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matched = works.filter((item) => {
      const matchesCategory =
        activeCategory === WorkCategory.All || item.category === activeCategory;
      if (!matchesCategory) return false;
      if (!query) return true;

      return (
        item.title.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        (item.furnitureType && item.furnitureType.toLowerCase().includes(query)) ||
        item.materials.toLowerCase().includes(query) ||
        item.notes.toLowerCase().includes(query) ||
        String(item.price).includes(query)
      );
    });

    if (sortOption === SortOption.PriceAsc) {
      return [...matched].sort((a, b) => a.price - b.price);
    }
    if (sortOption === SortOption.PriceDesc) {
      return [...matched].sort((a, b) => b.price - a.price);
    }
    if (sortOption === SortOption.NameAsc) {
      return [...matched].sort((a, b) => a.title.localeCompare(b.title));
    }
    return matched;
  }, [works, searchQuery, activeCategory, sortOption]);

  const handleSignIn = async (): Promise<User | null> => {
    setAuthError('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.'
      );
      return null;
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const requireSignedInUser = async (): Promise<User | null> => {
    if (currentUser) return currentUser;
    return handleSignIn();
  };

  const handleNavCategory = (category: WorkCategory) => {
    setActiveCategory(category);
    const catalogEl = document.getElementById('catalog-grid');
    if (catalogEl) {
      catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectFurnitureTerm = (term: string) => {
    setSearchQuery(term);
    setActiveCategory(WorkCategory.All);
    setIsSearchFocused(false);
  };

  const handleSaveWork = async (savedPiece: WorkPiece) => {
    const user = await requireSignedInUser();
    if (!user) {
      throw new Error('Please sign in with Google to save changes for your team.');
    }
    const isExisting = works.some((w) => w.id === savedPiece.id);
    await saveSharedWork(savedPiece, isExisting, user);
    setEditingWork(null);
    setPresetFurnitureType(undefined);
  };

  const handleDeleteWork = async (id: string) => {
    const user = await requireSignedInUser();
    if (!user) return;
    await deleteSharedWork(id);
    setSelectedWork(null);
  };

  const handleResetCatalog = async () => {
    const user = await requireSignedInUser();
    if (!user) return;
    await restoreSharedDefaultWorks(user);
    setActiveCategory(WorkCategory.All);
    setSearchQuery('');
    setConfirmingReset(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#141916]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="no-print sticky top-0 z-30 bg-black text-[#f5efe6] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-[72px] flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveCategory(WorkCategory.All);
              setSearchQuery('');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="Laaroussi — Moroccan Handmade Luxury"
            className="flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d8b67a] rounded-lg"
          >
            <img
              src="/assets/aistudio/WhatsApp_Image_2026-11-26_at_09.27.06_100e0cce.jpeg"
              alt="Laaroussi — Moroccan Handmade Luxury"
              referrerPolicy="no-referrer"
              className="h-12 sm:h-14 w-auto object-contain select-none"
            />
          </a>

          <nav
            aria-label="Work categories"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#d6cec2]"
          >
            <button
              type="button"
              onClick={() => handleNavCategory(WorkCategory.All)}
              className={`hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === WorkCategory.All ? 'text-[#e5c78d] underline' : ''
              }`}
            >
              All Work
            </button>
            <button
              type="button"
              onClick={() => handleNavCategory(WorkCategory.Chairs)}
              className={`hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === WorkCategory.Chairs ? 'text-[#e5c78d] underline' : ''
              }`}
            >
              Chairs
            </button>
            <button
              type="button"
              onClick={() => handleNavCategory(WorkCategory.Tables)}
              className={`hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === WorkCategory.Tables ? 'text-[#e5c78d] underline' : ''
              }`}
            >
              Tables
            </button>
            <button
              type="button"
              onClick={() => handleNavCategory(WorkCategory.Desks)}
              className={`hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === WorkCategory.Desks ? 'text-[#e5c78d] underline' : ''
              }`}
            >
              Desks
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={async () => {
                const user = await requireSignedInUser();
                if (!user) return;
                setEditingWork(null);
                setPresetFurnitureType(undefined);
                setIsFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#141916] bg-[#e5c78d] rounded-full hover:bg-[#f0d7a7] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c78d] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Work
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-12">
        {/* Print-only Logo Header */}
        <div className="hidden print:flex items-center justify-between pb-6 mb-6 border-b border-[#141916]/15">
          <div className="bg-black px-5 py-2.5 rounded-xl">
            <img
              src="/assets/aistudio/WhatsApp_Image_2026-11-26_at_09.27.06_100e0cce.jpeg"
              alt="Laaroussi — Moroccan Handmade Luxury"
              className="h-12 w-auto object-contain"
            />
          </div>
          <span className="text-xs text-[#5b655e]">Studio Reference Catalog</span>
        </div>

        {/* Hero Intro */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6">
          <div className="max-w-2xl">
            <h1
              className="text-[clamp(2.1rem,4vw,3.35rem)] leading-[1.06] font-semibold tracking-tight text-[#141916]"
              style={{ textWrap: 'balance' }}
            >
              Laaroussi{' '}
              <span className="font-serif italic font-semibold">
                Moroccan Handmade Luxury
              </span>
            </h1>
            <p className="mt-3 text-[15px] sm:text-base text-[#464f49] leading-relaxed max-w-xl">
              Shared studio catalog displaying every handcrafted furniture piece with live team updates and reference pricing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs sm:text-[13px] text-[#5b655e] shrink-0">
            <span className="tabular-nums font-medium text-[#141916]">
              {filteredWorks.length} {filteredWorks.length === 1 ? 'piece' : 'pieces'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{currentUser ? 'Live Team Sync' : 'Preview Mode'}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setIsShareOpen(true)}
              className="no-print inline-flex items-center gap-1.5 font-semibold text-[#141916] hover:underline underline-offset-4 whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              Share with Coworkers
            </button>
          </div>
        </section>

        {/* Coworker Sign-In / Active Team Bar */}
        {authReady && (
          <section className="no-print pb-6">
            {!currentUser ? (
              <div className="rounded-2xl border border-[#141916]/12 bg-[#fafafa] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs sm:text-sm text-[#464f49]">
                  <span className="font-semibold text-[#141916]">
                    Sync live with your office team:
                  </span>{' '}
                  Sign in with Google so every furniture piece added or edited updates directly for all coworkers.
                  {authError && (
                    <span className="block mt-1 text-xs font-medium text-[#b42318]">
                      {authError}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleSignIn()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold bg-[#141916] text-white hover:bg-[#27302a] transition-colors whitespace-nowrap"
                  >
                    <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                    Sign in with Google
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#5b655e] pb-2 border-b border-[#141916]/[0.06]">
                <div className="flex items-center gap-2">
                  <span>
                    Signed in as{' '}
                    <span className="font-semibold text-[#141916]">
                      {currentUser.displayName || currentUser.email}
                    </span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Changes update for all coworkers automatically</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5b655e] hover:text-[#141916] transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  Sign Out
                </button>
              </div>
            )}

            {syncError && (
              <p className="mt-2 text-xs font-medium text-[#b42318]" role="alert">
                Team sync warning: {syncError}
              </p>
            )}
          </section>
        )}

        {/* Search + A-W Furniture Menu + Filter Controls */}
        <section aria-label="Filter and search catalog" className="no-print space-y-4 pb-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Search Input + Furniture A-W Menu Trigger */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 flex-1 max-w-2xl">
              <div ref={searchWrapperRef} className="relative flex-1 min-w-[220px]">
                <Search
                  className="w-4 h-4 text-[#5b655e] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => setIsSearchFocused(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setIsSearchFocused(true);
                  }}
                  placeholder="Search furniture (armchair, credenza, desk...)"
                  aria-label="Search work pieces and furniture types"
                  aria-expanded={isSearchFocused}
                  className="w-full h-11 pl-11 pr-10 rounded-full bg-white border border-[#141916]/15 text-sm text-[#141916] placeholder:text-[#86918a] focus:outline-none focus:border-[#141916]/45 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#5b655e] hover:text-[#141916]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Autocomplete Suggestions from A–W Furniture Menu */}
                {isSearchFocused && (
                  <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 bg-white rounded-2xl border border-[#141916]/10 shadow-xl overflow-hidden">
                    <div className="px-3.5 py-2 border-b border-[#141916]/[0.06] flex items-center justify-between gap-2 text-[11px] text-[#5b655e]">
                      <span>
                        {searchQuery.trim()
                          ? 'Matching Furniture Types'
                          : 'Quick Furniture Menu Suggestions'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsSearchFocused(false);
                          setIsFurnitureMenuOpen(true);
                        }}
                        className="font-semibold text-[#141916] hover:underline whitespace-nowrap"
                      >
                        Browse All A–W ({ALL_FURNITURE_TYPES.length})
                      </button>
                    </div>

                    {searchSuggestions.length > 0 ? (
                      <div className="max-h-60 overflow-y-auto p-1.5 grid grid-cols-1 sm:grid-cols-2 gap-0.5">
                        {searchSuggestions.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => handleSelectFurnitureTerm(term)}
                            className="px-3 py-2 rounded-xl text-left text-[13px] text-[#141916] hover:bg-[#f4f5f4] transition-colors flex items-center justify-between gap-2"
                          >
                            <span className="truncate">{term}</span>
                            <span className="text-[11px] text-[#5b655e] shrink-0">
                              Select
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="px-4 py-3 text-xs text-[#5b655e]">
                        No exact type in A–W menu for &ldquo;{searchQuery}&rdquo; — searching all pieces.
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsFurnitureMenuOpen(true)}
                className="inline-flex items-center gap-2 h-11 px-4 rounded-full bg-white border border-[#141916]/15 text-xs font-semibold text-[#141916] hover:border-[#141916]/35 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141916]"
              >
                <ListTree className="w-4 h-4" aria-hidden="true" />
                <span>Furniture Menu A–W</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#5b655e]" aria-hidden="true" />
              </button>
            </div>

            {/* Utility Controls: View Density, Currency, Sort, Print */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div
                className="inline-flex items-center p-1 rounded-full bg-white border border-[#141916]/15"
                role="group"
                aria-label="Card detail level"
              >
                <button
                  type="button"
                  onClick={() => setDensity(ViewDensity.Pure)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                    density === ViewDensity.Pure
                      ? 'bg-[#141916] text-white'
                      : 'text-[#5b655e] hover:text-[#141916]'
                  }`}
                >
                  Photo + Price
                </button>
                <button
                  type="button"
                  onClick={() => setDensity(ViewDensity.Detailed)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                    density === ViewDensity.Detailed
                      ? 'bg-[#141916] text-white'
                      : 'text-[#5b655e] hover:text-[#141916]'
                  }`}
                >
                  With Specs
                </button>
              </div>

              <select
                aria-label="Display currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="h-10 px-3.5 rounded-full bg-white border border-[#141916]/15 text-xs font-medium text-[#141916] focus:outline-none focus:border-[#141916]/45 cursor-pointer"
              >
                <option value={CurrencyCode.USD}>USD ($)</option>
                <option value={CurrencyCode.EUR}>EUR (€)</option>
                <option value={CurrencyCode.MAD}>MAD (DH)</option>
              </select>

              <select
                aria-label="Sort catalog"
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as SortOption)}
                className="h-10 px-3.5 rounded-full bg-white border border-[#141916]/15 text-xs font-medium text-[#141916] focus:outline-none focus:border-[#141916]/45 cursor-pointer"
              >
                <option value={SortOption.Featured}>Studio Order</option>
                <option value={SortOption.PriceAsc}>Price: Low to High</option>
                <option value={SortOption.PriceDesc}>Price: High to Low</option>
                <option value={SortOption.NameAsc}>Name: A–Z</option>
              </select>

              <button
                type="button"
                onClick={() => window.print()}
                className="hidden sm:inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-white border border-[#141916]/15 text-xs font-medium text-[#141916] hover:bg-[#fafafa] transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                Print Sheet
              </button>
            </div>
          </div>

          {/* Interactive Category Filter Buttons */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {availableCategories.map((category) => {
              const isActive = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setActiveCategory(category)}
                  className={`inline-flex items-center gap-2 h-10 px-4 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141916] ${
                    isActive
                      ? 'bg-[#141916] text-white'
                      : 'bg-white text-[#464f49] border border-[#141916]/15 hover:text-[#141916] hover:border-[#141916]/35'
                  }`}
                >
                  {category !== WorkCategory.All && (
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center ${
                        isActive ? 'bg-white/15 text-white' : 'bg-[#f4f5f4] text-[#141916]'
                      }`}
                    >
                      {getCategoryIcon(category)}
                    </span>
                  )}
                  <span>{category}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Catalog Grid */}
        <section id="catalog-grid" aria-label="Office work showcase">
          {filteredWorks.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
              {filteredWorks.map((work) => (
                <WorkCard
                  key={work.id}
                  work={work}
                  currency={currency}
                  density={density}
                  onSelect={setSelectedWork}
                />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-[#141916]/10 py-16 px-6 text-center max-w-lg mx-auto my-8">
              <Armchair className="w-10 h-10 mx-auto text-[#5b655e] stroke-[1.4]" aria-hidden="true" />
              <h2 className="mt-4 text-lg font-semibold text-[#141916]">
                {searchQuery.trim()
                  ? `No "${searchQuery.trim()}" pieces in the archive yet`
                  : 'No matching pieces found'}
              </h2>
              <p className="mt-1.5 text-sm text-[#5b655e]">
                {searchQuery.trim()
                  ? 'Add a photo and reference price for this furniture type, or return to the full studio view.'
                  : 'Try clearing your search or switching back to all studio categories.'}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={async () => {
                      const user = await requireSignedInUser();
                      if (!user) return;
                      setEditingWork(null);
                      setPresetFurnitureType(searchQuery.trim());
                      setIsFormOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-semibold bg-[#141916] text-white hover:bg-[#27302a] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Add {searchQuery.trim()}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategory(WorkCategory.All);
                  }}
                  className={`px-5 py-2.5 rounded-full text-xs font-semibold transition-colors ${
                    searchQuery.trim()
                      ? 'bg-[#f4f5f4] text-[#141916] hover:bg-[#e8eae8]'
                      : 'bg-[#141916] text-white hover:bg-[#27302a]'
                  }`}
                >
                  Show All Work
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="no-print border-t border-[#141916]/[0.08] mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5b655e]">
          <p>Laaroussi — Moroccan Handmade Luxury · Shared Team Catalog (Display &amp; Pricing Reference)</p>

          <div className="flex items-center gap-4">
            {currentUser && !confirmingReset && (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="inline-flex items-center gap-1.5 hover:text-[#141916] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Restore Default Pieces
              </button>
            )}
            {currentUser && confirmingReset && (
              <div className="inline-flex items-center gap-2">
                <span className="text-[#141916] font-medium">Restore original 6 pieces for all coworkers?</span>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="px-2.5 py-1 rounded-lg hover:bg-[#f4f5f4] text-[#464f49]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleResetCatalog()}
                  className="px-2.5 py-1 rounded-lg bg-[#141916] text-white font-medium"
                >
                  Restore
                </button>
              </div>
            )}
          </div>
        </div>
      </footer>

      {/* Share with Coworkers Modal */}
      <ShareTeamModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
      />

      {/* A–W Furniture Menu Modal */}
      <FurnitureMenuPopover
        isOpen={isFurnitureMenuOpen}
        activeQuery={searchQuery}
        works={works}
        onSelectTerm={handleSelectFurnitureTerm}
        onClose={() => setIsFurnitureMenuOpen(false)}
      />

      {/* Lightbox Detail Modal */}
      <WorkDetailModal
        work={selectedWork}
        currency={currency}
        onClose={() => setSelectedWork(null)}
        onEdit={async (workToEdit) => {
          const user = await requireSignedInUser();
          if (!user) return;
          setSelectedWork(null);
          setPresetFurnitureType(undefined);
          setEditingWork(workToEdit);
          setIsFormOpen(true);
        }}
        onDelete={(id) => void handleDeleteWork(id)}
      />

      {/* Add / Edit Work Modal */}
      <WorkFormModal
        isOpen={isFormOpen}
        editingWork={editingWork}
        presetFurnitureType={presetFurnitureType}
        onClose={() => {
          setIsFormOpen(false);
          setEditingWork(null);
          setPresetFurnitureType(undefined);
        }}
        onSave={handleSaveWork}
      />
    </div>
  );
}
