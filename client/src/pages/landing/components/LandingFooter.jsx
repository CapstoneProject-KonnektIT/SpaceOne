import { Link } from 'react-router-dom';
import BrandMark from '../../../components/ui/BrandMark';

const CURRENT_YEAR = new Date().getFullYear();

const PRODUCT_LINKS = [
  { label: 'Learning', to: '/courses' },
  { label: 'Coding Arena', to: '/coding' },
  { label: 'AI Intelligence', to: '/intelligence' },
  { label: 'Career Passport', to: '/passport' },
  { label: 'Recruitment', to: '/careers/opportunities' }
];

const LandingFooter = () => (
  <footer className="lp-footer">
    <div className="lp-container lp-footer-inner">
      <div className="lp-footer-brand">
        <BrandMark size={24} subtitle="All In One" />
        <p className="lp-footer-copy">
          One unified platform for learning, algorithmic practice, AI roadmaps, Career Passports, and student-controlled opportunity discovery.
        </p>
      </div>

      <nav className="lp-footer-nav" aria-label="Product Footer Links">
        <div className="lp-footer-group-title">Product</div>
        <ul className="lp-footer-list">
          {PRODUCT_LINKS.map((item) => (
            <li key={item.to}>
              <Link to={item.to} className="lp-footer-link">
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>

    <div className="lp-container lp-footer-bottom">
      <span>© {CURRENT_YEAR} SpaceOne</span>
      <span className="lp-footer-note">Built for learners, educators, institutions, and verified recruiters.</span>
    </div>
  </footer>
);

export default LandingFooter;
