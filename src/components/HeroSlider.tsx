import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, ArrowRight } from 'lucide-react';
import { useSliderAnalytics } from '../hooks/useSliderAnalytics.ts';
import { useCompany } from '../context/CompanyContext.tsx';
import type { HeroSlide } from '../types/index.ts';

interface HeroSliderProps {
  slides: HeroSlide[];
  speed?: number; // seconds
  autoPlay?: boolean;
  transition?: 'fade' | 'slide';
  trackingEnabled?: boolean;
  navigate: (path: string) => void;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const HeroSlider: React.FC<HeroSliderProps> = ({
  slides,
  speed = 6,
  autoPlay = true,
  transition = 'fade',
  trackingEnabled = true,
  navigate
}) => {
  const { t } = useCompany();
  const activeSlides = slides.filter(s => s.active).sort((a, b) => a.order - b.order);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [isTabVisible, setIsTabVisible] = useState(
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );

  const sectionRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const fadeLayerRefs = useRef<Array<HTMLDivElement | null>>([]);
  const imgRefs = useRef<Array<HTMLImageElement | null>>([]);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  // rAF animation refs (mutated directly at 60fps without causing React re-renders)
  const transitionRafRef = useRef<number | null>(null);
  const ambientRafRef = useRef<number | null>(null);
  const prevIndexRef = useRef<number>(0);
  const currentPosRef = useRef<number>(0);
  const slideStartedAtRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : 0);

  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const currentSlide = activeSlides[currentIndex] || null;
  const currentSlideId = currentSlide?.id || null;

  const { trackClick, isInViewport } = useSliderAnalytics({
    containerRef: sectionRef,
    currentSlideId,
    trackingEnabled
  });

  useEffect(() => {
    setIsPlaying(prefersReducedMotion ? false : autoPlay);
  }, [autoPlay, prefersReducedMotion]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (currentIndex >= activeSlides.length && activeSlides.length > 0) {
      setCurrentIndex(0);
      currentPosRef.current = 0;
      prevIndexRef.current = 0;
    }
  }, [activeSlides.length, currentIndex]);

  // Pre-decode slide textures off the critical frame so transitions never drop frames
  useEffect(() => {
    activeSlides.forEach((slide) => {
      if (!slide.imageUrl || typeof Image === 'undefined') return;
      const preloader = new Image();
      preloader.referrerPolicy = 'no-referrer';
      preloader.src = slide.imageUrl;
      if (typeof preloader.decode === 'function') {
        preloader.decode().catch(() => {});
      }
    });
  }, [activeSlides]);

  const isHorizontalSlide = transition === 'slide' && !prefersReducedMotion;
  const durationMs = Math.max(2, speed) * 1000;

  // 1. Coordinated 60fps requestAnimationFrame transition driver (GPU translate3d + opacity)
  useEffect(() => {
    if (activeSlides.length === 0) return;

    if (transitionRafRef.current !== null) {
      cancelAnimationFrame(transitionRafRef.current);
      transitionRafRef.current = null;
    }

    const fromIndex = prevIndexRef.current;
    const toIndex = currentIndex;
    prevIndexRef.current = toIndex;

    if (prefersReducedMotion || fromIndex === toIndex) {
      currentPosRef.current = toIndex;
      if (isHorizontalSlide && trackRef.current) {
        const pct = (toIndex * 100) / activeSlides.length;
        trackRef.current.style.transform = `translate3d(-${pct}%, 0, 0)`;
      } else {
        fadeLayerRefs.current.forEach((layer, idx) => {
          if (!layer) return;
          const active = idx === toIndex;
          layer.style.opacity = active ? '1' : '0';
          layer.style.transform = 'translate3d(0, 0, 0) scale(1)';
          layer.style.zIndex = active ? '10' : '0';
          layer.style.pointerEvents = active ? 'auto' : 'none';
        });
      }
      return;
    }

    const animDuration = isHorizontalSlide ? 720 : 850;
    const startPos = currentPosRef.current;
    const startTime = performance.now();

    if (!isHorizontalSlide) {
      fadeLayerRefs.current.forEach((layer, idx) => {
        if (!layer) return;
        if (idx === toIndex) {
          layer.style.zIndex = '11';
          layer.style.opacity = '0';
          layer.style.transform = 'translate3d(0, 0, 0) scale(1.02)';
          layer.style.pointerEvents = 'auto';
        } else if (idx === fromIndex) {
          layer.style.zIndex = '10';
          layer.style.opacity = '1';
          layer.style.transform = 'translate3d(0, 0, 0) scale(1)';
          layer.style.pointerEvents = 'none';
        } else {
          layer.style.zIndex = '0';
          layer.style.opacity = '0';
          layer.style.pointerEvents = 'none';
        }
      });
    }

    const tickTransition = (now: number) => {
      const elapsed = now - startTime;
      const rawProgress = Math.min(1, elapsed / animDuration);

      if (isHorizontalSlide && trackRef.current) {
        const eased = easeInOutCubic(rawProgress);
        const pos = startPos + (toIndex - startPos) * eased;
        currentPosRef.current = pos;
        const pct = (pos * 100) / activeSlides.length;
        trackRef.current.style.transform = `translate3d(-${pct}%, 0, 0)`;
      } else {
        const eased = easeOutQuart(rawProgress);
        const incoming = fadeLayerRefs.current[toIndex];
        const outgoing = fadeLayerRefs.current[fromIndex];
        if (incoming) {
          incoming.style.opacity = String(eased);
          const settleScale = 1.02 - 0.02 * eased;
          incoming.style.transform = `translate3d(0, 0, 0) scale(${settleScale.toFixed(4)})`;
        }
        if (outgoing && fromIndex !== toIndex) {
          outgoing.style.opacity = String(1 - eased);
        }
      }

      if (rawProgress < 1) {
        transitionRafRef.current = requestAnimationFrame(tickTransition);
      } else {
        currentPosRef.current = toIndex;
        if (!isHorizontalSlide) {
          fadeLayerRefs.current.forEach((layer, idx) => {
            if (!layer) return;
            const active = idx === toIndex;
            layer.style.opacity = active ? '1' : '0';
            layer.style.transform = 'translate3d(0, 0, 0) scale(1)';
            layer.style.zIndex = active ? '10' : '0';
            layer.style.pointerEvents = active ? 'auto' : 'none';
          });
        }
        transitionRafRef.current = null;
      }
    };

    transitionRafRef.current = requestAnimationFrame(tickTransition);

    return () => {
      if (transitionRafRef.current !== null) {
        cancelAnimationFrame(transitionRafRef.current);
        transitionRafRef.current = null;
      }
    };
  }, [currentIndex, activeSlides.length, isHorizontalSlide, prefersReducedMotion]);

  // 2. Coordinated 60fps requestAnimationFrame Ken Burns + Auto-Advance Timer + Progress Bar
  useEffect(() => {
    if (activeSlides.length === 0) return;
    slideStartedAtRef.current = performance.now();

    // Reset non-active slide image transforms cleanly
    imgRefs.current.forEach((img, idx) => {
      if (img && idx !== currentIndex) {
        img.style.transform = 'translate3d(0, 0, 0) scale(1)';
      }
    });

    if (ambientRafRef.current !== null) {
      cancelAnimationFrame(ambientRafRef.current);
      ambientRafRef.current = null;
    }

    if (prefersReducedMotion || !isTabVisible) {
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = 'scaleX(1)';
      }
      return;
    }

    const kenBurnsSpan = Math.max(durationMs, 8000);

    const tickAmbient = (now: number) => {
      const elapsed = now - slideStartedAtRef.current;

      // Subtle compositor-only Ken Burns drift on the active image
      if (isInViewport) {
        const kbProgress = Math.min(1, elapsed / kenBurnsSpan);
        const scale = 1 + 0.065 * kbProgress;
        const tx = -0.6 * kbProgress;
        const ty = -0.4 * kbProgress;
        const activeImg = imgRefs.current[currentIndex];
        if (activeImg) {
          activeImg.style.transform = `translate3d(${tx.toFixed(3)}%, ${ty.toFixed(3)}%, 0) scale(${scale.toFixed(4)})`;
        }
      }

      if (isPlaying && activeSlides.length > 1) {
        const cycleProgress = Math.min(1, elapsed / durationMs);
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = `scaleX(${cycleProgress.toFixed(4)})`;
        }
        if (cycleProgress >= 1) {
          setCurrentIndex((prev) => (prev + 1) % activeSlides.length);
          return;
        }
      } else if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${((currentIndex + 1) / activeSlides.length).toFixed(4)})`;
      }

      ambientRafRef.current = requestAnimationFrame(tickAmbient);
    };

    ambientRafRef.current = requestAnimationFrame(tickAmbient);

    return () => {
      if (ambientRafRef.current !== null) {
        cancelAnimationFrame(ambientRafRef.current);
        ambientRafRef.current = null;
      }
    };
  }, [currentIndex, isPlaying, isTabVisible, isInViewport, activeSlides.length, durationMs, prefersReducedMotion]);

  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % activeSlides.length);
  }, [activeSlides.length]);

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + activeSlides.length) % activeSlides.length);
  }, [activeSlides.length]);

  const handleCtaClick = (ctaType: 'primary' | 'secondary', targetPath: string) => {
    if (currentSlide?.id && trackingEnabled) {
      trackClick(ctaType, currentSlide.id);
    }
    navigate(targetPath);
  };

  // Touch swipe support for mobile
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current === null || touchEndX.current === null) return;
    const distance = touchStartX.current - touchEndX.current;
    if (distance > 50) {
      handleNext();
    } else if (distance < -50) {
      handlePrev();
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  if (activeSlides.length === 0 || !currentSlide) return null;

  return (
    <section
      ref={sectionRef}
      className="relative w-full min-h-[600px] sm:min-h-[660px] lg:min-h-[720px] xl:h-[760px] overflow-hidden bg-stone-950 flex flex-col justify-end"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      aria-roledescription="carousel"
      aria-label="Premier Luxury Properties Showcase"
    >
      {/* 1. Background Images: rAF + will-change: transform compositor layers */}
      {isHorizontalSlide ? (
        <div
          ref={trackRef}
          className="absolute inset-0 flex h-full hero-track-gpu"
          style={{
            width: `${activeSlides.length * 100}%`,
            willChange: 'transform',
            transform: `translate3d(-${(currentIndex * 100) / activeSlides.length}%, 0, 0)`
          }}
        >
          {activeSlides.map((slide, idx) => (
            <div
              key={slide.id}
              className="relative h-full overflow-hidden hero-slide-gpu"
              style={{ width: `${100 / activeSlides.length}%`, willChange: 'transform' }}
            >
              <img
                ref={(el) => {
                  imgRefs.current[idx] = el;
                }}
                src={slide.imageUrl}
                alt={slide.title}
                referrerPolicy="no-referrer"
                decoding="async"
                className="w-full h-full object-cover object-center hero-track-gpu"
                style={{ willChange: 'transform', transform: 'translate3d(0, 0, 0) scale(1)' }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/50 to-black/30" />
              <div className="absolute inset-0 bg-black/20" />
            </div>
          ))}
        </div>
      ) : (
        activeSlides.map((slide, idx) => (
          <div
            key={slide.id}
            ref={(el) => {
              fadeLayerRefs.current[idx] = el;
            }}
            className="absolute inset-0 hero-slide-gpu overflow-hidden"
            style={{
              willChange: 'transform, opacity',
              opacity: idx === currentIndex ? 1 : 0,
              zIndex: idx === currentIndex ? 10 : 0,
              pointerEvents: idx === currentIndex ? 'auto' : 'none',
              transform: 'translate3d(0, 0, 0) scale(1)'
            }}
          >
            <img
              ref={(el) => {
                imgRefs.current[idx] = el;
              }}
              src={slide.imageUrl}
              alt={slide.title}
              referrerPolicy="no-referrer"
              decoding="async"
              className="w-full h-full object-cover object-center hero-track-gpu"
              style={{ willChange: 'transform', transform: 'translate3d(0, 0, 0) scale(1)' }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/50 to-black/30" />
            <div className="absolute inset-0 bg-black/20" />
          </div>
        ))
      )}

      {/* 2. Top-Right Slide Counter & Play/Pause Bar */}
      <div className="absolute top-5 right-4 sm:top-8 sm:right-8 z-20 flex items-center gap-2">
        <div className="flex items-center gap-2.5 bg-stone-950/80 backdrop-blur-md border border-stone-800/80 px-3.5 py-1.5 rounded-full text-xs text-stone-300 shadow-xl transition-colors hover:border-amber-500/40">
          <span className="font-serif font-bold text-amber-400 text-xs sm:text-sm tabular-nums">
            {String(currentIndex + 1).padStart(2, '0')}
          </span>
          <span className="text-stone-500">/</span>
          <span className="text-stone-400 tabular-nums">
            {String(activeSlides.length).padStart(2, '0')}
          </span>
          <div className="w-12 h-1 bg-stone-800 rounded-full overflow-hidden ml-1 hidden sm:block">
            <div
              ref={progressBarRef}
              className="h-full w-full origin-left bg-gradient-to-r from-amber-500 to-amber-300"
              style={{ willChange: 'transform', transform: 'scaleX(0)' }}
            />
          </div>
          <button
            type="button"
            onClick={() => setIsPlaying(!isPlaying)}
            className="text-stone-400 hover:text-white p-1 transition-colors cursor-pointer ml-1"
            title={isPlaying ? 'Pause slideshow' : 'Resume slideshow'}
            aria-label={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
          >
            {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* 3. Left & Right Edge Carousel Arrows */}
      <button
        type="button"
        onClick={handlePrev}
        className="absolute z-20 left-2 sm:left-6 lg:left-8 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-stone-950/80 hover:bg-stone-900 border border-stone-700/80 hover:border-amber-400 text-stone-200 hover:text-amber-300 backdrop-blur-md shadow-2xl transition-transform duration-200 hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer pointer-events-auto group"
        aria-label="Previous property showcase slide"
      >
        <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-200 group-hover:-translate-x-0.5" />
      </button>

      <button
        type="button"
        onClick={handleNext}
        className="absolute z-20 right-2 sm:right-6 lg:right-8 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-stone-950/80 hover:bg-stone-900 border border-stone-700/80 hover:border-amber-400 text-stone-200 hover:text-amber-300 backdrop-blur-md shadow-2xl transition-transform duration-200 hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer pointer-events-auto group"
        aria-label="Next property showcase slide"
      >
        <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-200 group-hover:translate-x-0.5" />
      </button>

      {/* 4. Slide Content (Staggered Editorial Typography & CTA Buttons) */}
      <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-10 lg:px-16 w-full pb-20 sm:pb-24 lg:pb-28 pt-20">
        <div key={currentSlide.id} className="max-w-3xl space-y-3.5 sm:space-y-4">
          <div className="inline-flex items-center gap-2 border border-amber-400/50 bg-stone-950/80 backdrop-blur-md px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-full text-[10px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-amber-300 shadow-lg stagger-1 animate-fade-in">
            <span>{t('home.featuredEyebrow', 'Curated Global Portfolio')}</span>
          </div>

          <h1 className="font-serif text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.15] drop-shadow-xl stagger-2 animate-fade-in-up text-balance">
            {currentSlide.title}
          </h1>

          <p className="text-xs sm:text-base lg:text-lg text-stone-200/90 font-light leading-relaxed max-w-2xl drop-shadow stagger-3 animate-fade-in-up">
            {currentSlide.subtitle}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-2 stagger-4 animate-fade-in-up">
            <button
              type="button"
              onClick={() => handleCtaClick('primary', currentSlide.buttonLink)}
              className="btn-luxury group inline-flex items-center gap-2 sm:gap-2.5 bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 hover:from-amber-500 hover:to-amber-400 text-stone-950 px-5 sm:px-7 py-2.5 sm:py-3.5 rounded-xl font-bold text-xs sm:text-sm uppercase tracking-wider cursor-pointer shadow-xl"
            >
              <span className="whitespace-nowrap">{currentSlide.buttonText}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1.5" />
            </button>

            {currentSlide.secondaryButtonText && (
              <button
                type="button"
                onClick={() => handleCtaClick('secondary', currentSlide.secondaryButtonLink || '/properties')}
                className="btn-luxury inline-flex items-center gap-2 border border-white/40 hover:border-white text-white hover:bg-white/10 backdrop-blur-md px-5 sm:px-7 py-2.5 sm:py-3.5 rounded-xl font-semibold text-xs sm:text-sm uppercase tracking-wider cursor-pointer transition-colors duration-200"
              >
                <span className="whitespace-nowrap">{currentSlide.secondaryButtonText}</span>
              </button>
            )}
          </div>
        </div>

        {/* 5. Slide Dots Bar */}
        <div className="flex items-center gap-2 pt-5 sm:pt-6">
          {activeSlides.map((_, idx) => (
            <button
              type="button"
              key={idx}
              onClick={() => setCurrentIndex(idx)}
              className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                idx === currentIndex
                  ? 'w-8 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]'
                  : 'w-2 bg-stone-700 hover:bg-stone-500'
              }`}
              aria-label={`Go to slide ${idx + 1}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
