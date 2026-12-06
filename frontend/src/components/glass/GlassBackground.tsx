"use client";

import { useEffect, useState } from "react";

export function GlassBackground() {
  const [isChromium, setIsChromium] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const chromium = /Chrome|Chromium|Edg/.test(ua) && !/Firefox/.test(ua);
    setIsChromium(chromium);
  }, []);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--bg)]"
      >
        <div className="ambient-blob-a absolute -top-[18%] -left-[10%] h-[62vw] w-[62vw] max-h-[760px] max-w-[760px] rounded-full blur-3xl" />
        <div className="ambient-blob-b absolute -bottom-[20%] -right-[10%] h-[58vw] w-[58vw] max-h-[720px] max-w-[720px] rounded-full blur-3xl" />
        <div className="ambient-blob-c absolute top-[28%] left-[38%] h-[44vw] w-[44vw] max-h-[560px] max-w-[560px] rounded-full blur-3xl" />
      </div>

      {isChromium && (
        <svg aria-hidden="true" className="hidden">
          <defs>
            <filter id="liquid-refraction">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.015"
                numOctaves="2"
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale="2"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>
      )}
    </>
  );
}
