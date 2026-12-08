import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import SpaceOneLaptop from '../components/SpaceOneLaptop';
import { useRevealOnce } from '../hooks/useLandingMotion';

const HEADLINE_TEXT = 'Your next chapter starts here.';

const FinalCtaSection = ({ reducedMotion = false }) => {
  const { user } = useAuth();
  const sectionRef = useRef(null);
  const visible = useRevealOnce(sectionRef, { reducedMotion });
  const [typedLen, setTypedLen] = useState(() => (reducedMotion ? HEADLINE_TEXT.length : 0));

  useEffect(() => {
    if (reducedMotion || !visible) return undefined;
    if (typedLen >= HEADLINE_TEXT.length) return undefined;

    const timer = window.setTimeout(() => {
      setTypedLen((n) => Math.min(HEADLINE_TEXT.length, n + 1));
    }, 44);
    return () => clearTimeout(timer);
  }, [reducedMotion, visible, typedLen]);

  const renderedHeadline = reducedMotion ? HEADLINE_TEXT : HEADLINE_TEXT.slice(0, typedLen);

  return (
    <section
      id="get-started"
      ref={sectionRef}
      tabIndex={-1}
      className="lp-section lp-band-cta"
      aria-labelledby="lp-final-cta-heading"
    >
      <div className="lp-cta-spotlight" aria-hidden="true" />
      <div className="lp-container lp-final-cta-inner">
        {/* Bookend: Closed SpaceOne Laptop from Lid Side with Lit Spotlight & Metallic Wordmark */}
        <div className="lp-final-laptop-wrap">
          <div className="lp-final-floor-glow" aria-hidden="true" />
          <SpaceOneLaptop mode="cta" compact />
        </div>

        <div className="lp-final-copy">
          <h2 id="lp-final-cta-heading" className="lp-h2 lp-cta-typed-heading">
            <span>{renderedHeadline}</span>
            <span className="lp-cta-caret" aria-hidden="true" />
            <span className="lp-sr-only">{HEADLINE_TEXT}</span>
          </h2>
          <p className="lp-lead">
            Begin with one course, one coding challenge, or your Career Passport—all inside one cohesive workspace.
          </p>

          <div className="lp-final-actions">
            {user ? (
              <Link to="/dashboard" className="lp-btn lp-btn-primary">
                Open Dashboard
                <ArrowRight size={16} className="lp-arrow" />
              </Link>
            ) : (
              <>
                <Link to="/register" className="lp-btn lp-btn-primary">
                  Get Started
                  <ArrowRight size={16} className="lp-arrow" />
                </Link>
                <Link to="/login" className="lp-btn lp-btn-hero-secondary">
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default FinalCtaSection;
