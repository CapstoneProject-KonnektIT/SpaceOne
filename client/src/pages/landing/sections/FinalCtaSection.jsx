import { Link } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';

const FinalCtaSection = () => {
  const { user } = useAuth();

  return (
    <section
      id="get-started"
      tabIndex={-1}
      className="lp-section lp-band-cta"
      aria-labelledby="lp-final-cta-heading"
    >
      <div className="lp-container lp-final-cta-inner">
        <div className="lp-final-copy">
          <h2 id="lp-final-cta-heading" className="lp-h2">
            Start with a course, a problem, or your Career Passport
          </h2>
          <p className="lp-lead">
            Create an individual account or sign in with your institution credentials through one SpaceOne portal.
          </p>

          <div className="lp-final-actions">
            {user ? (
              <Link to="/dashboard" className="lp-btn lp-btn-primary">
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/register" className="lp-btn lp-btn-primary">
                  Get started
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
