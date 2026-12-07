import { BookOpen, CheckCircle2, Code2, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { STORY_SCENES } from '../landingData';

/**
 * Renders the 5 scroll-synchronized scenes inside the Hero laptop screen
 * (1 Learning -> 2 Coding -> 3 Intelligence -> 4 Career Passport -> 5 Recruitment)
 * carrying forward consistent neutral story elements across chapters.
 */
const ScreenScenes = ({ activeSceneIndex = 0, showScenes = false }) => {
  if (!showScenes) return null;

  return (
    <div className="lp-screen-scenes" aria-hidden="true">
      {STORY_SCENES.map((scene, idx) => {
        const isActive = idx === activeSceneIndex;
        return (
          <div key={scene.id} className={`lp-scene-slide ${isActive ? 'is-active' : ''}`}>
            <div className="lp-scene-chrome">
              <div className="lp-scene-crumb">
                <span className="lp-scene-dot" />
                <span>{scene.eyebrow}</span>
              </div>
              <span className="lp-preview-tag">Product preview</span>
            </div>

            {scene.id === 'learning' && (
              <div className="lp-sc-body lp-sc-learn">
                <div className="lp-sc-sidebar">
                  <div className="lp-sc-kicker">Track</div>
                  <div className="lp-sc-strong">{scene.badge}</div>
                  <ul className="lp-sc-list">
                    {scene.steps.map((s, i) => (
                      <li key={s} className={i === 1 ? 'is-current' : i === 0 ? 'is-done' : ''}>
                        <BookOpen size={11} />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="lp-sc-main">
                  <div className="lp-sc-card-head">
                    <span>{scene.courseTitle}</span>
                    <span className="lp-sc-pill">Module 3</span>
                  </div>
                  <p className="lp-sc-sub">{scene.lessonTitle}</p>
                  <div className="lp-sc-blocks">
                    <div className="lp-sc-block">B-Tree Index Scans &amp; Composite Keys</div>
                    <div className="lp-sc-block">Assignment · Query Plan Analysis (Submitted)</div>
                  </div>
                </div>
              </div>
            )}

            {scene.id === 'coding' && (
              <div className="lp-sc-body lp-sc-arena">
                <div className="lp-sc-problem">
                  <div className="lp-sc-strong">{scene.problemTitle}</div>
                  <p className="lp-sc-sub">Find minimum route latency between service nodes using weighted edges.</p>
                  <div className="lp-sc-verdict">
                    <CheckCircle2 size={12} />
                    <span>{scene.verdict}</span>
                  </div>
                </div>
                <div className="lp-sc-codebox">
                  <div className="lp-sc-codehead">
                    <Code2 size={11} />
                    <span>solution.js</span>
                    <span>JavaScript</span>
                  </div>
                  <pre className="lp-sc-pre">
                    {`while (queue.length > 0) {\n  const [spent, node] = queue.shift();\n  if (node === target) return spent;\n}`}
                  </pre>
                </div>
              </div>
            )}

            {scene.id === 'intelligence' && (
              <div className="lp-sc-body lp-sc-ai">
                <div className="lp-sc-ai-head">
                  <Sparkles size={13} />
                  <span>{scene.roadmapTopic} · Skill Roadmap</span>
                </div>
                <div className="lp-sc-roadmap-grid">
                  {scene.steps.map((st, i) => (
                    <div key={st} className="lp-sc-stage-card">
                      <span className="lp-sc-stage-num">Stage {i + 1}</span>
                      <strong>{st}</strong>
                      <span className="lp-sc-stage-meta">{i === 2 ? 'Completed in Arena' : 'Recommended next'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {scene.id === 'career' && (
              <div className="lp-sc-body lp-sc-passport">
                <div className="lp-sc-profile-row">
                  <div className="lp-sc-avatar">AP</div>
                  <div>
                    <div className="lp-sc-strong">{scene.personaName}</div>
                    <div className="lp-sc-sub">{scene.personaRole} · Career Passport</div>
                  </div>
                  <span className="lp-sc-pill">Verified Record</span>
                </div>
                <div className="lp-sc-projects">
                  {scene.carriedProjects.map((proj) => (
                    <span key={proj} className="lp-sc-proj-chip">
                      {proj}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {scene.id === 'recruitment' && (
              <div className="lp-sc-body lp-sc-recruit">
                <div className="lp-sc-profile-row">
                  <div className="lp-sc-avatar">AP</div>
                  <div>
                    <div className="lp-sc-strong">{scene.personaName}</div>
                    <div className="lp-sc-sub">Candidate Profile View</div>
                  </div>
                  <span className="lp-sc-consent-pill">
                    <ShieldCheck size={12} />
                    {scene.badge}
                  </span>
                </div>
                <div className="lp-sc-shared-grid">
                  {scene.sharedFields.map((field) => (
                    <div key={field} className="lp-sc-shared-item">
                      <UserCheck size={12} />
                      <span>{field}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default ScreenScenes;
