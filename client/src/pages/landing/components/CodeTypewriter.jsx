import { useEffect, useMemo, useRef, useState } from 'react';
import { FileCode2 } from 'lucide-react';
import { ROADMAP_CODE_LINES } from '../landingData';

/**
 * Token-by-token code reveal (~45-70ms per token, finishing in ~2.2s, strictly <3s).
 * Left-aligned chrome: window dots + RoadmapCard.jsx tab (no duplicate SpaceOne text in title bar).
 */
function useTokenReveal(lines, { active = false, instant = false }) {
  const flatTokens = useMemo(() => {
    const tokens = [];
    lines.forEach((lineTokens, lineIdx) => {
      if (lineTokens.length === 0) {
        tokens.push({ lineIdx, type: 'plain', text: '' });
      } else {
        lineTokens.forEach((tok) => {
          tokens.push({ lineIdx, type: tok.type, text: tok.text });
        });
      }
    });
    return tokens;
  }, [lines]);

  const totalTokens = flatTokens.length;
  const [revealedCount, setRevealedCount] = useState(() => (instant ? totalTokens : 0));
  const timerRef = useRef(0);

  useEffect(() => {
    if (instant || !active) return undefined;
    if (revealedCount >= totalTokens) return undefined;

    // 18-26ms deterministic rhythm across flatTokens -> finishes in ~2.1s (< 3s)
    const delay = 18 + ((revealedCount * 7 + 3) % 9);
    timerRef.current = window.setTimeout(() => {
      setRevealedCount((c) => Math.min(totalTokens, c + 1));
    }, delay);

    return () => clearTimeout(timerRef.current);
  }, [active, instant, revealedCount, totalTokens]);

  const effectiveCount = instant ? totalTokens : revealedCount;
  const done = effectiveCount >= totalTokens;

  const renderedLines = useMemo(() => {
    const out = lines.map((_, idx) => ({
      lineIdx: idx,
      tokens: [],
      lineActive: false
    }));

    for (let i = 0; i < effectiveCount; i += 1) {
      const tok = flatTokens[i];
      if (!tok) break;
      const bucket = out[tok.lineIdx];
      bucket.lineActive = true;
      if (tok.text) {
        bucket.tokens.push({ type: tok.type, text: tok.text });
      }
    }

    return out;
  }, [lines, flatTokens, effectiveCount]);

  const cursorLine =
    effectiveCount <= 0
      ? 0
      : done
        ? lines.length - 1
        : flatTokens[Math.min(effectiveCount - 1, totalTokens - 1)].lineIdx;

  return { renderedLines, cursorLine, done };
}

/**
 * Full-display legible RoadmapCard editor inside the SpaceOne Hero laptop.
 * Chrome strictly: left-aligned window dots + RoadmapCard.jsx tab, line gutter, code area, bottom status bar.
 */
const CodeTypewriter = ({
  visible = true,
  typingActive = false,
  instant = false
}) => {
  const { renderedLines, cursorLine, done } = useTokenReveal(ROADMAP_CODE_LINES, {
    active: typingActive,
    instant
  });

  return (
    <div className={`lp-editor ${visible ? 'is-visible' : ''}`}>
      <div className="lp-ed-tabbar">
        <div className="lp-ed-traffic" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="lp-ed-tabs">
          <span className="lp-ed-tab is-active">
            <FileCode2 size={12} />
            RoadmapCard.jsx
          </span>
        </div>
      </div>

      <div className="lp-ed-workspace is-single">
        <div className="lp-ed-code-pane">
          <div className="lp-ed-lines">
            {renderedLines.map(({ lineIdx, tokens, lineActive }) => (
              <div
                key={lineIdx}
                className={`lp-ed-line ${cursorLine === lineIdx && !done && lineActive ? 'is-current' : ''}`}
              >
                <span className="lp-ed-gutter">{lineIdx + 1}</span>
                <span className="lp-ed-code">
                  {tokens.map((tok, ti) => (
                    <span key={ti} className={`lp-tok-${tok.type}`}>
                      {tok.text}
                    </span>
                  ))}
                  {cursorLine === lineIdx && !instant && (
                    <span className="lp-caret" />
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="lp-ed-statusbar">
        <span>JSX · UTF-8</span>
        <span>
          Ln {cursorLine + 1}, Col 1 · {done || instant ? 'Ready' : 'Typing'}
        </span>
      </div>
    </div>
  );
};

export default CodeTypewriter;
