import { useEffect, useState } from 'react';
import { Briefcase, Edit3, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import StatusBadge from '../ui/StatusBadge';
import { formatProvenanceLabel } from '../../utils/profileIntegrations';
import { formatDate } from '../../utils/formatters';

const EMPTY_EDU = { institution: '', degree: '', fieldOfStudy: '', endYear: '' };
const EMPTY_EXP = { title: '', organization: '', startDate: '', endDate: '', description: '' };
const EMPTY_CERT = { title: '', issuer: '', issueDate: '', credentialUrl: '' };
const EMPTY_PROJ = { title: '', description: '', techStackText: '', repoUrl: '' };
const EMPTY_ACH = { title: '', issuer: '', date: '' };

const ProfessionalProfilePanel = ({ profile, onSave }) => {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({
    headline: '',
    location: '',
    careerGoals: '',
    graduationYear: '',
    experienceYears: 0,
    skillsText: '',
    education: [],
    experience: [],
    certifications: [],
    projects: [],
    achievements: []
  });

  useEffect(() => {
    if (!profile) return;
    setForm({
      headline: profile.headline || '',
      location: profile.location || '',
      careerGoals: profile.careerGoals || '',
      graduationYear: profile.graduationYear ?? '',
      experienceYears: profile.experienceYears ?? 0,
      skillsText: Array.isArray(profile.skills) ? profile.skills.join(', ') : '',
      education: Array.isArray(profile.education) ? profile.education : [],
      experience: Array.isArray(profile.experience) ? profile.experience : [],
      certifications: Array.isArray(profile.certifications) ? profile.certifications : [],
      projects: (Array.isArray(profile.projects) ? profile.projects : []).map((p) => ({
        ...p,
        techStackText: Array.isArray(p.techStack) ? p.techStack.join(', ') : ''
      })),
      achievements: Array.isArray(profile.achievements) ? profile.achievements : []
    });
  }, [profile]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await onSave({
        headline: form.headline,
        location: form.location,
        careerGoals: form.careerGoals,
        graduationYear: form.graduationYear ? Number(form.graduationYear) : null,
        experienceYears: Number(form.experienceYears) || 0,
        skills: form.skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        education: form.education.filter((eItem) => eItem.institution?.trim()),
        experience: form.experience.filter((ex) => ex.title?.trim() || ex.organization?.trim()),
        certifications: form.certifications.filter((c) => c.title?.trim()),
        projects: form.projects
          .filter((p) => p.title?.trim())
          .map(({ techStackText, ...rest }) => ({
            ...rest,
            techStack: String(techStackText || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          })),
        achievements: form.achievements.filter((a) => a.title?.trim())
      });
      setEditing(false);
      setNotice('Professional profile saved (classified as User Provided).');
    } catch (err) {
      setError(err.message || 'Unable to save professional profile.');
    } finally {
      setSaving(false);
    }
  };

  const updateRow = (key, idx, field, value) => {
    setForm((prev) => {
      const next = [...prev[key]];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, [key]: next };
    });
  };

  const removeRow = (key, idx) => {
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].filter((_, i) => i !== idx)
    }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {profile?.linkedinBasics?.connected && (
        <div
          className="card"
          style={{
            padding: '0.85rem 1.15rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
            background: 'var(--color-surface-subtle)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem' }}>
            <ShieldCheck size={15} style={{ color: 'var(--color-primary)' }} />
            <span>
              LinkedIn OAuth Identity: <strong>{profile.linkedinBasics.name}</strong>
              {profile.linkedinBasics.email ? ` (${profile.linkedinBasics.email})` : ''}
            </span>
          </div>
          <span className="status-badge status-neutral">
            {formatProvenanceLabel('OAUTH_PROFILE')} • {formatDate(profile.linkedinBasics.syncedAt)}
          </span>
        </div>
      )}

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      <section className="card" style={{ padding: '1.35rem 1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Briefcase size={16} />
              <h2 className="dash-panel-title" style={{ margin: 0 }}>Structured Professional Profile</h2>
              <StatusBadge status="ACTIVE" label={formatProvenanceLabel(profile?.provenance || 'USER_PROVIDED')} />
            </div>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
              Self-authored career summary, education, experience, certifications, projects, and achievements.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setEditing((v) => !v)}
          >
            <Edit3 size={14} />
            <span>{editing ? 'Close Editor' : 'Edit Profile'}</span>
          </button>
        </div>

        {!editing ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.98rem' }}>
                {profile?.headline || 'No headline added yet'}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', marginTop: '0.2rem' }}>
                {profile?.location || 'Location unspecified'}
                {profile?.graduationYear ? ` • Class of ${profile.graduationYear}` : ''}
                {profile?.experienceYears ? ` • ${profile.experienceYears} yr(s) experience` : ''}
                {profile?.careerGoals ? ` • Goal: ${profile.careerGoals}` : ''}
              </div>
            </div>

            {(profile?.skills || []).length > 0 && (
              <div>
                <h3 style={{ margin: '0 0 0.45rem', fontSize: '0.86rem' }}>Listed Skills</h3>
                <div className="rec-chip-row">
                  {profile.skills.map((sk) => (
                    <span key={sk} className="rec-chip rec-chip-accent">{sk}</span>
                  ))}
                </div>
              </div>
            )}

            <div className="rec-grid-2">
              <div>
                <h3 style={{ margin: '0 0 0.4rem', fontSize: '0.86rem' }}>Experience ({(profile?.experience || []).length})</h3>
                {(profile?.experience || []).length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>No experience entries added.</p>
                ) : (
                  profile.experience.map((ex, i) => (
                    <div key={`exp-${i}`} style={{ fontSize: '0.83rem', marginBottom: '0.45rem' }}>
                      <strong>{ex.title}</strong> at {ex.organization}
                      {(ex.startDate || ex.endDate) && (
                        <span style={{ color: 'var(--color-text-secondary)' }}> ({ex.startDate || ''} – {ex.endDate || 'Present'})</span>
                      )}
                    </div>
                  ))
                )}
              </div>
              <div>
                <h3 style={{ margin: '0 0 0.4rem', fontSize: '0.86rem' }}>Education ({(profile?.education || []).length})</h3>
                {(profile?.education || []).length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>No education entries added.</p>
                ) : (
                  profile.education.map((ed, i) => (
                    <div key={`ed-${i}`} style={{ fontSize: '0.83rem', marginBottom: '0.45rem' }}>
                      <strong>{ed.institution}</strong> — {ed.degree} {ed.fieldOfStudy ? `(${ed.fieldOfStudy})` : ''}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rec-grid-2">
              <div>
                <h3 style={{ margin: '0 0 0.4rem', fontSize: '0.86rem' }}>Projects ({(profile?.projects || []).length})</h3>
                {(profile?.projects || []).map((pr, i) => (
                  <div key={`pr-${i}`} style={{ fontSize: '0.83rem', marginBottom: '0.4rem' }}>
                    <strong>{pr.title}</strong>
                    {(pr.techStack || []).length > 0 && ` — ${pr.techStack.join(', ')}`}
                  </div>
                ))}
              </div>
              <div>
                <h3 style={{ margin: '0 0 0.4rem', fontSize: '0.86rem' }}>Certifications &amp; Achievements</h3>
                {[...(profile?.certifications || []), ...(profile?.achievements || [])].map((item, i) => (
                  <div key={`ca-${i}`} style={{ fontSize: '0.83rem', marginBottom: '0.35rem' }}>
                    <strong>{item.title}</strong>{item.issuer ? ` — ${item.issuer}` : ''}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="rec-grid-2">
              <div className="form-group">
                <label>Headline</label>
                <input
                  value={form.headline}
                  onChange={(e) => setForm((p) => ({ ...p, headline: e.target.value }))}
                  placeholder="Full-Stack Developer & CS Senior"
                />
              </div>
              <div className="form-group">
                <label>Target Role / Career Goal</label>
                <input
                  value={form.careerGoals}
                  onChange={(e) => setForm((p) => ({ ...p, careerGoals: e.target.value }))}
                  placeholder="Backend Engineer / Distributed Systems"
                />
              </div>
            </div>

            <div className="rec-grid-3">
              <div className="form-group">
                <label>Location</label>
                <input
                  value={form.location}
                  onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label>Graduation Year</label>
                <input
                  type="number"
                  min="1970"
                  max="2045"
                  value={form.graduationYear}
                  onChange={(e) => setForm((p) => ({ ...p, graduationYear: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label>Experience (Years)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="60"
                  value={form.experienceYears}
                  onChange={(e) => setForm((p) => ({ ...p, experienceYears: e.target.value }))}
                />
              </div>
            </div>

            <div className="form-group">
              <label>Skills (comma-separated)</label>
              <input
                value={form.skillsText}
                onChange={(e) => setForm((p) => ({ ...p, skillsText: e.target.value }))}
                placeholder="JavaScript, React, Node.js, MongoDB, Graphs"
              />
            </div>

            {/* Experience rows */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                <strong style={{ fontSize: '0.88rem' }}>Experience</strong>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setForm((p) => ({ ...p, experience: [...p.experience, { ...EMPTY_EXP }] }))}
                >
                  <Plus size={13} /> Add Role
                </button>
              </div>
              {form.experience.map((ex, i) => (
                <div key={`fe-${i}`} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 110px 110px auto', gap: '0.45rem', marginBottom: '0.45rem' }}>
                  <input className="adm-input" placeholder="Role title" value={ex.title || ''} onChange={(e) => updateRow('experience', i, 'title', e.target.value)} />
                  <input className="adm-input" placeholder="Company / Org" value={ex.organization || ''} onChange={(e) => updateRow('experience', i, 'organization', e.target.value)} />
                  <input className="adm-input" placeholder="Start" value={ex.startDate || ''} onChange={(e) => updateRow('experience', i, 'startDate', e.target.value)} />
                  <input className="adm-input" placeholder="End" value={ex.endDate || ''} onChange={(e) => updateRow('experience', i, 'endDate', e.target.value)} />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeRow('experience', i)}><Trash2 size={13} /></button>
                </div>
              ))}
            </div>

            {/* Education rows */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                <strong style={{ fontSize: '0.88rem' }}>Education</strong>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setForm((p) => ({ ...p, education: [...p.education, { ...EMPTY_EDU }] }))}
                >
                  <Plus size={13} /> Add Education
                </button>
              </div>
              {form.education.map((ed, i) => (
                <div key={`fed-${i}`} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 90px auto', gap: '0.45rem', marginBottom: '0.45rem' }}>
                  <input className="adm-input" placeholder="University / School" value={ed.institution || ''} onChange={(e) => updateRow('education', i, 'institution', e.target.value)} />
                  <input className="adm-input" placeholder="Degree" value={ed.degree || ''} onChange={(e) => updateRow('education', i, 'degree', e.target.value)} />
                  <input className="adm-input" placeholder="Field" value={ed.fieldOfStudy || ''} onChange={(e) => updateRow('education', i, 'fieldOfStudy', e.target.value)} />
                  <input className="adm-input" type="number" placeholder="Year" value={ed.endYear || ''} onChange={(e) => updateRow('education', i, 'endYear', e.target.value)} />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeRow('education', i)}><Trash2 size={13} /></button>
                </div>
              ))}
            </div>

            {/* Projects rows */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                <strong style={{ fontSize: '0.88rem' }}>Projects</strong>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setForm((p) => ({ ...p, projects: [...p.projects, { ...EMPTY_PROJ }] }))}
                >
                  <Plus size={13} /> Add Project
                </button>
              </div>
              {form.projects.map((pr, i) => (
                <div key={`fpr-${i}`} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: '0.45rem', marginBottom: '0.45rem' }}>
                  <input className="adm-input" placeholder="Project Title" value={pr.title || ''} onChange={(e) => updateRow('projects', i, 'title', e.target.value)} />
                  <input className="adm-input" placeholder="Tech Stack (comma-separated)" value={pr.techStackText || ''} onChange={(e) => updateRow('projects', i, 'techStackText', e.target.value)} />
                  <input className="adm-input" placeholder="Repository URL" value={pr.repoUrl || ''} onChange={(e) => updateRow('projects', i, 'repoUrl', e.target.value)} />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeRow('projects', i)}><Trash2 size={13} /></button>
                </div>
              ))}
            </div>

            {/* Certifications & Achievements */}
            <div className="rec-grid-2">
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                  <strong style={{ fontSize: '0.86rem' }}>Certifications</strong>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setForm((p) => ({ ...p, certifications: [...p.certifications, { ...EMPTY_CERT }] }))}>
                    <Plus size={12} /> Add
                  </button>
                </div>
                {form.certifications.map((c, i) => (
                  <div key={`fc-${i}`} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '0.4rem', marginBottom: '0.4rem' }}>
                    <input className="adm-input" placeholder="Certificate title" value={c.title || ''} onChange={(e) => updateRow('certifications', i, 'title', e.target.value)} />
                    <input className="adm-input" placeholder="Issuer" value={c.issuer || ''} onChange={(e) => updateRow('certifications', i, 'issuer', e.target.value)} />
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeRow('certifications', i)}><Trash2 size={13} /></button>
                  </div>
                ))}
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                  <strong style={{ fontSize: '0.86rem' }}>Achievements</strong>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setForm((p) => ({ ...p, achievements: [...p.achievements, { ...EMPTY_ACH }] }))}>
                    <Plus size={12} /> Add
                  </button>
                </div>
                {form.achievements.map((a, i) => (
                  <div key={`fa-${i}`} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '0.4rem', marginBottom: '0.4rem' }}>
                    <input className="adm-input" placeholder="Achievement" value={a.title || ''} onChange={(e) => updateRow('achievements', i, 'title', e.target.value)} />
                    <input className="adm-input" placeholder="Issuer / Event" value={a.issuer || ''} onChange={(e) => updateRow('achievements', i, 'issuer', e.target.value)} />
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeRow('achievements', i)}><Trash2 size={13} /></button>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                <Save size={14} />
                <span>{saving ? 'Saving...' : 'Save Professional Profile'}</span>
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};

export default ProfessionalProfilePanel;
