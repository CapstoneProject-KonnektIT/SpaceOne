import { useMemo } from 'react';
import { FileCode2 } from 'lucide-react';
import { ROADMAP_CODE_LINES } from '../landingData';

/**
 * Clean syntax-highlighted RoadmapCard.jsx window for the Hero workbench preview.
 */
const CodeTypewriter = ({ visible = true }) => {
  const renderedLines = useMemo(
    () =>
      ROADMAP_CODE_LINES.map((tokens, lineIdx) => ({
        lineIdx,
        tokens
      })),
    []
  );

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
            <FileCode2 size={14} strokeWidth={1.5} />
            RoadmapCard.jsx
          </span>
        </div>
      </div>

      <div className="lp-ed-workspace is-single">
        <div className="lp-ed-code-pane">
          <div className="lp-ed-lines">
            {renderedLines.map(({ lineIdx, tokens }) => (
              <div key={lineIdx} className="lp-ed-line">
                <span className="lp-ed-gutter">{lineIdx + 1}</span>
                <span className="lp-ed-code">
                  {tokens.map((tok, ti) => (
                    <span key={ti} className={`lp-tok-${tok.type}`}>
                      {tok.text}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="lp-ed-statusbar">
        <span>JSX · UTF-8</span>
        <span>Ln {renderedLines.length}, Col 1 · Ready</span>
      </div>
    </div>
  );
};

export default CodeTypewriter;
