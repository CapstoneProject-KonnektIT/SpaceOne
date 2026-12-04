import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  BookOpen,
  GraduationCap,
  Building2,
  Briefcase,
  Shield,
  MessageSquare,
  CheckCircle2,
  Trash2,
  RefreshCw,
  Send,
  ExternalLink,
  Compass,
  TrendingUp
} from 'lucide-react';
import { aiAPI, learningAPI, userAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import AiOutputCard from '../../components/ai/AiOutputCard';
import AiEvidencePanel from '../../components/ai/AiEvidencePanel';
import '../../styles/aiIntelligence.css';

const ROLE_TABS = [
  { key: 'coach', label: 'AI Career Coach', capsAny: ['careerCoach', 'studyAssistant'], icon: Sparkles },
  { key: 'teacher', label: 'Teacher Studio', cap: 'teacherAssistant', icon: GraduationCap },
  { key: 'institution', label: 'Institution Insights', cap: 'institutionInsights', icon: Building2 },
  { key: 'community', label: 'Hackathon & Community', cap: 'communityAssistant', icon: Compass }
];

const CHAT_SUGGESTIONS = [
  'Explain dynamic programming vs greedy algorithms with a clear example',
  'Give me 3 practice questions on Java OOP and interfaces',
  'Summarize key edge cases when writing binary search',
  'How should I structure REST API validation and error handling?'
];

const FormattedAiText = ({ text }) => {
  if (!text) return null;
  const blocks = String(text).split(/\n{2,}/);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {blocks.map((block, idx) => {
        const trimmed = block.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith('```') && trimmed.endsWith('```')) {
          const cleanCode = trimmed.replace(/^```[a-z]*\n?/i, '').replace(/```$/, '');
          return (
            <pre
              key={`blk-${idx}`}
              style={{
                margin: 0,
                padding: '0.65rem',
                borderRadius: 6,
                background: 'var(--color-bg)',
                border: '1px solid var(--color-border)',
                overflowX: 'auto',
                fontSize: '0.82rem'
              }}
            >
              <code>{cleanCode}</code>
            </pre>
          );
        }
        const lines = trimmed.split('\n');
        const isList = lines.every((l) => /^[-*•\d.]+\s/.test(l.trim()));
        if (isList) {
          return (
            <ul key={`blk-${idx}`} style={{ margin: 0, paddingLeft: '1.2rem' }}>
              {lines.map((l, li) => (
                <li key={`li-${li}`}>{l.trim().replace(/^[-*•]\s|^\d+\.\s/, '')}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={`blk-${idx}`} style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
            {trimmed}
          </p>
        );
      })}
    </div>
  );
};

const SpaceOneIntelligencePage = () => {
  const { activeInstitutionId } = useAuth();
  const [statusData, setStatusData] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [activeRoleTab, setActiveRoleTab] = useState('coach');
  const [coachView, setCoachView] = useState('skills'); // 'skills' | 'courses' | 'roadmap' | 'chat'

  // 1. On-Demand Skill Insights (never auto-fired)
  const [insightsEnv, setInsightsEnv] = useState(null);
  const [insightsBusy, setInsightsBusy] = useState(false);
  const [insightsErr, setInsightsErr] = useState('');

  // 2. On-Demand Course Recommendations (restores saved DB list cleanly; generates only on click)
  const [savedRecs, setSavedRecs] = useState(null);
  const [recsMeta, setRecsMeta] = useState(null);
  const [recsGoal, setRecsGoal] = useState('');
  const [recsSourceFilter, setRecsSourceFilter] = useState('ALL'); // 'ALL' | 'SPACEONE' | 'EXTERNAL'
  const [recsBusy, setRecsBusy] = useState(false);
  const [recsErr, setRecsErr] = useState('');

  // 3. User-Controlled Any-Topic Learning Roadmaps
  const [roadmaps, setRoadmaps] = useState([]);
  const [selectedRoadmapId, setSelectedRoadmapId] = useState('');
  const [roadmapTopic, setRoadmapTopic] = useState('');
  const [roadmapProficiency, setRoadmapProficiency] = useState('BEGINNER');
  const [roadmapObjective, setRoadmapObjective] = useState('');
  const [roadmapStudyTime, setRoadmapStudyTime] = useState('');
  const [roadmapWeeks, setRoadmapWeeks] = useState(6);
  const [roadmapBusy, setRoadmapBusy] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const [roadmapErr, setRoadmapErr] = useState('');

  // 4. Simplified Ask AI Chat
  const [studyCourseId, setStudyCourseId] = useState('');
  const [studyCourses, setStudyCourses] = useState([]);
  const [studyQuestion, setStudyQuestion] = useState('');
  const [studyConvId, setStudyConvId] = useState('');
  const [conversations, setConversations] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [studyBusy, setStudyBusy] = useState(false);
  const [studyErr, setStudyErr] = useState('');

  // Teacher Studio (all actions explicit)
  const [teacherSubject, setTeacherSubject] = useState('Algorithms & Data Structures');
  const [teacherTopic, setTeacherTopic] = useState('Recursion & Dynamic Programming');
  const [teacherDiff, setTeacherDiff] = useState('MEDIUM');
  const [teacherCount, setTeacherCount] = useState(4);
  const [saveAsDraft, setSaveAsDraft] = useState(false);
  const [assessmentEnv, setAssessmentEnv] = useState(null);
  const [assessmentBusy, setAssessmentBusy] = useState(false);
  const [assessmentErr, setAssessmentErr] = useState('');
  const [perfEnv, setPerfEnv] = useState(null);
  const [perfBusy, setPerfBusy] = useState(false);
  const [perfErr, setPerfErr] = useState('');

  // Institution Insights
  const [adminInsts, setAdminInsts] = useState([]);
  const [selectedInstId, setSelectedInstId] = useState(activeInstitutionId || '');
  const [instEnv, setInstEnv] = useState(null);
  const [instBusy, setInstBusy] = useState(false);
  const [instErr, setInstErr] = useState('');
  const [reportEnv, setReportEnv] = useState(null);
  const [reportBusy, setReportBusy] = useState(false);

  // Community & Hackathon
  const [hackTheme, setHackTheme] = useState('');
  const [hackTeamSkills, setHackTeamSkills] = useState('');
  const [hackEnv, setHackEnv] = useState(null);
  const [hackBusy, setHackBusy] = useState(false);
  const [hackErr, setHackErr] = useState('');
  const [modText, setModText] = useState('');
  const [modEnv, setModEnv] = useState(null);
  const [modBusy, setModBusy] = useState(false);

  const loadInitialState = useCallback(async () => {
    setStatusLoading(true);
    setStatusError('');
    try {
      const statusRes = await aiAPI.getStatus();
      const d = statusRes.data;
      setStatusData(d);
      const nextCaps = d?.capabilities || {};

      const firstTab = ROLE_TABS.find((t) =>
        t.capsAny ? t.capsAny.some((c) => nextCaps[c]) : Boolean(nextCaps[t.cap])
      );
      if (firstTab) setActiveRoleTab(firstTab.key);

      if (nextCaps.careerCoach) {
        setCoachView('skills');
        // Load persisted DB records only — ZERO Gemini generation on mount
        const [savedRecRes, roadmapsRes] = await Promise.allSettled([
          aiAPI.getSavedCourseRecommendations(),
          aiAPI.listRoadmaps()
        ]);
        if (savedRecRes.status === 'fulfilled' && savedRecRes.value?.data?.saved) {
          setSavedRecs(savedRecRes.value.data.saved);
        }
        if (roadmapsRes.status === 'fulfilled') {
          const rms = roadmapsRes.value.data?.roadmaps || [];
          setRoadmaps(rms);
          if (rms[0]?._id) setSelectedRoadmapId(rms[0]._id);
        }
      } else if (nextCaps.studyAssistant) {
        setCoachView('chat');
      }
    } catch (err) {
      setStatusError(err.message || 'Unable to load SpaceOne Intelligence.');
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    aiAPI
      .getStatus()
      .then(async (statusRes) => {
        if (!active) return;
        const d = statusRes.data;
        setStatusData(d);
        const nextCaps = d?.capabilities || {};

        const firstTab = ROLE_TABS.find((t) =>
          t.capsAny ? t.capsAny.some((c) => nextCaps[c]) : Boolean(nextCaps[t.cap])
        );
        if (firstTab) setActiveRoleTab(firstTab.key);

        if (nextCaps.careerCoach) {
          setCoachView('skills');
          const [savedRecRes, roadmapsRes] = await Promise.allSettled([
            aiAPI.getSavedCourseRecommendations(),
            aiAPI.listRoadmaps()
          ]);
          if (!active) return;
          if (savedRecRes.status === 'fulfilled' && savedRecRes.value?.data?.saved) {
            setSavedRecs(savedRecRes.value.data.saved);
          }
          if (roadmapsRes.status === 'fulfilled') {
            const rms = roadmapsRes.value.data?.roadmaps || [];
            setRoadmaps(rms);
            if (rms[0]?._id) setSelectedRoadmapId(rms[0]._id);
          }
        } else if (nextCaps.studyAssistant) {
          setCoachView('chat');
        }
      })
      .catch((err) => {
        if (active) setStatusError(err.message || 'Unable to load SpaceOne Intelligence.');
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const caps = useMemo(() => statusData?.capabilities || {}, [statusData]);
  const visibleRoleTabs = useMemo(
    () =>
      ROLE_TABS.filter((t) =>
        t.capsAny ? t.capsAny.some((c) => Boolean(caps[c])) : Boolean(caps[t.cap])
      ),
    [caps]
  );

  // Non-AI metadata lookups only (catalog course titles, past chat thread list, institution dropdown)
  useEffect(() => {
    if (activeRoleTab === 'coach' && coachView === 'chat' && caps.studyAssistant) {
      if (studyCourses.length === 0) {
        learningAPI
          .listCourses({ limit: 20 })
          .then((res) => setStudyCourses(res.data?.courses || []))
          .catch(() => {});
      }
      if (conversations.length === 0) {
        aiAPI
          .listConversations({ feature: 'STUDY_ASSISTANT', limit: 8 })
          .then((res) => setConversations(res.data?.conversations || []))
          .catch(() => {});
      }
    }
    if (activeRoleTab === 'institution' && caps.institutionInsights && adminInsts.length === 0) {
      userAPI
        .getMyMemberships()
        .then((res) => {
          const list = (res.data?.memberships || [])
            .filter((m) => m.status === 'ACTIVE' && m.role === 'INSTITUTION_ADMIN')
            .map((m) => ({
              id: m.institution?.id || m.institutionId?._id || m.institutionId,
              name: m.institution?.name || m.institutionId?.name || 'Institution'
            }))
            .filter((i) => Boolean(i.id));
          setAdminInsts(list);
          if (!selectedInstId && list[0]?.id) {
            setSelectedInstId(list[0].id);
          }
        })
        .catch(() => {});
    }
  }, [activeRoleTab, coachView, caps, studyCourses.length, conversations.length, adminInsts.length, selectedInstId]);

  // Explicit On-Demand Handlers
  const handleAnalyzeSkills = async () => {
    if (insightsBusy) return;
    setInsightsBusy(true);
    setInsightsErr('');
    try {
      const res = await aiAPI.getCareerInsights();
      setInsightsEnv(res.data || null);
    } catch (err) {
      setInsightsErr(err.message || 'Unable to analyze your skills right now.');
    } finally {
      setInsightsBusy(false);
    }
  };

  const handleGenerateRecommendations = async (e) => {
    if (e) e.preventDefault();
    if (recsBusy) return;
    setRecsBusy(true);
    setRecsErr('');
    try {
      const res = await aiAPI.generateCourseRecommendations({ goal: recsGoal.trim(), limit: 6 });
      if (res.data?.saved) {
        setSavedRecs(res.data.saved);
      } else if (res.data?.verifiedData?.unifiedRecommendations) {
        setSavedRecs({
          goal: res.data.verifiedData.goal,
          overview: res.data.aiInsights?.overview || '',
          recommendations: res.data.verifiedData.unifiedRecommendations
        });
      }
      setRecsMeta(res.data?.aiMeta || null);
    } catch (err) {
      setRecsErr(err.message || 'Unable to generate course recommendations right now.');
    } finally {
      setRecsBusy(false);
    }
  };

  const filteredRecommendations = useMemo(() => {
    const list = savedRecs?.recommendations || [];
    if (recsSourceFilter === 'SPACEONE') return list.filter((r) => r.sourceType === 'SPACEONE');
    if (recsSourceFilter === 'EXTERNAL') return list.filter((r) => r.sourceType === 'EXTERNAL');
    return list;
  }, [savedRecs, recsSourceFilter]);

  const handleCreateRoadmap = async (e) => {
    e.preventDefault();
    if (!roadmapTopic.trim() || roadmapBusy) return;
    setRoadmapBusy(true);
    setRoadmapErr('');
    try {
      const res = await aiAPI.createRoadmap({
        topic: roadmapTopic.trim(),
        goal: roadmapTopic.trim(),
        proficiency: roadmapProficiency,
        objective: roadmapObjective.trim(),
        studyTimePerWeek: roadmapStudyTime.trim(),
        durationWeeks: Number(roadmapWeeks) || 6
      });
      if (res.data?.roadmap) {
        const created = res.data.roadmap;
        setRoadmaps((prev) => [created, ...prev]);
        setSelectedRoadmapId(created._id);
        setRoadmapTopic('');
        setRoadmapObjective('');
      }
    } catch (err) {
      setRoadmapErr(err.message || 'Unable to create learning roadmap right now.');
    } finally {
      setRoadmapBusy(false);
    }
  };

  const handleToggleMilestone = async (roadmapId, milestoneId, completed) => {
    try {
      const res = await aiAPI.updateRoadmapProgress(roadmapId, { milestoneId, completed });
      if (res.data?.roadmap) {
        setRoadmaps((prev) => prev.map((r) => (r._id === roadmapId ? res.data.roadmap : r)));
      }
    } catch {
      // Non-blocking UI toggle
    }
  };

  const handleRegenerateRoadmap = async (roadmapId) => {
    if (regenBusy || !roadmapId) return;
    setRegenBusy(true);
    setRoadmapErr('');
    try {
      const res = await aiAPI.regenerateRoadmap(roadmapId, {});
      if (res.data?.roadmap) {
        setRoadmaps((prev) => prev.map((r) => (r._id === roadmapId ? res.data.roadmap : r)));
      }
    } catch (err) {
      setRoadmapErr(err.message || 'Unable to regenerate roadmap.');
    } finally {
      setRegenBusy(false);
    }
  };

  const handleArchiveRoadmap = async (roadmapId) => {
    try {
      await aiAPI.archiveRoadmap(roadmapId);
      setRoadmaps((prev) => {
        const remaining = prev.filter((r) => r._id !== roadmapId);
        if (selectedRoadmapId === roadmapId) {
          setSelectedRoadmapId(remaining[0]?._id || '');
        }
        return remaining;
      });
    } catch {
      // Ignore
    }
  };

  const activeRoadmap = useMemo(
    () => roadmaps.find((r) => r._id === selectedRoadmapId) || roadmaps[0] || null,
    [roadmaps, selectedRoadmapId]
  );

  const sendChatMessage = async (questionText) => {
    const clean = String(questionText || '').trim();
    if (clean.length < 3 || studyBusy) return;
    setStudyBusy(true);
    setStudyErr('');
    setChatMessages((prev) => [...prev, { role: 'user', content: clean }]);
    setStudyQuestion('');

    try {
      const res = await aiAPI.studyAssist({
        mode: 'explain',
        courseId: studyCourseId || undefined,
        question: clean,
        conversationId: studyConvId || undefined
      });
      const data = res.data;
      if (data?.conversationId && !studyConvId) {
        setStudyConvId(data.conversationId);
        setConversations((prev) => [
          { _id: data.conversationId, title: clean.slice(0, 80) },
          ...prev.filter((c) => c._id !== data.conversationId)
        ]);
      }
      const replyContent =
        data?.aiInsights?.answer ||
        data?.aiMeta?.notice ||
        'Unable to generate an explanation right now.';
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: replyContent,
          takeaways: data?.aiInsights?.keyTakeaways || [],
          practice: data?.aiInsights?.practiceQuestions || []
        }
      ]);
    } catch (err) {
      setStudyErr(err.message || 'Unable to process your question right now.');
    } finally {
      setStudyBusy(false);
    }
  };

  const handleLoadConversation = async (convId) => {
    if (!convId) {
      setStudyConvId('');
      setChatMessages([]);
      return;
    }
    setStudyErr('');
    try {
      const res = await aiAPI.getConversation(convId);
      const msgs = (res.data?.messages || []).map((m) => ({
        role: m.role,
        content: m.content,
        takeaways: m.structuredData?.keyTakeaways || [],
        practice: m.structuredData?.practiceQuestions || []
      }));
      setStudyConvId(convId);
      setChatMessages(msgs);
    } catch (err) {
      setStudyErr(err.message || 'Unable to load conversation history.');
    }
  };

  const handleGenerateAssessment = async (e) => {
    e.preventDefault();
    setAssessmentBusy(true);
    setAssessmentErr('');
    try {
      const res = await aiAPI.teacherGenerateAssessment({
        subject: teacherSubject,
        topic: teacherTopic,
        difficulty: teacherDiff,
        count: Number(teacherCount) || 4,
        questionTypes: ['MCQ', 'SHORT_ANSWER', 'TRUE_FALSE'],
        saveAsDraft
      });
      setAssessmentEnv(res.data);
    } catch (err) {
      setAssessmentErr(err.message || 'Failed to generate draft assessment.');
    } finally {
      setAssessmentBusy(false);
    }
  };

  const handleLoadTeacherPerformance = async () => {
    setPerfBusy(true);
    setPerfErr('');
    try {
      const res = await aiAPI.teacherPerformance();
      setPerfEnv(res.data);
    } catch (err) {
      setPerfErr(err.message || 'Unable to load student performance insights.');
    } finally {
      setPerfBusy(false);
    }
  };

  const handleLoadInstInsights = async () => {
    if (!selectedInstId) return;
    setInstBusy(true);
    setInstErr('');
    try {
      const res = await aiAPI.institutionInsights({ institutionId: selectedInstId });
      setInstEnv(res.data);
    } catch (err) {
      setInstErr(err.message || 'Failed to load institutional insights.');
    } finally {
      setInstBusy(false);
    }
  };

  const handleGenerateInstReport = async () => {
    if (!selectedInstId) return;
    setReportBusy(true);
    try {
      const res = await aiAPI.institutionReport({ institutionId: selectedInstId });
      setReportEnv(res.data);
    } catch (err) {
      setInstErr(err.message || 'Failed to generate report.');
    } finally {
      setReportBusy(false);
    }
  };

  const handleHackathonSubmit = async (e) => {
    e.preventDefault();
    setHackBusy(true);
    setHackErr('');
    try {
      const res = await aiAPI.hackathonAssistant({
        mode: 'project_ideas',
        theme: hackTheme || 'Education & Campus Automation',
        teamSkills: hackTeamSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      });
      setHackEnv(res.data);
    } catch (err) {
      setHackErr(err.message || 'Unable to run hackathon planner.');
    } finally {
      setHackBusy(false);
    }
  };

  const handleModerationCheck = async (e) => {
    e.preventDefault();
    if (!modText.trim()) return;
    setModBusy(true);
    try {
      const res = await aiAPI.moderationTriage({ content: modText.trim() });
      setModEnv(res.data);
    } catch {
      // ignore
    } finally {
      setModBusy(false);
    }
  };

  return (
    <div className="ai-hub-shell">
      <div className="ai-header-bar">
        <div>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Sparkles size={19} style={{ color: 'var(--color-primary)' }} />
            <span>AI Career Coach</span>
          </h1>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
            Personalized skill feedback, on-demand course recommendations, custom learning roadmaps, and study help.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {caps.recruiterIntelligence && (
            <Link to="/recruiter/ai-search" className="btn btn-secondary btn-sm">
              <Briefcase size={14} />
              <span>Recruiter AI Workspace</span>
            </Link>
          )}
          {caps.usageRead && (
            <Link to="/admin/ai-usage" className="btn btn-outline btn-sm">
              <Shield size={14} />
              <span>AI Monitoring</span>
            </Link>
          )}
        </div>
      </div>

      {statusLoading ? (
        <div className="ai-card">Loading workspace...</div>
      ) : statusError ? (
        <div className="alert-error">{statusError}</div>
      ) : !statusData?.enabled ? (
        <div className="ai-card">SpaceOne Intelligence is currently disabled by platform administrators.</div>
      ) : (
        <>
          {visibleRoleTabs.length > 1 && (
            <div className="ai-tabs-row" role="tablist" aria-label="AI Workspaces">
              {visibleRoleTabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={activeRoleTab === tab.key}
                    className={`ai-tab-pill ${activeRoleTab === tab.key ? 'active' : ''}`}
                    onClick={() => setActiveRoleTab(tab.key)}
                  >
                    <Icon size={14} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {activeRoleTab === 'coach' && (caps.careerCoach || caps.studyAssistant) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Primary 4 Learning Actions */}
              <div className="ai-action-grid" role="tablist" aria-label="Learning Tools">
                {caps.careerCoach && (
                  <>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={coachView === 'skills'}
                      className={`ai-action-btn ${coachView === 'skills' ? 'active' : ''}`}
                      onClick={() => setCoachView('skills')}
                    >
                      <TrendingUp size={16} />
                      <span>Analyze My Skills</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={coachView === 'courses'}
                      className={`ai-action-btn ${coachView === 'courses' ? 'active' : ''}`}
                      onClick={() => setCoachView('courses')}
                    >
                      <BookOpen size={16} />
                      <span>Recommend Courses</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={coachView === 'roadmap'}
                      className={`ai-action-btn ${coachView === 'roadmap' ? 'active' : ''}`}
                      onClick={() => setCoachView('roadmap')}
                    >
                      <Compass size={16} />
                      <span>Create Learning Roadmap</span>
                    </button>
                  </>
                )}
                {caps.studyAssistant && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={coachView === 'chat'}
                    className={`ai-action-btn ${coachView === 'chat' ? 'active' : ''}`}
                    onClick={() => setCoachView('chat')}
                  >
                    <MessageSquare size={16} />
                    <span>Ask AI</span>
                  </button>
                )}
              </div>

              {/* VIEW 1: ANALYZE MY SKILLS (On-Demand) */}
              {coachView === 'skills' && caps.careerCoach && (
                <section className="ai-card">
                  <div className="ai-header-bar" style={{ alignItems: 'center' }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>Skill Insights</h2>
                      <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                        Review your strongest technical areas and focus gaps based on your actual coding and course activity.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={insightsBusy}
                      onClick={handleAnalyzeSkills}
                    >
                      {insightsBusy ? 'Analyzing...' : insightsEnv ? 'Re-analyze Skills' : 'Analyze My Skills'}
                    </button>
                  </div>

                  {insightsErr && <div className="alert-error">{insightsErr}</div>}

                  {!insightsEnv && !insightsBusy && !insightsErr && (
                    <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                      Click <strong>Analyze My Skills</strong> whenever you want a fresh review of your profile, solved coding problems, and coursework.
                    </p>
                  )}

                  {insightsEnv?.verifiedData && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                      <div className="ai-grid-2">
                        <div>
                          <div style={{ fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.4rem' }}>Strong Skills</div>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {(insightsEnv.verifiedData.strongestSkills || []).length > 0 ? (
                              insightsEnv.verifiedData.strongestSkills.map((sk) => (
                                <span key={sk} className="ai-badge-verified">{sk}</span>
                              ))
                            ) : (
                              <span style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                                Complete coding challenges or update your Career Passport skills to highlight strengths.
                              </span>
                            )}
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.4rem' }}>Skills to Improve</div>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {(insightsEnv.verifiedData.skillsNeedingImprovement || []).length > 0 ? (
                              insightsEnv.verifiedData.skillsNeedingImprovement.map((gap) => (
                                <span key={gap} className="ai-badge-muted">{gap}</span>
                              ))
                            ) : (
                              <span style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                                No immediate skill gaps flagged from recent activity.
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {insightsEnv.aiInsights && (
                        <div className="ai-split-section">
                          <strong style={{ fontSize: '0.92rem' }}>{insightsEnv.aiInsights.headline}</strong>
                          <p style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.55 }}>
                            {insightsEnv.aiInsights.strongestSkillsNarrative}
                          </p>
                          {(insightsEnv.aiInsights.recommendedNextSteps || []).length > 0 && (
                            <ul className="ai-evidence-list">
                              {insightsEnv.aiInsights.recommendedNextSteps.map((step, i) => (
                                <li key={`ns-${i}`}>{step}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCoachView('courses')}>
                          Recommend Courses
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setCoachView('roadmap')}>
                          Create Learning Roadmap
                        </button>
                      </div>

                      <AiEvidencePanel
                        collapsible
                        title="View supporting details"
                        evidence={insightsEnv.verifiedData.evidence}
                      />
                    </div>
                  )}
                </section>
              )}

              {/* VIEW 2: ON-DEMAND COURSE RECOMMENDATIONS */}
              {coachView === 'courses' && caps.careerCoach && (
                <section className="ai-card">
                  <div className="ai-header-bar" style={{ alignItems: 'center' }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>Course Recommendations</h2>
                      <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                        Generate targeted SpaceOne and external course recommendations tailored to your learning goal.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleGenerateRecommendations} style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      className="form-input"
                      style={{ flex: '1 1 260px' }}
                      placeholder="Optional learning goal (e.g. Spring Boot, React, Dynamic Programming)"
                      value={recsGoal}
                      onChange={(e) => setRecsGoal(e.target.value)}
                    />
                    <button type="submit" className="btn btn-primary btn-sm" disabled={recsBusy}>
                      {recsBusy ? (
                        <span>Finding Courses...</span>
                      ) : savedRecs ? (
                        <>
                          <RefreshCw size={13} />
                          <span>Refresh Recommendations</span>
                        </>
                      ) : (
                        <span>Recommend Courses</span>
                      )}
                    </button>
                  </form>

                  {recsErr && <div className="alert-error">{recsErr}</div>}

                  {!savedRecs && !recsBusy && !recsErr && (
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                      Click <strong>Recommend Courses</strong> to generate recommendations. Nothing is fetched until you ask.
                    </p>
                  )}

                  {savedRecs && (savedRecs.recommendations || []).length > 0 && (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          {[
                            { key: 'ALL', label: 'All Sources' },
                            { key: 'SPACEONE', label: 'SpaceOne' },
                            { key: 'EXTERNAL', label: 'External' }
                          ].map((flt) => (
                            <button
                              key={flt.key}
                              type="button"
                              className={`ai-tab-pill ${recsSourceFilter === flt.key ? 'active' : ''}`}
                              style={{ padding: '0.32rem 0.7rem', fontSize: '0.78rem' }}
                              onClick={() => setRecsSourceFilter(flt.key)}
                            >
                              {flt.label}
                            </button>
                          ))}
                        </div>
                        {savedRecs.goal && (
                          <span style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
                            Focus: {savedRecs.goal}
                          </span>
                        )}
                      </div>

                      {savedRecs.overview && (
                        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                          {savedRecs.overview}
                        </p>
                      )}

                      {recsMeta && recsMeta.status !== 'OK' && recsMeta.notice && (
                        <div className="ai-banner-strip">{recsMeta.notice}</div>
                      )}

                      <div className="ai-course-list">
                        {filteredRecommendations.map((item) => {
                          const isInternal = item.sourceType === 'SPACEONE';
                          return (
                            <div key={item.id} className="ai-course-item">
                              <div className="ai-course-main">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                                  <strong style={{ fontSize: '0.94rem' }}>{item.title}</strong>
                                  <span className={isInternal ? 'ai-badge-verified' : 'ai-badge-muted'}>
                                    {item.platform || (isInternal ? 'SpaceOne' : 'External')}
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
                                  {[item.topic, item.level, item.duration].filter(Boolean).join(' • ')}
                                </div>
                                {item.reason && (
                                  <p style={{ margin: '0.15rem 0 0', fontSize: '0.84rem', lineHeight: 1.45 }}>
                                    {item.reason}
                                  </p>
                                )}
                              </div>
                              <div>
                                {isInternal ? (
                                  <Link to={item.url} className="btn btn-primary btn-sm">
                                    View Course
                                  </Link>
                                ) : (
                                  <a
                                    href={item.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn btn-secondary btn-sm"
                                  >
                                    <span>Visit Course</span>
                                    <ExternalLink size={13} />
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </section>
              )}

              {/* VIEW 3: USER-CONTROLLED ANY-TOPIC LEARNING ROADMAP */}
              {coachView === 'roadmap' && caps.careerCoach && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <form className="ai-card" onSubmit={handleCreateRoadmap}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>Create Your Learning Roadmap</h2>
                      <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                        Tell SpaceOne what you want to learn, and AI will create a personalized learning plan.
                      </p>
                    </div>

                    <div>
                      <label htmlFor="roadmap-topic-input" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.3rem' }}>
                        What do you want to learn?
                      </label>
                      <input
                        id="roadmap-topic-input"
                        className="form-input"
                        placeholder="e.g. Spring Boot, Dynamic Programming, React or Machine Learning"
                        value={roadmapTopic}
                        onChange={(e) => setRoadmapTopic(e.target.value)}
                        required
                        minLength={2}
                      />
                    </div>

                    <div className="ai-grid-3">
                      <div>
                        <label htmlFor="roadmap-proficiency" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                          Current proficiency
                        </label>
                        <select
                          id="roadmap-proficiency"
                          className="form-input"
                          value={roadmapProficiency}
                          onChange={(e) => setRoadmapProficiency(e.target.value)}
                        >
                          <option value="BEGINNER">Beginner</option>
                          <option value="INTERMEDIATE">Intermediate</option>
                          <option value="ADVANCED">Advanced</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="roadmap-duration" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                          Target duration (weeks)
                        </label>
                        <input
                          id="roadmap-duration"
                          type="number"
                          min={2}
                          max={12}
                          className="form-input"
                          value={roadmapWeeks}
                          onChange={(e) => setRoadmapWeeks(e.target.value)}
                        />
                      </div>
                      <div>
                        <label htmlFor="roadmap-time" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                          Study time per week (optional)
                        </label>
                        <input
                          id="roadmap-time"
                          className="form-input"
                          placeholder="e.g. 6 hrs/week"
                          value={roadmapStudyTime}
                          onChange={(e) => setRoadmapStudyTime(e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="roadmap-objective" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                        Learning objective (optional)
                      </label>
                      <input
                        id="roadmap-objective"
                        className="form-input"
                        placeholder="e.g. Build REST APIs with PostgreSQL for backend internships"
                        value={roadmapObjective}
                        onChange={(e) => setRoadmapObjective(e.target.value)}
                      />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="submit" className="btn btn-primary btn-sm" disabled={roadmapBusy}>
                        {roadmapBusy ? 'Generating Roadmap...' : 'Generate Roadmap'}
                      </button>
                    </div>
                    {roadmapErr && <div className="alert-error">{roadmapErr}</div>}
                  </form>

                  {roadmaps.length > 0 && activeRoadmap && (
                    <section className="ai-card">
                      {roadmaps.length > 1 && (
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                            Saved Roadmaps:
                          </span>
                          {roadmaps.map((rm) => (
                            <button
                              key={rm._id}
                              type="button"
                              className={`ai-tab-pill ${activeRoadmap._id === rm._id ? 'active' : ''}`}
                              style={{ padding: '0.3rem 0.7rem', fontSize: '0.78rem' }}
                              onClick={() => setSelectedRoadmapId(rm._id)}
                            >
                              {rm.topic || rm.goal}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="ai-header-bar" style={{ alignItems: 'center' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                              {activeRoadmap.topic || activeRoadmap.goal}
                            </h3>
                            {activeRoadmap.proficiency && (
                              <span className="ai-badge-muted">{activeRoadmap.proficiency}</span>
                            )}
                          </div>
                          <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                            {activeRoadmap.summary} • {activeRoadmap.progressPercent || 0}% complete
                          </p>
                        </div>

                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={regenBusy}
                            onClick={() => handleRegenerateRoadmap(activeRoadmap._id)}
                          >
                            <RefreshCw size={13} />
                            <span>{regenBusy ? 'Regenerating...' : 'Regenerate'}</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleArchiveRoadmap(activeRoadmap._id)}
                          >
                            <Trash2 size={13} />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>

                      <div className="ai-progress-track">
                        <div className="ai-progress-fill" style={{ width: `${activeRoadmap.progressPercent || 0}%` }} />
                      </div>

                      {activeRoadmap.nextRecommendedMilestone && (
                        <div className="ai-next-step">
                          <div>
                            <strong style={{ fontSize: '0.8rem', color: 'var(--color-primary)' }}>Next recommended step: </strong>
                            <span>{activeRoadmap.nextRecommendedMilestone.title}</span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() =>
                              handleToggleMilestone(
                                activeRoadmap._id,
                                activeRoadmap.nextRecommendedMilestone.id,
                                true
                              )
                            }
                          >
                            Mark Complete
                          </button>
                        </div>
                      )}

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {(activeRoadmap.milestones || []).map((m) => (
                          <div
                            key={m.id}
                            className={`ai-milestone-card ${m.completed ? 'completed' : ''}`}
                          >
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem' }}>
                              <input
                                type="checkbox"
                                checked={Boolean(m.completed)}
                                onChange={(e) => handleToggleMilestone(activeRoadmap._id, m.id, e.target.checked)}
                              />
                              <span>{m.title}</span>
                              {m.completed && <CheckCircle2 size={14} style={{ color: '#10b981' }} />}
                            </label>

                            {Array.isArray(m.topics) && m.topics.length > 0 && (
                              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                {m.topics.map((tp, ti) => (
                                  <span key={`tp-${ti}`} className="ai-badge-muted">{tp}</span>
                                ))}
                              </div>
                            )}

                            {Array.isArray(m.objectives) && m.objectives.length > 0 && (
                              <ul className="ai-evidence-list">
                                {m.objectives.map((obj, oi) => (
                                  <li key={`obj-${oi}`}>{obj}</li>
                                ))}
                              </ul>
                            )}

                            {Array.isArray(m.codingTasks) && m.codingTasks.length > 0 && (
                              <div style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                                <strong>Practice:</strong> {m.codingTasks.join(' • ')}
                              </div>
                            )}

                            {m.projectIdea && (
                              <div style={{ fontSize: '0.82rem' }}>
                                <strong>Mini-project:</strong> {m.projectIdea}
                              </div>
                            )}

                            {m.expectedOutcome && (
                              <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                                <strong>Outcome:</strong> {m.expectedOutcome}
                              </div>
                            )}

                            {Array.isArray(m.resources) && m.resources.length > 0 && (
                              <details className="ai-details">
                                <summary className="ai-details-summary">
                                  Recommended learning resources ({m.resources.length})
                                </summary>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.45rem' }}>
                                  {m.resources.map((res, ri) => (
                                    <div key={`res-${ri}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.82rem' }}>
                                      <span>
                                        <strong>{res.title}</strong>{' '}
                                        <span className="ai-badge-muted">{res.platform || res.sourceType}</span>
                                      </span>
                                      {res.sourceType === 'SPACEONE' ? (
                                        <Link to={res.url} className="btn btn-outline btn-sm">
                                          View Course
                                        </Link>
                                      ) : (
                                        <a
                                          href={res.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="btn btn-outline btn-sm"
                                        >
                                          <span>Visit Resource</span>
                                          <ExternalLink size={12} />
                                        </a>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </details>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}

              {/* VIEW 4: SIMPLIFIED ASK AI CHAT */}
              {coachView === 'chat' && caps.studyAssistant && (
                <section className="ai-card ai-chat-shell">
                  <div className="ai-header-bar" style={{ alignItems: 'center' }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>Ask AI</h2>
                      <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                        Step-by-step explanations, concept clarifications, and practice questions. Disabled during active exams.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                      {conversations.length > 0 && (
                        <select
                          aria-label="Recent conversations"
                          className="form-input"
                          style={{ maxWidth: 190, fontSize: '0.8rem' }}
                          value={studyConvId}
                          onChange={(e) => handleLoadConversation(e.target.value)}
                        >
                          <option value="">Recent conversations...</option>
                          {conversations.map((c) => (
                            <option key={c._id} value={c._id}>{c.title}</option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setStudyConvId('');
                          setChatMessages([]);
                          setStudyErr('');
                        }}
                      >
                        New Conversation
                      </button>
                    </div>
                  </div>

                  {chatMessages.length === 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', padding: '0.4rem 0' }}>
                      <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                        Try asking one of these to get started:
                      </span>
                      <div className="ai-chat-suggestions">
                        {CHAT_SUGGESTIONS.map((s) => (
                          <button
                            key={s}
                            type="button"
                            className="ai-suggestion-chip"
                            onClick={() => sendChatMessage(s)}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="ai-chat-thread">
                      {chatMessages.map((msg, idx) => (
                        <div key={`msg-${idx}`} className={`ai-chat-msg ${msg.role}`}>
                          {msg.role === 'user' ? (
                            <span>{msg.content}</span>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                              <FormattedAiText text={msg.content} />
                              {Array.isArray(msg.takeaways) && msg.takeaways.length > 0 && (
                                <div>
                                  <strong style={{ fontSize: '0.8rem' }}>Key takeaways</strong>
                                  <ul style={{ margin: '0.25rem 0 0', paddingLeft: '1.15rem' }}>
                                    {msg.takeaways.map((t, i) => (
                                      <li key={`tk-${i}`}>{t}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {Array.isArray(msg.practice) && msg.practice.length > 0 && (
                                <details className="ai-details">
                                  <summary className="ai-details-summary">Practice questions ({msg.practice.length})</summary>
                                  <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.15rem' }}>
                                    {msg.practice.map((p, i) => (
                                      <li key={`pq-${i}`}>{p}</li>
                                    ))}
                                  </ul>
                                </details>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                      {studyBusy && (
                        <div className="ai-chat-msg assistant" style={{ color: 'var(--color-text-secondary)' }}>
                          Writing response...
                        </div>
                      )}
                    </div>
                  )}

                  {studyErr && (
                    <div className="alert-error" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                      <span>{studyErr}</span>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStudyErr('')}>
                        Dismiss
                      </button>
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      sendChatMessage(studyQuestion);
                    }}
                    style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', borderTop: '1px solid var(--color-border)', paddingTop: '0.75rem' }}
                  >
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                      <select
                        aria-label="Course context"
                        className="form-input"
                        style={{ maxWidth: 240, fontSize: '0.82rem' }}
                        value={studyCourseId}
                        onChange={(e) => setStudyCourseId(e.target.value)}
                      >
                        <option value="">General Computer Science</option>
                        {studyCourses.map((c) => (
                          <option key={c._id} value={c._id}>{c.title}</option>
                        ))}
                      </select>
                      <input
                        className="form-input"
                        style={{ flex: '1 1 260px' }}
                        placeholder="Ask a question..."
                        value={studyQuestion}
                        onChange={(e) => setStudyQuestion(e.target.value)}
                        required
                        minLength={3}
                      />
                      <button type="submit" className="btn btn-primary btn-sm" disabled={studyBusy}>
                        <Send size={14} />
                        <span>Send</span>
                      </button>
                    </div>
                  </form>
                </section>
              )}
            </div>
          )}

          {/* TEACHER STUDIO (On-demand) */}
          {activeRoleTab === 'teacher' && caps.teacherAssistant && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <section className="ai-card">
                <div className="ai-header-bar" style={{ alignItems: 'center' }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.04rem' }}>Cohort Student Performance Insights</h2>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                      Aggregated over your authorized courses &amp; institutions.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={perfBusy}
                    onClick={handleLoadTeacherPerformance}
                  >
                    {perfBusy ? 'Analyzing...' : 'Analyze Student Performance'}
                  </button>
                </div>
                {perfErr && <div className="alert-error">{perfErr}</div>}
                {perfEnv?.verifiedData && (
                  <>
                    <div className="ai-grid-3">
                      <div className="ai-milestone-card">
                        <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>Authorized Courses</span>
                        <strong>{perfEnv.verifiedData.courseCount}</strong>
                      </div>
                      <div className="ai-milestone-card">
                        <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>Avg Progress</span>
                        <strong>{perfEnv.verifiedData.metrics.averageCourseProgressPercent}%</strong>
                      </div>
                      <div className="ai-milestone-card">
                        <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>Exam Pass Rate</span>
                        <strong>{perfEnv.verifiedData.metrics.examPassRatePercent}%</strong>
                      </div>
                    </div>
                    {perfEnv.aiInsights?.executiveSummary && (
                      <p style={{ margin: 0, fontSize: '0.86rem' }}>{perfEnv.aiInsights.executiveSummary}</p>
                    )}
                    <AiEvidencePanel
                      collapsible
                      title="Students flagged for early support"
                      evidence={(perfEnv.verifiedData.studentsNeedingSupport || []).map(
                        (s) => `${s.name}: ${s.reasons.join(', ')}`
                      )}
                    />
                  </>
                )}
              </section>

              <form className="ai-card" onSubmit={handleGenerateAssessment}>
                <h2 style={{ margin: 0, fontSize: '1.04rem' }}>AI Draft Assessment Generator</h2>
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                  Generated questions remain strictly in <strong>DRAFT</strong> state for teacher review before publishing.
                </p>
                <div className="ai-grid-3">
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Subject</label>
                    <input className="form-input" value={teacherSubject} onChange={(e) => setTeacherSubject(e.target.value)} required />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Topic</label>
                    <input className="form-input" value={teacherTopic} onChange={(e) => setTeacherTopic(e.target.value)} required />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Difficulty &amp; Count</label>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <select className="form-input" value={teacherDiff} onChange={(e) => setTeacherDiff(e.target.value)}>
                        <option value="EASY">Easy</option>
                        <option value="MEDIUM">Medium</option>
                        <option value="HARD">Hard</option>
                      </select>
                      <input type="number" min={1} max={10} className="form-input" style={{ width: 70 }} value={teacherCount} onChange={(e) => setTeacherCount(e.target.value)} />
                    </div>
                  </div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem' }}>
                  <input type="checkbox" checked={saveAsDraft} onChange={(e) => setSaveAsDraft(e.target.checked)} />
                  <span>Also save into Question Bank &amp; Exam as <strong>DRAFT</strong></span>
                </label>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={assessmentBusy}>
                    {assessmentBusy ? 'Generating Draft...' : 'Generate Draft Questions'}
                  </button>
                </div>
              </form>

              {(assessmentEnv || assessmentErr) && (
                <AiOutputCard
                  title="Generated Draft Questions"
                  feature="TEACHER_ASSESSMENT_GEN"
                  error={assessmentErr}
                  envelope={assessmentEnv}
                  showTechnical
                >
                  {assessmentEnv?.verifiedData && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span className="ai-badge-muted">Status: {assessmentEnv.verifiedData.status.toUpperCase()}</span>
                        {assessmentEnv.verifiedData.persistedDraft?.examId && (
                          <span className="ai-badge-verified">
                            Saved Draft Exam Created
                          </span>
                        )}
                      </div>
                      {(assessmentEnv.verifiedData.questions || []).map((q, idx) => (
                        <div key={`dq-${idx}`} className="ai-milestone-card">
                          <strong>Q{idx + 1} ({q.type} • {q.marks} pts): {q.text}</strong>
                          {q.rubric && <span style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>Rubric: {q.rubric}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </AiOutputCard>
              )}
            </div>
          )}

          {/* INSTITUTION INSIGHTS */}
          {activeRoleTab === 'institution' && caps.institutionInsights && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="ai-card">
                <h2 style={{ margin: 0, fontSize: '1.04rem' }}>Institution Academic &amp; Placement Intelligence</h2>
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <select className="form-input" style={{ maxWidth: 320 }} value={selectedInstId} onChange={(e) => setSelectedInstId(e.target.value)}>
                    <option value="">Select authorized institution...</option>
                    {adminInsts.map((inst) => (
                      <option key={inst.id} value={inst.id}>{inst.name}</option>
                    ))}
                  </select>
                  <button type="button" className="btn btn-primary btn-sm" disabled={!selectedInstId || instBusy} onClick={handleLoadInstInsights}>
                    {instBusy ? 'Analyzing...' : 'Load Cohort Insights'}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={!selectedInstId || reportBusy} onClick={handleGenerateInstReport}>
                    {reportBusy ? 'Generating Report...' : 'Generate Executive Report'}
                  </button>
                </div>
              </div>

              {(instEnv || instErr) && (
                <AiOutputCard
                  title="Cohort Skill & Readiness Overview"
                  feature="INSTITUTION_INSIGHTS"
                  loading={instBusy}
                  error={instErr}
                  envelope={instEnv}
                  showTechnical
                >
                  {instEnv?.verifiedData && (
                    <>
                      <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                        {instEnv.verifiedData.privacyNotice}
                      </p>
                      <div className="ai-grid-3">
                        <div className="ai-milestone-card">
                          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>Active Students</span>
                          <strong>{instEnv.verifiedData.studentCount}</strong>
                        </div>
                        <div className="ai-milestone-card">
                          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>Coding Acceptance Rate</span>
                          <strong>{instEnv.verifiedData.aggregates?.codingAcceptanceRatePercent}%</strong>
                        </div>
                        <div className="ai-milestone-card">
                          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>Avg Course Completion</span>
                          <strong>{instEnv.verifiedData.aggregates?.averageCourseCompletionPercent}%</strong>
                        </div>
                      </div>
                      {reportEnv?.aiInsights?.executiveOverview && (
                        <div className="ai-split-section">
                          <strong>Executive Narrative Report</strong>
                          <p style={{ margin: 0, fontSize: '0.86rem' }}>{reportEnv.aiInsights.executiveOverview}</p>
                        </div>
                      )}
                    </>
                  )}
                </AiOutputCard>
              )}
            </div>
          )}

          {/* HACKATHON & COMMUNITY */}
          {activeRoleTab === 'community' && caps.communityAssistant && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <form className="ai-card" onSubmit={handleHackathonSubmit}>
                <h2 style={{ margin: 0, fontSize: '1.04rem' }}>Hackathon Project &amp; Skill Gap Planner</h2>
                <div className="ai-grid-2">
                  <input className="form-input" placeholder="Hackathon theme (e.g. FinTech, Climate, Campus AI)" value={hackTheme} onChange={(e) => setHackTheme(e.target.value)} />
                  <input className="form-input" placeholder="Teammates skills (comma-separated: React, Python)" value={hackTeamSkills} onChange={(e) => setHackTeamSkills(e.target.value)} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={hackBusy}>
                    {hackBusy ? 'Planning...' : 'Suggest Project Ideas'}
                  </button>
                </div>
              </form>

              {(hackEnv || hackErr) && (
                <AiOutputCard title="Hackathon Ideas" feature="COMMUNITY_HACKATHON" error={hackErr} envelope={hackEnv}>
                  {hackEnv?.verifiedData && (
                    <>
                      <AiEvidencePanel
                        collapsible
                        title="Suggested team role gaps"
                        evidence={hackEnv.verifiedData.deterministicSkillGapHints?.map((g) => `Consider covering role: ${g}`)}
                      />
                      {hackEnv.aiInsights?.ideas?.length > 0 && (
                        <div className="ai-grid-2">
                          {hackEnv.aiInsights.ideas.map((idea, idx) => (
                            <div key={`idea-${idx}`} className="ai-milestone-card">
                              <strong>{idea.title}</strong>
                              <p style={{ margin: 0, fontSize: '0.82rem' }}>{idea.problemStatement}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </AiOutputCard>
              )}

              {caps.moderationTriage && (
                <form className="ai-card" onSubmit={handleModerationCheck}>
                  <h2 style={{ margin: 0, fontSize: '1.04rem' }}>Advisory Moderation Triage</h2>
                  <textarea rows={2} className="form-input" placeholder="Paste reported post or comment text..." value={modText} onChange={(e) => setModText(e.target.value)} />
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="submit" className="btn btn-secondary btn-sm" disabled={modBusy}>
                      {modBusy ? 'Evaluating...' : 'Run Advisory Check'}
                    </button>
                  </div>
                  {modEnv?.aiInsights && (
                    <p style={{ margin: 0, fontSize: '0.84rem' }}>
                      <strong>{modEnv.aiInsights.riskLevel}</strong> — {modEnv.aiInsights.rationale} (Recommended: {modEnv.aiInsights.recommendedModeratorAction})
                    </p>
                  )}
                </form>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default SpaceOneIntelligencePage;
