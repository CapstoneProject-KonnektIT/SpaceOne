import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, CheckCircle2, ClipboardCheck, Plus, Save, Send } from 'lucide-react';
import { learningAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import LoadingState from '../../components/ui/LoadingState';
import StatusBadge from '../../components/ui/StatusBadge';

const DEFAULT_OPTIONS = [
  { id: 'A', text: '' },
  { id: 'B', text: '' },
  { id: 'C', text: '' },
  { id: 'D', text: '' }
];

const ExamBuilderPage = () => {
  const { examId: routeExamId } = useParams();
  const { activeInstitutionId } = useAuth();
  const [activeTab, setActiveTab] = useState('exams');

  const [banks, setBanks] = useState([]);
  const [selectedBankId, setSelectedBankId] = useState('');
  const [questionsByBank, setQuestionsByBank] = useState({});
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Bank creation form
  const [bankForm, setBankForm] = useState({ title: '', subject: '', description: '' });
  const [creatingBank, setCreatingBank] = useState(false);

  // Question creation form
  const [qForm, setQForm] = useState({
    type: 'MCQ',
    text: '',
    options: DEFAULT_OPTIONS,
    correctAnswer: 'A',
    marks: 2,
    difficulty: 'MEDIUM',
    tagsText: '',
    explanation: ''
  });
  const [addingQuestion, setAddingQuestion] = useState(false);

  // Exam form
  const [editingExamId, setEditingExamId] = useState(routeExamId || '');
  const [examForm, setExamForm] = useState({
    title: '',
    description: '',
    durationMinutes: 30,
    attemptsAllowed: 1,
    passingPercentage: 50,
    scope: activeInstitutionId ? 'institution' : 'global',
    sectionTitle: 'Core Assessment',
    selectedQuestionIds: []
  });
  const [savingExam, setSavingExam] = useState(false);

  const loadStudioData = useCallback(async () => {
    try {
      const [bankRes, draftRes, pubRes] = await Promise.all([
        learningAPI.listQuestionBanks().catch(() => ({ data: [] })),
        learningAPI.listExams({ status: 'draft' }).catch(() => ({ data: [] })),
        learningAPI.listExams({ status: 'published' }).catch(() => ({ data: [] }))
      ]);
      const bankList = Array.isArray(bankRes?.data) ? bankRes.data : [];
      setBanks(bankList);
      if (bankList[0]?._id) {
        setSelectedBankId((prev) => prev || bankList[0]._id);
      }

      const combinedExams = [
        ...(Array.isArray(draftRes?.data) ? draftRes.data : []),
        ...(Array.isArray(pubRes?.data) ? pubRes.data : [])
      ];
      setExams(combinedExams);
    } catch (err) {
      setError(err.message || 'Unable to load exam studio.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBankQuestions = useCallback(async (bankId) => {
    if (!bankId) return;
    try {
      const res = await learningAPI.listQuestions(bankId);
      const list = Array.isArray(res?.data) ? res.data : [];
      setQuestionsByBank((prev) => ({ ...prev, [bankId]: list }));
    } catch (err) {
      setError(err.message || 'Unable to load bank questions.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadStudioData();
    });
    return () => {
      active = false;
    };
  }, [loadStudioData]);

  useEffect(() => {
    if (!selectedBankId) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadBankQuestions(selectedBankId);
    });
    return () => {
      active = false;
    };
  }, [selectedBankId, loadBankQuestions]);

  useEffect(() => {
    if (!routeExamId) return undefined;
    let active = true;
    learningAPI
      .getExam(routeExamId)
      .then((res) => {
        if (!active || !res?.data) return;
        const ex = res.data;
        const firstSection = ex.sections?.[0];
        const refIds = (firstSection?.questionRefs || []).map((q) =>
          typeof q === 'object' ? q._id : q
        );
        setEditingExamId(ex._id);
        setExamForm({
          title: ex.title || '',
          description: ex.description || '',
          durationMinutes: ex.durationMinutes || 30,
          attemptsAllowed: ex.attemptsAllowed || 1,
          passingPercentage: ex.passingPercentage ?? 50,
          scope: ex.scope || 'global',
          sectionTitle: firstSection?.title || 'Core Assessment',
          selectedQuestionIds: refIds
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [routeExamId]);

  const handleCreateBank = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setCreatingBank(true);
    try {
      const res = await learningAPI.createQuestionBank({
        title: bankForm.title.trim(),
        subject: bankForm.subject.trim(),
        description: bankForm.description.trim(),
        institutionId: activeInstitutionId || undefined
      });
      setBankForm({ title: '', subject: '', description: '' });
      setNotice('Question bank created.');
      await loadStudioData();
      if (res?.data?._id) setSelectedBankId(res.data._id);
    } catch (err) {
      setError(err.message || 'Unable to create question bank.');
    } finally {
      setCreatingBank(false);
    }
  };

  const handleAddQuestion = async (e) => {
    e.preventDefault();
    if (!selectedBankId) {
      setError('Select or create a question bank first.');
      return;
    }
    setError('');
    setNotice('');
    setAddingQuestion(true);
    try {
      const cleanOptions =
        qForm.type === 'MCQ'
          ? qForm.options.filter((o) => o.text.trim().length > 0)
          : qForm.type === 'TRUE_FALSE'
            ? [
                { id: 'TRUE', text: 'True' },
                { id: 'FALSE', text: 'False' }
              ]
            : [];
      await learningAPI.addQuestion(selectedBankId, {
        type: qForm.type,
        text: qForm.text.trim(),
        options: cleanOptions,
        correctAnswer: qForm.correctAnswer.trim(),
        marks: Number(qForm.marks) || 1,
        difficulty: qForm.difficulty,
        tags: qForm.tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        explanation: qForm.explanation.trim()
      });
      setQForm({
        type: 'MCQ',
        text: '',
        options: DEFAULT_OPTIONS,
        correctAnswer: 'A',
        marks: 2,
        difficulty: 'MEDIUM',
        tagsText: '',
        explanation: ''
      });
      setNotice('Question added to bank.');
      await loadBankQuestions(selectedBankId);
    } catch (err) {
      setError(err.message || 'Unable to add question.');
    } finally {
      setAddingQuestion(false);
    }
  };

  const toggleQuestionInExam = (qId) => {
    setExamForm((prev) => {
      const exists = prev.selectedQuestionIds.includes(qId);
      return {
        ...prev,
        selectedQuestionIds: exists
          ? prev.selectedQuestionIds.filter((id) => id !== qId)
          : [...prev.selectedQuestionIds, qId]
      };
    });
  };

  const startEditExam = (ex) => {
    const firstSection = ex.sections?.[0];
    const refs = (firstSection?.questionRefs || []).map((q) =>
      typeof q === 'object' ? String(q._id) : String(q)
    );
    setEditingExamId(ex._id);
    setExamForm({
      title: ex.title || '',
      description: ex.description || '',
      durationMinutes: ex.durationMinutes || 30,
      attemptsAllowed: ex.attemptsAllowed || 1,
      passingPercentage: ex.passingPercentage ?? 50,
      scope: ex.scope || 'global',
      sectionTitle: firstSection?.title || 'Core Assessment',
      selectedQuestionIds: refs
    });
    setNotice('');
    setError('');
  };

  const handleSaveExam = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSavingExam(true);
    try {
      const bankQuestions = Object.values(questionsByBank).flat();
      const totalMarks = examForm.selectedQuestionIds.reduce((sum, id) => {
        const match = bankQuestions.find((q) => String(q._id) === String(id));
        return sum + (match?.marks || 1);
      }, 0);

      const sections =
        examForm.selectedQuestionIds.length > 0
          ? [
              {
                title: examForm.sectionTitle.trim() || 'Core Assessment',
                questionRefs: examForm.selectedQuestionIds,
                marks: totalMarks
              }
            ]
          : [];

      const payload = {
        title: examForm.title.trim(),
        description: examForm.description.trim(),
        durationMinutes: Number(examForm.durationMinutes) || 30,
        attemptsAllowed: Number(examForm.attemptsAllowed) || 1,
        passingPercentage: Number(examForm.passingPercentage) || 50,
        sections
      };

      if (editingExamId) {
        await learningAPI.updateExam(editingExamId, payload);
        setNotice('Exam updated.');
      } else {
        const res = await learningAPI.createExam({
          ...payload,
          scope: examForm.scope,
          institutionId: examForm.scope === 'institution' ? activeInstitutionId || undefined : undefined
        });
        if (res?.data?._id) setEditingExamId(res.data._id);
        setNotice('Draft exam created.');
      }
      await loadStudioData();
    } catch (err) {
      setError(err.message || 'Unable to save exam.');
    } finally {
      setSavingExam(false);
    }
  };

  const handlePublishExam = async (idToPublish) => {
    setError('');
    setNotice('');
    try {
      const res = await learningAPI.publishExam(idToPublish);
      const count = res?.data?.notificationSummary?.createdCount ?? 0;
      setNotice(`Exam published and ${count} learner notification(s) dispatched.`);
      await loadStudioData();
    } catch (err) {
      setError(err.message || 'Unable to publish exam.');
    }
  };

  if (loading) {
    return <LoadingState label="Loading Exam Studio & Question Banks..." />;
  }

  const activeBankQuestions = questionsByBank[selectedBankId] || [];

  return (
    <div className="courses-page-container" style={{ maxWidth: 1080, margin: '0 auto', display: 'grid', gap: '1.1rem' }}>
      <header className="card" style={{ padding: '1.15rem 1.35rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}>
        <div>
          <Link to="/exams" style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', marginBottom: '0.3rem' }}>
            <ArrowLeft size={14} />
            <span>Back to Assessments</span>
          </Link>
          <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ClipboardCheck size={20} />
            <span>Exam Studio &amp; Question Banks</span>
          </h1>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            className={`btn btn-sm ${activeTab === 'exams' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('exams')}
          >
            <ClipboardCheck size={14} />
            <span>Exam Builder</span>
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activeTab === 'banks' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('banks')}
          >
            <BookOpen size={14} />
            <span>Question Banks ({banks.length})</span>
          </button>
        </div>
      </header>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      {activeTab === 'banks' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <form className="card" onSubmit={handleCreateBank} style={{ padding: '1.15rem 1.35rem', display: 'grid', gap: '0.75rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Create Question Bank</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
              <input
                type="text"
                className="form-input"
                placeholder="Bank title (e.g. Algorithms Midterm Bank)"
                value={bankForm.title}
                onChange={(e) => setBankForm((p) => ({ ...p, title: e.target.value }))}
                required
              />
              <input
                type="text"
                className="form-input"
                placeholder="Subject (e.g. Computer Science)"
                value={bankForm.subject}
                onChange={(e) => setBankForm((p) => ({ ...p, subject: e.target.value }))}
                required
              />
            </div>
            <div>
              <button type="submit" className="btn btn-primary btn-sm" disabled={creatingBank}>
                <Plus size={14} />
                <span>{creatingBank ? 'Creating...' : 'Create Question Bank'}</span>
              </button>
            </div>
          </form>

          <div className="card" style={{ padding: '1.15rem 1.35rem', display: 'grid', gap: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Manage Questions</h2>
              <select
                className="form-input"
                style={{ width: 'auto', minWidth: 220 }}
                value={selectedBankId}
                onChange={(e) => setSelectedBankId(e.target.value)}
                aria-label="Select question bank"
              >
                <option value="">Select bank...</option>
                {banks.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.title} ({b.subject})
                  </option>
                ))}
              </select>
            </div>

            {selectedBankId && (
              <>
                <form onSubmit={handleAddQuestion} style={{ display: 'grid', gap: '0.65rem', padding: '0.85rem', border: '1px solid var(--color-border)', borderRadius: 10 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem' }}>
                    <select
                      className="form-input"
                      value={qForm.type}
                      onChange={(e) =>
                        setQForm((p) => ({
                          ...p,
                          type: e.target.value,
                          correctAnswer: e.target.value === 'TRUE_FALSE' ? 'TRUE' : 'A'
                        }))
                      }
                    >
                      <option value="MCQ">Multiple Choice</option>
                      <option value="TRUE_FALSE">True / False</option>
                      <option value="SHORT_ANSWER">Short Answer</option>
                    </select>
                    <select
                      className="form-input"
                      value={qForm.difficulty}
                      onChange={(e) => setQForm((p) => ({ ...p, difficulty: e.target.value }))}
                    >
                      <option value="EASY">Easy</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HARD">Hard</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      className="form-input"
                      value={qForm.marks}
                      onChange={(e) => setQForm((p) => ({ ...p, marks: e.target.value }))}
                      placeholder="Marks"
                    />
                  </div>

                  <textarea
                    rows={2}
                    className="form-input"
                    placeholder="Question prompt..."
                    value={qForm.text}
                    onChange={(e) => setQForm((p) => ({ ...p, text: e.target.value }))}
                    required
                  />

                  {qForm.type === 'MCQ' && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem' }}>
                      {qForm.options.map((opt, idx) => (
                        <input
                          key={opt.id}
                          type="text"
                          className="form-input"
                          placeholder={`Option ${opt.id}`}
                          value={opt.text}
                          onChange={(e) =>
                            setQForm((p) => ({
                              ...p,
                              options: p.options.map((item, i) =>
                                i === idx ? { ...item, text: e.target.value } : item
                              )
                            }))
                          }
                        />
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.6rem' }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder={qForm.type === 'MCQ' ? 'Correct Option ID (A/B/C/D)' : 'Correct Answer'}
                      value={qForm.correctAnswer}
                      onChange={(e) => setQForm((p) => ({ ...p, correctAnswer: e.target.value }))}
                      required
                    />
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Tags (comma separated)"
                      value={qForm.tagsText}
                      onChange={(e) => setQForm((p) => ({ ...p, tagsText: e.target.value }))}
                    />
                  </div>

                  <div>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={addingQuestion}>
                      <Plus size={14} />
                      <span>{addingQuestion ? 'Adding...' : 'Add Question'}</span>
                    </button>
                  </div>
                </form>

                <div style={{ display: 'grid', gap: '0.5rem' }}>
                  {activeBankQuestions.map((q, idx) => (
                    <div
                      key={q._id}
                      style={{
                        padding: '0.7rem 0.9rem',
                        border: '1px solid var(--color-border)',
                        borderRadius: 8,
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        flexWrap: 'wrap'
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: '0.88rem' }}>
                          Q{idx + 1}. {q.text}
                        </strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '0.2rem' }}>
                          {q.type} • {q.difficulty} • {q.marks} mark(s) • Answer: {q.correctAnswer}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {activeTab === 'exams' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <form className="card" onSubmit={handleSaveExam} style={{ padding: '1.15rem 1.35rem', display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                {editingExamId ? 'Edit Exam' : 'Create New Exam'}
              </h2>
              {editingExamId && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setEditingExamId('');
                    setExamForm({
                      title: '',
                      description: '',
                      durationMinutes: 30,
                      attemptsAllowed: 1,
                      passingPercentage: 50,
                      scope: activeInstitutionId ? 'institution' : 'global',
                      sectionTitle: 'Core Assessment',
                      selectedQuestionIds: []
                    });
                  }}
                >
                  New Draft
                </button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
              <input
                type="text"
                className="form-input"
                placeholder="Exam title"
                value={examForm.title}
                onChange={(e) => setExamForm((p) => ({ ...p, title: e.target.value }))}
                required
              />
              <input
                type="number"
                min="1"
                className="form-input"
                placeholder="Duration (minutes)"
                value={examForm.durationMinutes}
                onChange={(e) => setExamForm((p) => ({ ...p, durationMinutes: e.target.value }))}
                required
              />
              <input
                type="number"
                min="1"
                className="form-input"
                placeholder="Attempts allowed"
                value={examForm.attemptsAllowed}
                onChange={(e) => setExamForm((p) => ({ ...p, attemptsAllowed: e.target.value }))}
                required
              />
              <input
                type="number"
                min="0"
                max="100"
                className="form-input"
                placeholder="Passing %"
                value={examForm.passingPercentage}
                onChange={(e) => setExamForm((p) => ({ ...p, passingPercentage: e.target.value }))}
                required
              />
            </div>

            <textarea
              rows={2}
              className="form-input"
              placeholder="Exam instructions & syllabus notes..."
              value={examForm.description}
              onChange={(e) => setExamForm((p) => ({ ...p, description: e.target.value }))}
            />

            {banks.length > 0 && (
              <div style={{ padding: '0.75rem', border: '1px solid var(--color-border)', borderRadius: 8, display: 'grid', gap: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <strong style={{ fontSize: '0.86rem' }}>
                    Attach Questions ({examForm.selectedQuestionIds.length} selected)
                  </strong>
                  <select
                    className="form-input"
                    style={{ width: 'auto' }}
                    value={selectedBankId}
                    onChange={(e) => setSelectedBankId(e.target.value)}
                  >
                    {banks.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                </div>

                {activeBankQuestions.map((q) => (
                  <label key={q._id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={examForm.selectedQuestionIds.includes(String(q._id))}
                      onChange={() => toggleQuestionInExam(String(q._id))}
                    />
                    <span>{q.text} ({q.marks}m • {q.difficulty})</span>
                  </label>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingExam}>
                <Save size={14} />
                <span>{savingExam ? 'Saving...' : editingExamId ? 'Update Exam' : 'Save Draft Exam'}</span>
              </button>
              {editingExamId && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handlePublishExam(editingExamId)}
                >
                  <Send size={14} />
                  <span>Publish &amp; Notify</span>
                </button>
              )}
            </div>
          </form>

          <section className="card" style={{ padding: '1.15rem 1.35rem', display: 'grid', gap: '0.65rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Managed Exams ({exams.length})</h2>
            {exams.map((ex) => (
              <div
                key={ex._id}
                style={{
                  padding: '0.75rem 0.9rem',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  flexWrap: 'wrap'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <strong>{ex.title}</strong>
                    <StatusBadge status={String(ex.status || 'draft').toUpperCase()} label={ex.status} />
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '0.15rem' }}>
                    {ex.durationMinutes} min • Pass {ex.passingPercentage}% • {ex.scope}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => startEditExam(ex)}>
                    Edit
                  </button>
                  {ex.status !== 'published' && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handlePublishExam(ex._id)}>
                      <CheckCircle2 size={13} />
                      <span>Publish</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
};

export default ExamBuilderPage;
