import { smoothScrollToId } from './scrollHelpers';

const RAIL_WORLDS = [
  { id: 'learning', label: 'Learning', colorVar: '--lp-world-learning' },
  { id: 'arena', label: 'Coding Arena', colorVar: '--lp-world-arena' },
  { id: 'intelligence', label: 'AI Intelligence', colorVar: '--lp-world-ai' },
  { id: 'passport', label: 'Career Passport', colorVar: '--lp-world-passport' },
  { id: 'recruitment', label: 'Recruitment', colorVar: '--lp-world-recruitment' }
];

/**
 * Minimal left-edge orbital indicator showing active module chapter after the Hero.
 * Hidden on mobile (<700px). Labels appear cleanly on hover and focus.
 */
const ModuleRail = ({ visible = false, activeScene = 'hero', reducedMotion = false }) => (
  <nav
    className={`lp-module-rail ${visible ? 'is-visible' : ''}`}
    aria-label="Module chapters"
    aria-hidden={!visible}
  >
    <ul className="lp-module-rail-list">
      {RAIL_WORLDS.map((world) => {
        const isCurrent = activeScene === world.id;
        return (
          <li key={world.id} className="lp-module-rail-item">
            <a
              href={`#${world.id}`}
              className={`lp-module-rail-orb ${isCurrent ? 'is-current' : ''}`}
              style={{ '--orb-color': `var(${world.colorVar})` }}
              aria-label={world.label}
              aria-current={isCurrent ? 'location' : undefined}
              tabIndex={visible ? 0 : -1}
              onClick={(e) => {
                e.preventDefault();
                smoothScrollToId(world.id, reducedMotion);
              }}
            >
              <span className="lp-rail-dot" aria-hidden="true" />
              <span className="lp-rail-label">{world.label}</span>
            </a>
          </li>
        );
      })}
    </ul>
  </nav>
);

export default ModuleRail;
