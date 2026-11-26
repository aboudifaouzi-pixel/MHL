import { KeyboardEvent, MouseEvent, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { CurrencyCode, ViewDensity, WorkPiece } from '../types/work';
import { formatWorkPrice } from '../utils/imageBackground';
import { StudioImageStage } from './StudioImageStage';

interface WorkCardProps {
  work: WorkPiece;
  currency: CurrencyCode;
  density: ViewDensity;
  onSelect: (work: WorkPiece) => void;
}

export function WorkCard({ work, currency, density, onSelect }: WorkCardProps) {
  const views =
    work.views && work.views.length > 0
      ? work.views
      : [{ id: 'primary', label: 'Front', imageUrl: work.imageUrl }];
  const [viewIndex, setViewIndex] = useState(0);

  const safeIndex = viewIndex < views.length ? viewIndex : 0;
  const activeView = views[safeIndex];
  const hasMultipleViews = views.length > 1;

  const handlePrevView = (e: MouseEvent) => {
    e.stopPropagation();
    setViewIndex((i) => (i - 1 + views.length) % views.length);
  };

  const handleNextView = (e: MouseEvent) => {
    e.stopPropagation();
    setViewIndex((i) => (i + 1) % views.length);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(work);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(work)}
      onKeyDown={handleKeyDown}
      className="group flex flex-col text-left bg-transparent rounded-2xl p-2 sm:p-3 cursor-pointer transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141916] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
      aria-label={`View ${work.title}, ${formatWorkPrice(work.price, currency)}`}
    >
      {/* Furniture isolated on studio backdrop with optional multi-view cycle */}
      <div className="relative w-full aspect-square rounded-xl overflow-hidden">
        <StudioImageStage
          src={activeView.imageUrl}
          alt={`${work.title} — ${activeView.label}`}
          className="w-full h-full"
          imageClassName="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
        />

        {hasMultipleViews && (
          <>
            <button
              type="button"
              onClick={handlePrevView}
              aria-label="Previous angle"
              className="no-print absolute left-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/85 border border-[#141916]/10 text-[#141916] flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#141916] hover:text-white transition-all"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextView}
              aria-label="Next angle"
              className="no-print absolute right-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/85 border border-[#141916]/10 text-[#141916] flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#141916] hover:text-white transition-all"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="no-print absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 px-2 py-1 rounded-full bg-white/80 backdrop-blur-[2px]">
              {views.map((v, idx) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setViewIndex(idx);
                  }}
                  aria-label={`Show ${v.label} view`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === safeIndex
                      ? 'w-3.5 bg-[#141916]'
                      : 'w-1.5 bg-[#141916]/30 hover:bg-[#141916]/60'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Piece name & reference price */}
      <div className="mt-3 pt-2.5 px-1 flex items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          {density === ViewDensity.Detailed && (
            <p className="text-[12px] text-[#5b655e] truncate mb-0.5">
              {work.furnitureType || work.category}
              {hasMultipleViews ? ` · ${views.length} views` : ''}
              {work.dimensions ? ` · ${work.dimensions}` : ''}
            </p>
          )}
          <h3 className="text-[15px] font-medium text-[#141916] leading-snug truncate">
            {work.title}
          </h3>
          <p className="mt-0.5 text-[17px] font-bold text-[#141916] tabular-nums tracking-tight">
            {formatWorkPrice(work.price, currency)}
          </p>
        </div>

        <span
          className="w-9 h-9 rounded-full border border-[#141916]/10 bg-[#f7f9f7] text-[#141916] flex items-center justify-center shrink-0 transition-colors duration-150 group-hover:bg-[#141916] group-hover:text-white group-hover:border-[#141916]"
          aria-hidden="true"
        >
          <ArrowUpRight className="w-4 h-4" />
        </span>
      </div>
    </div>
  );
}
