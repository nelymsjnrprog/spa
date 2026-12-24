import React, { useEffect, useRef, useState } from 'react';
import { headlineGlyphs, headlineKerning } from './handwrittenHeadlineGlyphs';

const FONT_UNITS = 1000;
const VIEWBOX_HEIGHT = 1100;
const LETTER_SPACING = -25;
const START_DELAY_MS = 300;
const DRAW_DURATION_MS = 3300;
const HEADLINE_WORDS = ['Make', 'your', 'preparation', 'truly', 'interactive.'] as const;

const words = HEADLINE_WORDS.map(text => {
  let cursor = 0;
  const characters = [...text];
  const letters = characters.map((character, index) => {
    const glyph = headlineGlyphs[character as keyof typeof headlineGlyphs];
    if (index > 0) {
      cursor += headlineKerning[`${characters[index - 1]}${character}`] ?? 0;
    }

    const letter = { character, path: glyph.path, x: cursor };
    cursor += glyph.advance + (index < characters.length - 1 ? LETTER_SPACING : 0);
    return letter;
  });

  return { text, width: cursor, letters };
});

type AnimationPhase = 'pending' | 'writing' | 'complete';

const HandwrittenHeadline: React.FC = () => {
  const headlineRef = useRef<HTMLDivElement>(null);
  const penRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<AnimationPhase>(() =>
    typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'complete'
      : 'pending'
  );

  useEffect(() => {
    const headline = headlineRef.current;
    const pen = penRef.current;
    if (!headline || !pen) return;

    const paths: SVGPathElement[] = [];
    headline.querySelectorAll<SVGPathElement>('.headline-letter').forEach(path => paths.push(path));
    const lengths = paths.map(path => path.getTotalLength());
    const totalLength = lengths.reduce((sum, length) => sum + length, 0);
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timerId = 0;
    let frameId = 0;

    const showFinishedHeadline = () => {
      paths.forEach(path => {
        path.style.strokeDasharray = 'none';
        path.style.strokeDashoffset = '0';
        path.style.fillOpacity = '1';
        path.style.strokeOpacity = '1';
      });
      pen.style.opacity = '0';
      setPhase('complete');
    };

    if (motionPreference.matches || totalLength === 0) {
      showFinishedHeadline();
      return;
    }

    paths.forEach((path, index) => {
      path.style.strokeDasharray = `${lengths[index]}`;
      path.style.strokeDashoffset = `${lengths[index]}`;
    });

    const movePenToPoint = (path: SVGPathElement, progress: number) => {
      const svg = path.ownerSVGElement;
      const matrix = path.getScreenCTM();
      if (!svg || !matrix) return;

      const pointAt = (length: number) => {
        const point = path.getPointAtLength(length);
        const svgPoint = svg.createSVGPoint();
        svgPoint.x = point.x;
        svgPoint.y = point.y;
        return svgPoint.matrixTransform(matrix);
      };

      const length = path.getTotalLength();
      const currentLength = length * progress;
      const current = pointAt(currentLength);
      const previous = pointAt(Math.max(0, currentLength - 1));
      const next = pointAt(Math.min(length, currentLength + 1));
      const angle = Math.atan2(next.y - previous.y, next.x - previous.x) * (180 / Math.PI) + 180;
      const bounds = headline.getBoundingClientRect();

      pen.style.opacity = '1';
      pen.style.transform = `translate(${current.x - bounds.left}px, ${current.y - bounds.top - 7}px) rotate(${angle}deg)`;
    };

    const onMotionPreferenceChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        window.clearTimeout(timerId);
        window.cancelAnimationFrame(frameId);
        showFinishedHeadline();
      }
    };

    motionPreference.addEventListener('change', onMotionPreferenceChange);

    timerId = window.setTimeout(() => {
      setPhase('writing');
      const startTime = performance.now();

      const drawFrame = (now: number) => {
        const progress = Math.min((now - startTime) / DRAW_DURATION_MS, 1);
        const distanceDrawn = totalLength * progress;
        let traversed = 0;
        let activePath: SVGPathElement | undefined;
        let activeProgress = 0;

        for (let index = 0; index < paths.length; index += 1) {
          const path = paths[index];
          const length = lengths[index];
          const letterProgress = Math.max(0, Math.min(1, (distanceDrawn - traversed) / length));
          path.style.strokeDashoffset = `${length * (1 - letterProgress)}`;
          path.style.fillOpacity = `${Math.max(0, Math.min(1, (letterProgress - 0.8) / 0.2))}`;
          traversed += length;

          if (!activePath && letterProgress < 1) {
            activePath = path;
            activeProgress = letterProgress;
          }
        }

        if (progress < 1 && activePath) {
          movePenToPoint(activePath, activeProgress);
          frameId = window.requestAnimationFrame(drawFrame);
          return;
        }

        showFinishedHeadline();
      };

      frameId = window.requestAnimationFrame(drawFrame);
    }, START_DELAY_MS);

    return () => {
      window.clearTimeout(timerId);
      window.cancelAnimationFrame(frameId);
      motionPreference.removeEventListener('change', onMotionPreferenceChange);
    };
  }, []);

  return (
    <div ref={headlineRef} className="relative mx-auto w-full max-w-4xl text-center">
      <h1 className="sr-only">Make your preparation truly interactive.</h1>
      <div
        aria-hidden="true"
        className="flex flex-wrap justify-center gap-x-[0.3em] text-[42px] font-[850] leading-[1.1] tracking-tight lg:text-[72px]"
      >
        {words.map((word, wordIndex) => (
          <React.Fragment key={word.text}>
            {wordIndex === 3 && <span className="hidden h-0 basis-full lg:block" />}
            <svg
              viewBox={`0 0 ${word.width} ${VIEWBOX_HEIGHT}`}
              className="h-[1.1em] flex-none overflow-visible"
              style={{ width: `${word.width / FONT_UNITS}em` }}
              focusable="false"
            >
              {word.letters.map((letter, letterIndex) => {
                const color = word.text === 'interactive.' && letter.character !== '.'
                  ? '#1a732a'
                  : '#0f172a';

                return (
                  <path
                    key={`${letter.character}-${letterIndex}`}
                    className="headline-letter"
                    d={letter.path}
                    transform={`translate(${letter.x} 0)`}
                    fill={color}
                    fillOpacity={phase === 'complete' ? 1 : 0}
                    stroke={color}
                    strokeOpacity={phase === 'pending' ? 0 : 1}
                    strokeWidth="14"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}
            </svg>
          </React.Fragment>
        ))}
      </div>
      <div
        ref={penRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-10 h-3.5 w-10 opacity-0 transition-opacity duration-200"
        style={{ transformOrigin: '0px 7px' }}
      >
        <svg viewBox="0 0 40 14" className="h-full w-full">
          <path d="M0 7L8 2.5V11.5L0 7Z" fill="#334155" />
          <path d="M8 3H30L38 7L30 11H8V3Z" fill="#fbbf24" stroke="#334155" strokeWidth="1.5" />
          <path d="M13 5H29M13 9H29" stroke="#334155" strokeWidth="1" />
        </svg>
      </div>
    </div>
  );
};

export default HandwrittenHeadline;
