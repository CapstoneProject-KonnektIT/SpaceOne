import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ChevronDown, Code2, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { useTheme } from '../../../context/ThemeContext';
import { ORBIT_NODES } from '../landingData';
import ProductPanel from '../primitives/ProductPanel';
import { useRevealOnce, useVisibilityGate } from '../hooks/useLandingMotion';

const NODE_ICONS = {
  learning: BookOpen,
  coding: Code2,
  intelligence: Sparkles,
  passport: UserCheck,
  recruitment: ShieldCheck
};

const buildCurvePath = (node) => {
  const cx = (50 + node.x) / 2 + (node.y - 50) * 0.14;
  const cy = (50 + node.y) / 2 - (node.x - 50) * 0.14;
  return `M 50 50 Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${node.x} ${node.y}`;
};

const EcosystemSection = ({ reducedMotion = false }) => {
  const { isDark } = useTheme();
  const sectionRef = useRef(null);
  const descId = useId();
  const visible = useRevealOnce(sectionRef, { reducedMotion });
  const gate = useVisibilityGate(sectionRef, { threshold: 0.2 });

  const [activeId, setActiveId] = useState(ORBIT_NODES[0].id);
  const introPlayedRef = useRef(false);
  const introTimersRef = useRef([]);
  const nodeRefs = useRef([]);

  const cancelIntro = () => {
    introTimersRef.current.forEach((id) => clearTimeout(id));
    introTimersRef.current = [];
    introPlayedRef.current = true;
  };

  // One-shot enter sequence (desktop/tablet only): cancelled permanently on any user interaction
  useEffect(() => {
    if (reducedMotion || !gate.hasEntered || !gate.tabVisible || introPlayedRef.current) return undefined;
    if (typeof window !== 'undefined' && window.innerWidth < 700) {
      introPlayedRef.current = true;
      return undefined;
    }
    introPlayedRef.current = true;
    const t1 = window.setTimeout(() => setActiveId('passport'), 650);
    const t2 = window.setTimeout(() => setActiveId('recruitment'), 1400);
    const t3 = window.setTimeout(() => setActiveId('learning'), 2150);
    introTimersRef.current = [t1, t2, t3];
    return () => cancelIntro();
  }, [reducedMotion, gate.hasEntered, gate.tabVisible]);

  const activeNode = ORBIT_NODES.find((n) => n.id === activeId) || ORBIT_NODES[0];
  const ActiveIcon = NODE_ICONS[activeNode.id] || BookOpen;
  const pulseActive = !reducedMotion && gate.isActive;
  const panelTone = isDark ? 'dark' : 'light';

  const handleSelectNode = (id) => {
    cancelIntro();
    setActiveId(id);
  };

  const handleNodeKeyDown = (e, idx) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = (idx + 1) % ORBIT_NODES.length;
      handleSelectNode(ORBIT_NODES[nextIdx].id);
      nodeRefs.current[nextIdx]?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx = (idx - 1 + ORBIT_NODES.length) % ORBIT_NODES.length;
      handleSelectNode(ORBIT_NODES[prevIdx].id);
      nodeRefs.current[prevIdx]?.focus();
    }
  };

  return (
    <section
      id="ecosystem"
      ref={sectionRef}
      tabIndex={-1}
      className={`lp-section lp-band-adaptive lp-reveal ${visible ? 'is-visible' : ''}`}
      aria-labelledby="lp-eco-heading"
    >
      <div className="lp-container">
        <div className="lp-section-intro is-centered">
          <span className="lp-eyebrow">Connected Platform</span>
          <h2 id="lp-eco-heading" className="lp-h2">
            Everything <span className="lp-h2-em">connects here</span>.
          </h2>
          <p className="lp-lead">
            One account connects coursework, coding practice, AI skill guidance, your Career Passport, and permissioned opportunity discovery.
          </p>
        </div>

        {/* Desktop & Tablet Interactive Orbital Diagram */}
        <div className={`lp-orbit-layout ${visible ? 'is-drawn' : ''} ${pulseActive ? 'is-pulsing' : ''}`}>
          <div className="lp-orbit-canvas">
            <svg className="lp-orbit-svg" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="35" className="lp-orbit-ring" />
              {ORBIT_NODES.map((node) => {
                const isSelected = node.id === activeNode.id;
                const d = buildCurvePath(node);
                return (
                  <g key={node.id}>
                    <path
                      d={d}
                      className={`lp-orbit-path ${isSelected ? 'is-active' : ''}`}
                      vectorEffect="non-scaling-stroke"
                    />
                    <path
                      d={d}
                      className={`lp-orbit-pulse ${isSelected ? 'is-active' : ''}`}
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                );
              })}
            </svg>

            <div className="lp-orbit-core" aria-hidden="true">
              <span className="lp-orbit-core-title">SpaceOne</span>
              <span className="lp-orbit-core-sub">Shared Core</span>
            </div>

            {ORBIT_NODES.map((node, idx) => {
              const Icon = NODE_ICONS[node.id] || BookOpen;
              const isSelected = node.id === activeNode.id;
              return (
                <button
                  key={node.id}
                  ref={(el) => {
                    nodeRefs.current[idx] = el;
                  }}
                  type="button"
                  className={`lp-orbit-node ${isSelected ? 'is-active' : ''}`}
                  style={{ left: `${node.x}%`, top: `${node.y}%` }}
                  aria-pressed={isSelected}
                  aria-describedby={descId}
                  onMouseEnter={() => handleSelectNode(node.id)}
                  onFocus={() => handleSelectNode(node.id)}
                  onClick={() => handleSelectNode(node.id)}
                  onKeyDown={(e) => handleNodeKeyDown(e, idx)}
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{node.label}</span>
                </button>
              );
            })}
          </div>

          <div className="lp-orbit-preview-dock" aria-live="polite">
            <ProductPanel
              key={activeNode.id}
              title={activeNode.previewTitle}
              icon={ActiveIcon}
              tag="Product preview"
              tone={panelTone}
              interactiveGlow={isDark}
              className="lp-orbit-panel"
            >
              <div id={descId}>
                <div className="lp-orbit-panel-kicker">{activeNode.label}</div>
                <p className="lp-orbit-panel-summary">{activeNode.summary}</p>
              </div>
              <div className="lp-orbit-panel-foot">
                <span className="lp-orbit-meta-chip">{activeNode.previewMeta}</span>
                <Link to={activeNode.route} className="lp-link-arrow">
                  Open {activeNode.label}
                  <ArrowRight size={14} className="lp-arrow" />
                </Link>
              </div>
            </ProductPanel>
          </div>
        </div>

        {/* Dedicated Clean Mobile Vertical Accordion (Zero auto-cycle) */}
        <div className="lp-orbit-mobile-list">
          {ORBIT_NODES.map((node) => {
            const Icon = NODE_ICONS[node.id] || BookOpen;
            const expanded = node.id === activeNode.id;
            return (
              <div key={node.id} className={`lp-orbit-mobile-item ${expanded ? 'is-expanded' : ''}`}>
                <button
                  type="button"
                  className="lp-orbit-mobile-trigger"
                  aria-expanded={expanded}
                  onClick={() => handleSelectNode(node.id)}
                >
                  <span className="lp-orbit-mobile-label">
                    <Icon size={16} aria-hidden="true" />
                    {node.label}
                  </span>
                  <ChevronDown size={16} className="lp-role-chevron" aria-hidden="true" />
                </button>
                {expanded && (
                  <ProductPanel
                    title={node.previewTitle}
                    icon={Icon}
                    tag="Product preview"
                    tone={panelTone}
                    interactiveGlow={false}
                  >
                    <p className="lp-orbit-panel-summary">{node.summary}</p>
                    <Link to={node.route} className="lp-link-arrow">
                      Open {node.label}
                      <ArrowRight size={14} />
                    </Link>
                  </ProductPanel>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default EcosystemSection;
