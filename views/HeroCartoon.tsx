import React, { useEffect, useRef, useState } from 'react';

const HeroCartoon: React.FC<{ isLowEnd: boolean }> = ({ isLowEnd }) => {
  const illustrationRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const element = illustrationRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      setIsVisible(entry.isIntersecting);
    }, { threshold: 0.05 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={illustrationRef}
      className={`hero-cartoon${isVisible ? ' is-visible' : ''}${isLowEnd ? ' is-low-end' : ''}`}
      aria-hidden="true"
    >
      <svg className="hero-cartoon-art" viewBox="0 0 600 320" role="presentation">
        <defs>
          <linearGradient id="hero-desk" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#c98d52" />
            <stop offset="1" stopColor="#a96c3f" />
          </linearGradient>
          <linearGradient id="hero-screen" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#e9f8ec" />
            <stop offset="1" stopColor="#cdebd3" />
          </linearGradient>
        </defs>

        <g className="hero-scene hero-scene-study">
          <ellipse cx="300" cy="278" rx="206" ry="17" fill="#806b47" opacity=".12" />
          <circle cx="300" cy="151" r="115" fill="#fff5da" />
          <path d="M92 232h416v15H92z" fill="url(#hero-desk)" />
          <path d="M119 247h13v49h-13zm349 0h13v49h-13z" fill="#9b653d" />
          <path d="M151 220h54v-67h-54z" fill="#78a96b" />
          <path d="M151 153h54v9h-54zm0 20h54v8h-54zm0 20h54v8h-54z" fill="#d9e8c8" />
          <path d="M398 219h48v-83h-48z" fill="#2f8050" />
          <path d="M398 136h48v9h-48zm0 20h48v8h-48zm0 20h48v8h-48zm0 20h48v8h-48z" fill="#b9d7a8" />
          <path d="M267 212v-52q0-12 12-12h63q12 0 12 12v52z" fill="#253b46" />
          <path d="M275 158h71v46h-71z" fill="#e9f8ec" />
          <path d="M257 212h108l-12 10h-84z" fill="#72848a" />
          <path d="M215 179q0-43 42-43t42 43v49h-84z" fill="#1a732a" />
          <path d="M226 156q2-48 38-48 35 0 39 39-12-10-25-10-20 0-34 20z" fill="#49352c" />
          <ellipse cx="257" cy="153" rx="27" ry="31" fill="#f3bd91" />
          <path d="M232 148q4-39 34-39 24 0 35 26-18-11-31-9-18 2-38 22z" fill="#49352c" />
          <ellipse cx="248" cy="154" rx="2.5" ry="3" fill="#293d44" />
          <ellipse cx="267" cy="154" rx="2.5" ry="3" fill="#293d44" />
          <path d="M248 170q9-7 18 0" fill="none" stroke="#9b594c" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M239 145l11-3m9 0 11 3" fill="none" stroke="#49352c" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M228 222l-18 9m54-8 22 8" fill="none" stroke="#f3bd91" strokeWidth="9" strokeLinecap="round" />
          <path d="M278 105q-11-15 3-23" fill="none" stroke="#b48d61" strokeWidth="3" strokeLinecap="round" />
          <circle cx="282" cy="76" r="3" fill="#b48d61" />
        </g>

        <g className="hero-scene hero-scene-quiz">
          <ellipse cx="300" cy="278" rx="206" ry="17" fill="#806b47" opacity=".12" />
          <circle cx="300" cy="151" r="115" fill="#e9f6e8" />
          <path d="M92 232h416v15H92z" fill="url(#hero-desk)" />
          <path d="M119 247h13v49h-13zm349 0h13v49h-13z" fill="#9b653d" />
          <path d="M268 210v-75q0-12 12-12h82q12 0 12 12v75z" fill="#253b46" />
          <path d="M278 128h86v72h-86z" fill="url(#hero-screen)" />
          <path d="M260 210h123l-12 11h-99z" fill="#72848a" />
          <path d="M289 143h58v6h-58zm0 13h43v5h-43z" fill="#76a982" />
          <path d="M289 173h49v14h-49z" rx="4" fill="#1a732a" />
          <path d="M303 179l5 5 10-11" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M195 180q0-43 42-43t42 43v49h-84z" fill="#1a732a" />
          <path d="M204 150q5-42 38-42 27 0 36 32-16-9-31-8-20 2-36 18z" fill="#49352c" />
          <ellipse cx="237" cy="153" rx="27" ry="31" fill="#f3bd91" />
          <path d="M211 147q6-38 35-38 23 0 34 25-16-10-31-8-19 2-38 21z" fill="#49352c" />
          <ellipse cx="228" cy="153" rx="2.5" ry="3" fill="#293d44" />
          <ellipse cx="247" cy="153" rx="2.5" ry="3" fill="#293d44" />
          <path d="M229 166q8 8 17 0" fill="none" stroke="#9b594c" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M207 220l39 9m-4-8 39-10" fill="none" stroke="#f3bd91" strokeWidth="9" strokeLinecap="round" />
          <g className="hero-bulb">
            <path d="M421 119a28 28 0 1 1 44 22q-9 7-9 18h-24q0-11-9-18a28 28 0 0 1-2-22z" fill="#ffd65a" stroke="#e1a92d" strokeWidth="3" />
            <path d="M435 164h18m-16 7h14m-11 7h8" stroke="#9d762b" strokeWidth="3" strokeLinecap="round" />
            <path d="M443 74v-11m-32 25-9-7m71 7 9-7" stroke="#e1a92d" strokeWidth="4" strokeLinecap="round" />
          </g>
        </g>

        <g className="hero-scene hero-scene-result">
          <ellipse cx="300" cy="278" rx="206" ry="17" fill="#806b47" opacity=".12" />
          <circle cx="300" cy="151" r="115" fill="#e9f6e8" />
          <path d="M106 232h388v15H106z" fill="url(#hero-desk)" />
          <path d="M132 247h13v49h-13zm323 0h13v49h-13z" fill="#9b653d" />
          <rect x="211" y="77" width="178" height="144" rx="17" fill="#253b46" />
          <rect x="222" y="89" width="156" height="118" rx="10" fill="url(#hero-screen)" />
          <text x="300" y="137" textAnchor="middle" fill="#286d3d" fontSize="13" fontWeight="700" fontFamily="Arial, sans-serif">QUIZ COMPLETE</text>
          <text x="300" y="174" textAnchor="middle" fill="#1a732a" fontSize="40" fontWeight="800" fontFamily="Arial, sans-serif">95%</text>
          <circle cx="267" cy="190" r="8" fill="#42a968" />
          <path d="m263 190 3 3 6-7" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="300" cy="190" r="8" fill="#42a968" />
          <path d="m296 190 3 3 6-7" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="333" cy="190" r="8" fill="#42a968" />
          <path d="m329 190 3 3 6-7" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M262 221h76l12 11h-100z" fill="#72848a" />
          <path d="M161 179q0-43 42-43t42 43v49h-84z" fill="#1a732a" />
          <path d="M169 147q5-40 37-40 28 0 38 31-16-9-31-8-22 2-38 17z" fill="#49352c" />
          <ellipse cx="203" cy="152" rx="27" ry="31" fill="#f3bd91" />
          <path d="M177 145q6-37 35-37 23 0 34 25-16-10-31-8-19 2-38 20z" fill="#49352c" />
          <ellipse cx="194" cy="153" rx="2.5" ry="3" fill="#293d44" />
          <ellipse cx="213" cy="153" rx="2.5" ry="3" fill="#293d44" />
          <path d="M194 165q9 9 18 0" fill="none" stroke="#9b594c" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M179 210l-21 7m57-7 20 7" fill="none" stroke="#f3bd91" strokeWidth="9" strokeLinecap="round" />
        </g>

        <g className="hero-scene hero-scene-celebrate">
          <ellipse cx="300" cy="278" rx="220" ry="17" fill="#806b47" opacity=".12" />
          <circle cx="300" cy="151" r="115" fill="#fff5da" />
          <path d="M112 243h376v13H112z" fill="url(#hero-desk)" />
          <path d="M137 256h13v39h-13zm313 0h13v39h-13z" fill="#9b653d" />
          <g className="hero-friend hero-friend-left">
            <path d="M159 198q0-36 34-36t34 36v42h-68z" fill="#5b83b9" />
            <ellipse cx="193" cy="145" rx="24" ry="28" fill="#d99672" />
            <path d="M169 143q3-36 28-36 24 0 29 34-13-13-28-13-15 0-29 15z" fill="#302b35" />
            <circle cx="185" cy="146" r="2.5" fill="#293d44" /><circle cx="202" cy="146" r="2.5" fill="#293d44" />
            <path d="M185 159q8 8 16 0" fill="none" stroke="#8a5148" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M162 187l-17-24m67 24 16-22" fill="none" stroke="#d99672" strokeWidth="8" strokeLinecap="round" />
          </g>
          <g className="hero-celebrating-student">
            <path d="M250 183q0-41 42-41t42 41v52h-84z" fill="#1a732a" />
            <ellipse cx="292" cy="112" rx="27" ry="31" fill="#f3bd91" />
            <path d="M265 107q4-43 34-43 26 0 34 39-14-14-34-13-17 1-34 17z" fill="#49352c" />
            <ellipse cx="283" cy="113" rx="2.5" ry="3" fill="#293d44" /><ellipse cx="302" cy="113" rx="2.5" ry="3" fill="#293d44" />
            <path d="M283 127q9 11 19 0" fill="none" stroke="#9b594c" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M255 161l-28-31m92 31 28-31" fill="none" stroke="#f3bd91" strokeWidth="10" strokeLinecap="round" />
            <path d="m278 235-9 20m34-20 10 20" fill="none" stroke="#314954" strokeWidth="9" strokeLinecap="round" />
          </g>
          <g className="hero-friend hero-friend-right">
            <path d="M375 198q0-36 34-36t34 36v42h-68z" fill="#e7a94b" />
            <ellipse cx="409" cy="145" rx="24" ry="28" fill="#f0c49d" />
            <path d="M385 143q3-36 28-36 24 0 29 34-13-13-28-13-15 0-29 15z" fill="#594238" />
            <circle cx="401" cy="146" r="2.5" fill="#293d44" /><circle cx="418" cy="146" r="2.5" fill="#293d44" />
            <path d="M401 159q8 8 16 0" fill="none" stroke="#9b594c" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M378 187l-16-22m67 22 17-24" fill="none" stroke="#f0c49d" strokeWidth="8" strokeLinecap="round" />
          </g>
          <g className="hero-confetti">
            <path d="m178 68 8 13m41-40-2 15m149 6 8-11m51 24-11 7m-174 34-12-5m200-4 12-7" stroke="#e9ad3f" strokeWidth="5" strokeLinecap="round" />
            <path d="m219 85 6 8m153-41-6 10m60 62 8-8m-236 7-9 5m156-57 2-9" stroke="#1a732a" strokeWidth="5" strokeLinecap="round" />
          </g>
        </g>
      </svg>
    </div>
  );
};

export default HeroCartoon;
