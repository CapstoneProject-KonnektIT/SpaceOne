import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckSquare, ExternalLink, Map as MapIcon, RefreshCw, Square } from 'lucide-react';
import StatusBadge from '../ui/StatusBadge';
import EmptyState from '../ui/EmptyState';
import { isSafeExternalUrl } from '../../utils/codingProfileLinks';

const PersonalizedRoadmapPanel = ({
  roadmaps = [],
  generating = false,
  onGenerate,
  onToggleTask
}) => {
  const [objectiveInput, setObjectiveInput] = useState('');
  const activeRoadmap = roadmaps[0] || null;

  const handleCreate = (e) => {
    e.preventDefault();
    onGenerate({ objective: objectiveInput.trim() });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <section className="card" style={{ padding: '1.25rem 1.4rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <MapIcon size={16} style={{ color: 'var(--color-primary)' }} />
              <h2 className="dash-panel-title" style={{ margin: 0 }}>Personalized Learning Roadmap</h2>
            </div>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
              Built from your identified skill gaps and prioritized toward SpaceOne courses, Coding Arena tasks, and verified docs.
            </p>
          </div>
          {activeRoadmap && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={generating}
              onClick={() => onGenerate({ objective: activeRoadmap.objective, regenerateId: activeRoadmap._id })}
            >
              <RefreshCw size={13} />
              <span>{generating ? 'Updating...' : 'Regenerate Plan'}</span>
            </button>
          )}
        </div>

        <form onSubmit={handleCreate} style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
          <input
            className="adm-input"
            style={{ flex: '1 1 260px' }}
            placeholder="Optional learning objective (e.g. Backend Roles & Graph Algorithms)"
            value={objectiveInput}
            onChange={(e) => setObjectiveInput(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={generating}>
            <span>{generating ? 'Generating...' : 'Generate Personalized Roadmap'}</span>
          </button>
        </form>
      </section>

      {!activeRoadmap ? (
        <EmptyState
          icon={MapIcon}
          title="No personalized roadmap created yet"
          description="Generate a roadmap tailored to your actual skill gaps and learning goals."
        />
      ) : (
        <section className="card" style={{ padding: '1.25rem 1.4rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.65rem', marginBottom: '1rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem' }}>{activeRoadmap.roadmapTitle}</h3>
              <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '0.2rem' }}>
                Target gaps: {(activeRoadmap.skillGaps || []).join(', ') || 'General growth'}
              </div>
            </div>
            <StatusBadge
              status={activeRoadmap.completionStatus}
              label={`${activeRoadmap.progress?.completedTasks || 0}/${activeRoadmap.progress?.totalTasks || 0} tasks completed`}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {(activeRoadmap.phases || []).map((phase) => (
              <div
                key={phase.id}
                style={{
                  padding: '0.9rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--color-border-subtle)',
                  background: 'var(--color-surface-subtle)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', gap: '0.5rem' }}>
                  <strong style={{ fontSize: '0.9rem' }}>{phase.title}</strong>
                  <StatusBadge
                    status={phase.completed ? 'COMPLETED' : 'ACTIVE'}
                    label={phase.completed ? 'Done' : 'In Progress'}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  {(phase.tasks || []).map((task) => {
                    const isInternal = task.resourceUrl && task.resourceUrl.startsWith('/');
                    const isSafeExternal = task.resourceUrl && isSafeExternalUrl(task.resourceUrl);
                    return (
                      <div key={task.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', fontSize: '0.83rem' }}>
                        <button
                          type="button"
                          onClick={() => onToggleTask(activeRoadmap._id, task.id, !task.completed)}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            color: task.completed ? 'var(--color-text-muted)' : 'var(--color-text-primary)',
                            textDecoration: task.completed ? 'line-through' : 'none',
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          {task.completed ? <CheckSquare size={15} /> : <Square size={15} />}
                          <span>{task.title}</span>
                        </button>

                        {isInternal && (
                          <Link to={task.resourceUrl} className="btn btn-ghost btn-sm" style={{ flexShrink: 0 }}>
                            Open
                          </Link>
                        )}
                        {!isInternal && isSafeExternal && (
                          <a href={task.resourceUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm" style={{ flexShrink: 0 }}>
                            Resource <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>

                {phase.projectIdea && (
                  <div style={{ marginTop: '0.55rem', fontSize: '0.79rem', color: 'var(--color-text-secondary)' }}>
                    <strong>Mini-Project:</strong> {phase.projectIdea}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default PersonalizedRoadmapPanel;
