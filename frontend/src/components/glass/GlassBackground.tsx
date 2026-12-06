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
        <div className="ambient-blob-a absolute -top-[18%] -left-[12%] h-[56vw] w-[56vw] max-h-[680px] max-w-[680px] rounded-full" />
        <div className="ambient-blob-b absolute -bottom-[20%] -right-[10%] h-[52vw] w-[52vw] max-h-[640px] max-w-[640px] rounded-full" />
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
