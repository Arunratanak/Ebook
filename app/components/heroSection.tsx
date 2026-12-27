"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { featured } from "../lib/featured";
import { bookHref, type Book } from "../lib/types";
import { ReadLink } from "./bookActions";

const SLIDE_DURATION_MS = 7000;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

type Slide = (typeof featured)[number] & { book: Book };

function subscribeToReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export default function HeroSection({ slides }: { slides: Slide[] }) {
  const [activeSlide, setActiveSlide] = useState(0);
  // null until the visitor uses the play/pause button.
  const [playPreference, setPlayPreference] = useState<boolean | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeToReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );
  const isPlaying = playPreference ?? !reducedMotion;

  // Depends on activeSlide so choosing a slide restarts the countdown.
  useEffect(() => {
    if (!isPlaying) return;

    const timer = setTimeout(() => {
      setActiveSlide((activeSlide + 1) % slides.length);
    }, SLIDE_DURATION_MS);

    return () => clearTimeout(timer);
  }, [activeSlide, isPlaying, slides.length]);

  const current = slides[activeSlide];
  if (!current) return null;
  const [titleStart, titleEnd] = current.title.split(" & ");

  return (
    <section className="hero" aria-label="Featured books">
      <div className="hero__container">
        {/* Only announce slides when they change by request, not on autoplay. */}
        <div aria-live={isPlaying ? "off" : "polite"} aria-atomic="true" className="hero__grid">
          <article key={current.id} className="hero__article">
            <div className="hero__eyebrow">
              <span />
              {current.eyebrow}
            </div>

            <h1 className="hero__title">
              {titleStart}
              {titleEnd && (
                <>
                  {" &"}
                  <br />
                  {titleEnd}
                </>
              )}
            </h1>

            <p className="hero__author">{current.author}</p>

            <div className="hero__meta">
              <span>{current.year}</span>
              <span className="hero__genre">{current.genre}</span>
            </div>

            <p className="hero__description">{current.description}</p>

            <div className="hero__cta">
              <ReadLink book={current.book} />
              <Link href={bookHref(current.book)} className="secondary-button">
                More info
              </Link>
            </div>
          </article>

          {/* All covers stay loaded, so changing slides fades without a gap. */}
          <div aria-hidden="true" className="hero__cover-stage">
            {slides.map((slide, index) => (
              <div
                key={slide.id}
                className={`hero__cover ${index === activeSlide ? "hero__cover--active" : ""}`}
                style={{ background: slide.coverGradient }}
              >
                {/* Already resized for this spot. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/covers/${slide.id}.webp`}
                  alt=""
                  className="hero__cover-image"
                  fetchPriority={index === 0 ? "high" : "low"}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="hero__indicators">
          <button
            type="button"
            aria-label={isPlaying ? "Pause slideshow" : "Play slideshow"}
            onClick={() => setPlayPreference(!isPlaying)}
            className="hero__play"
          >
            <svg aria-hidden="true" viewBox="0 0 12 12" width="12" height="12" fill="currentColor">
              <path d={isPlaying ? "M2 1h3v10H2zM7 1h3v10H7z" : "M2 1l9 5-9 5z"} />
            </svg>
          </button>
          {slides.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              aria-label={`Go to slide ${index + 1}: ${slide.title}`}
              aria-current={activeSlide === index ? "true" : undefined}
              onClick={() => setActiveSlide(index)}
              className={`indicator ${activeSlide === index ? "indicator--active" : ""}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
