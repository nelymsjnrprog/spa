import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSearchParams } from 'react-router-dom';
import { Navbar, Container, Card } from '../ui/Layout';
import { quizService } from '../services/quizService';
import { submissionService } from '../services/submissionService';
import { questionService } from '../services/questionService';
import { adminService } from '../services/adminService';
import { QuizCatalogEntry, Submission } from '../core/types';
import { useAuth } from '../auth/AuthProvider';
import { APP_CONFIG } from '../core/config';

const StudentDashboard: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [quizzes, setQuizzes] = useState<QuizCatalogEntry[]>([]);
  const [history, setHistory] = useState<Submission[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [unreadQuizIds, setUnreadQuizIds] = useState<string[]>([]);
  const [newQuizNotice, setNewQuizNotice] = useState<QuizCatalogEntry | null>(null);
  const [syncAttempt, setSyncAttempt] = useState(0);
  const [finalizingIds, setFinalizingIds] = useState<Set<string>>(new Set());
  const [quizzesLoaded, setQuizzesLoaded] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const { profile } = useAuth();
  const previousPublishedIds = useRef<Set<string> | null>(null);
  const section = searchParams.get('section') || 'feed';
  const searchQuery = searchParams.get('q') || '';
  const firstName = profile?.displayName?.trim().split(/\s+/)[0] || 'Student';

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  };

  const completedCount = quizzesLoaded && historyLoaded ? quizzes.filter(q => history.some(h => h.quizId === q.id && h.status === 'completed')).length : 0;
  const totalCount = quizzesLoaded ? quizzes.length : 0;
  const notAttemptedCount = totalCount - completedCount;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!profile?.uid) return;
    const now = Date.now();
    previousPublishedIds.current = null;
    console.log("Dashboard Subscriptions starting for UID:", profile.uid);
    // 1. Subscribe to Quizzes
    const unsubscribeQuizzes = quizService.subscribeToStudentQuizCatalog((qDataRaw) => {
      console.log("Raw quizzes received:", qDataRaw.length);
      // We use the latest profile from the outer scope carefully
      if (!profile) return;
      
      const filtered = qDataRaw.filter(quiz => {
        if (!quiz.published) return false;
        // NOTE: We do NOT filter by quiz.status here.
        // A quiz with status 'completed' (ended by admin) still shows on the dashboard
        // but the attempt button will be disabled in the UI below.
        const studentInst = profile.institution;
        const studentLevel = profile.level;

        if (quiz.accessRestricted) return false;

        if (quiz.availableFrom && now < quiz.availableFrom) return false;
        if (quiz.availableUntil && now > quiz.availableUntil) return false;

        if (APP_CONFIG.appId?.includes('smartprep') || APP_CONFIG.name === 'SmartPrepAca') {
          if (quiz.institution && studentInst && studentInst !== 'Pending') {
            if (quiz.institution !== studentInst) return false;
          }
        }

        if (quiz.level && studentLevel) {
          if (quiz.level !== studentLevel) return false;
        }

        if (quiz.allowedPrograms && quiz.allowedPrograms.length > 0) {
          if (!profile.program || !quiz.allowedPrograms.includes(profile.program)) {
            return false;
          }
        }

        return true;
      });

      const currentIds = new Set(filtered.map(quiz => quiz.id));
      if (previousPublishedIds.current) {
        const newlyPublished = filtered.find(quiz => !previousPublishedIds.current?.has(quiz.id));
        if (newlyPublished) setNewQuizNotice(newlyPublished);
      }
      previousPublishedIds.current = currentIds;

      try {
        const readKey = `smartprep_quiz_read_${profile.uid}`;
        const unreadKey = `smartprep_quiz_unread_${profile.uid}`;
        const readIds = JSON.parse(localStorage.getItem(readKey) || '[]');
        const readSet = new Set(Array.isArray(readIds) ? readIds : []);
        const unreadIds = filtered.filter(quiz => !readSet.has(quiz.id)).map(quiz => quiz.id);
        localStorage.setItem(unreadKey, JSON.stringify(unreadIds));
        setUnreadQuizIds(unreadIds);
        window.dispatchEvent(new Event('smartprep-quiz-notifications'));
      } catch (storageError) {
        console.warn('Unable to sync quiz notifications:', storageError);
      }

      setQuizzes(filtered);
      setQuizzesLoaded(true);
    }, (err) => {
      console.error("Quiz sub error:", err);
      setError("Sync failed.");
      setQuizzesLoaded(true);
    });

    return () => {
      unsubscribeQuizzes();
    };
  }, [profile?.uid, syncAttempt]);

  useEffect(() => {
    if (!profile?.uid || !quizzesLoaded) return;

    const hasMembership = profile.membershipStatus === 'active' || profile.paid === true;
    const allowedQuizIds = hasMembership
      ? quizzes.map(quiz => quiz.id)
      : profile.freeQuizId && quizzes.some(quiz => quiz.id === profile.freeQuizId)
        ? [profile.freeQuizId]
        : [];

    setHistoryLoaded(false);
    const unsubscribe = submissionService.subscribeToStudentResults(
      profile.uid,
      allowedQuizIds,
      (results) => {
        setHistory(results);
        setHistoryLoaded(true);
      },
      (err) => {
        console.error("History sub error:", err);
        setHistoryLoaded(true);
      }
    );

    return unsubscribe;
  }, [profile?.uid, profile?.freeQuizId, profile?.membershipStatus, profile?.paid, quizzes, quizzesLoaded]);

  // Separate Heartbeat Effect to avoid loops
  useEffect(() => {
    if (!profile?.uid) return;

    adminService.updateHeartbeat(profile.uid);
    const heartbeatInterval = setInterval(() => {
      adminService.updateHeartbeat(profile.uid);
    }, 30000);

    return () => clearInterval(heartbeatInterval);
  }, [profile?.uid]);

  // Stable Fallback Timeout
  useEffect(() => {
    const fallbackTimeout = setTimeout(() => {
      if (!quizzesLoaded) {
        console.warn("Dashboard quiz loading timed out. Forcing state to loaded.");
        setQuizzesLoaded(true);
      }
      if (!historyLoaded) {
        console.warn("Dashboard history loading timed out. Forcing state to loaded.");
        setHistoryLoaded(true);
      }
    }, 8000);

    return () => clearTimeout(fallbackTimeout);
  }, [quizzesLoaded, historyLoaded]);

  // Handle auto-finalization separately when quiz/history lists change
  useEffect(() => {
    if (quizzes.length > 0 && history.length > 0) {
      autoFinalizeExpired(quizzes, history);
    }
  }, [quizzes, history]);

  // Decoupled loading states for better UX on mobile/slow networks
  // const loading = !quizzesLoaded || !historyLoaded;

  const fetchData = async () => {
    setQuizzesLoaded(false);
    setHistoryLoaded(false);
    setError(null);
    setSyncAttempt(attempt => attempt + 1);
  };

  const autoFinalizeExpired = async (qList: QuizCatalogEntry[], hList: Submission[]) => {
    const expiredActive = hList.filter(s => {
      if (s.status !== 'active') return false;
      const quiz = qList.find(q => q.id === s.quizId);
      if (!quiz) return false;
      const startedAt = s.startedAt || s.createdAt || 0;
      return (Date.now() - startedAt) > (quiz.timeLimit * 60 * 1000);
    });

    for (const sub of expiredActive) {
      if (finalizingIds.has(sub.id)) continue;

      setFinalizingIds(prev => {
        const next = new Set(prev);
        next.add(sub.id);
        return next;
      });

      try {
        const questions = await questionService.getQuestionsByQuiz(sub.quizId);
        const quiz = qList.find(q => q.id === sub.quizId);
        let score = 0;
        let correctCount = 0;
        questions.forEach(q => {
          if (sub.answers && sub.answers[q.id] === q.correctOptionIndex) {
            correctCount++;
            score += (q.mark !== undefined ? q.mark : (quiz?.defaultMarkPerQuestion || 1));
          }
        });
        await submissionService.finalSubmit(sub.id, score, false, correctCount, questions.length);
        setHistory(prev => prev.map(s => s.id === sub.id ? {
          ...s,
          status: 'completed' as any,
          score,
          correctCount,
          totalQuestions: questions.length,
          completedAt: Date.now()
        } : s));
      } catch (err) {
        console.error("Auto-finalization failed", err);
      } finally {
        setFinalizingIds(prev => {
          const next = new Set(prev);
          next.delete(sub.id);
          return next;
        });
      }
    }
  };

  const markQuizNotificationRead = (quizId: string) => {
    if (!profile?.uid) return;
    const readKey = `smartprep_quiz_read_${profile.uid}`;
    const unreadKey = `smartprep_quiz_unread_${profile.uid}`;
    const nextUnread = unreadQuizIds.filter(id => id !== quizId);
    const nextRead = new Set<string>();
    try {
      const storedReadIds = JSON.parse(localStorage.getItem(readKey) || '[]');
      if (Array.isArray(storedReadIds)) storedReadIds.forEach(id => nextRead.add(id));
      nextRead.add(quizId);
      localStorage.setItem(readKey, JSON.stringify([...nextRead]));
      localStorage.setItem(unreadKey, JSON.stringify(nextUnread));
    } catch (storageError) {
      console.warn('Unable to mark quiz notification as read:', storageError);
    }
    setUnreadQuizIds(nextUnread);
    window.dispatchEvent(new Event('smartprep-quiz-notifications'));
  };

  const visibleQuizzes = quizzes.filter(quiz => {
    const search = searchQuery.trim().toLowerCase();
    return !search || `${quiz.title} ${quiz.subjectTitle || ''}`.toLowerCase().includes(search);
  });

  const quizDestination = (quiz: QuizCatalogEntry) => {
    const hasMembership = profile?.membershipStatus === 'active' || profile?.paid === true;
    return !hasMembership && !!profile?.freeQuizId && profile.freeQuizId !== quiz.id
      ? '/student/payment-required'
      : `/student/quiz/${quiz.id}`;
  };

  const changeSection = (nextSection: string) => {
    setSearchParams(nextSection === 'feed' ? {} : { section: nextSection });
  };

  const renderQuizCards = (items: QuizCatalogEntry[]) => (
    <div className="flex flex-col gap-3">
      {items.map(quiz => {
        const submission = history.find(item => item.quizId === quiz.id);
        const isCompleted = submission?.status === 'completed';
        const isActive = submission?.status === 'active';
        const isExpired = isActive && submission && ((Date.now() - (submission.startedAt || submission.createdAt || 0)) > (quiz.timeLimit * 60 * 1000));
        const hasMembership = profile?.membershipStatus === 'active' || profile?.paid === true;
        const isPaymentLocked = !hasMembership && !!profile?.freeQuizId && profile.freeQuizId !== quiz.id;

        return (
          <Card key={quiz.id} className="p-3 flex items-center gap-4 hover:bg-slate-50/50 transition-all border-slate-100 shadow-none group">
            <div className="shrink-0 w-12 h-12 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-black group-hover:text-primary-600 group-hover:bg-white transition-all">
              <i className="fas fa-file-signature text-lg" aria-hidden="true"></i>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <h3 className="text-sm font-bold text-slate-900 truncate group-hover:text-primary-600 transition-colors">{quiz.title}</h3>
                {isCompleted && <span className="shrink-0 bg-emerald-500 text-white text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-widest">Completed</span>}
                {isActive && !isExpired && <span className="shrink-0 bg-amber-400 text-white text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-widest">Resume</span>}
              </div>
              <p className="text-[9px] font-black text-primary-600 uppercase tracking-widest mb-1.5 leading-none">{quiz.subjectTitle || 'Quiz'}</p>
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-bold text-slate-600 bg-slate-50 rounded-md px-2 py-0.5 border border-slate-100"><i className="far fa-clock mr-1.5 opacity-70" aria-hidden="true"></i>{quiz.timeLimit}m</span>
                <span className="text-[9px] font-bold text-slate-600 bg-slate-50 rounded-md px-2 py-0.5 border border-slate-100"><i className="fas fa-shapes mr-1.5 opacity-70" aria-hidden="true"></i>{quiz.totalQuestions} Qs</span>
              </div>
            </div>
            <div className="shrink-0">
              {isPaymentLocked ? (
                <Link to="/student/payment-required" aria-label="Unlock this quiz with membership" className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center hover:bg-amber-200 transition-all"><i className="fas fa-lock text-xs" aria-hidden="true"></i></Link>
              ) : isCompleted && submission ? (
                <Link to={`/student/results/${submission.id}`} aria-label="View quiz results" className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center hover:bg-slate-800 transition-all"><i className="fas fa-arrow-right text-xs" aria-hidden="true"></i></Link>
              ) : isExpired ? (
                <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-300 flex items-center justify-center" aria-label="Quiz attempt expired"><i className="fas fa-lock text-xs" aria-hidden="true"></i></span>
              ) : (
                <Link to={quizDestination(quiz)} aria-label={isActive ? 'Resume quiz' : 'Start quiz'} className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${isActive ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-primary-600 text-white hover:bg-primary-700'}`}><i className="fas fa-arrow-right text-xs" aria-hidden="true"></i></Link>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );

  const emptySection = (icon: string, title: string, description: string) => (
    <div className="student-empty-state">
      <span className="student-empty-icon"><i className={`fas ${icon}`} aria-hidden="true"></i></span>
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  );

  return (
    <div className="student-dashboard min-h-screen bg-slate-50">
      <Navbar />
      <div className="student-greeting-wrap">
        <div className="student-greeting-pill" aria-label={`${getGreeting()}, ${firstName}`} title={`${getGreeting()}, ${firstName}`}>
          <span>{getGreeting()},</span>
          <span className="student-greeting-name">{firstName}</span>
        </div>
      </div>
      <Container>
        <div className="student-dashboard-content">
          {newQuizNotice && (
            <div className="student-publication-alert" role="status">
              <div><strong>New quiz published</strong><span>{newQuizNotice.title} is ready to attempt.</span></div>
              <Link to={quizDestination(newQuizNotice)} onClick={() => markQuizNotificationRead(newQuizNotice.id)} aria-label={`Attempt ${newQuizNotice.title}`}><i className="fas fa-arrow-right" aria-hidden="true"></i></Link>
              <button type="button" onClick={() => setNewQuizNotice(null)} aria-label="Dismiss notification"><i className="fas fa-times" aria-hidden="true"></i></button>
            </div>
          )}

          {error && <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-xl text-red-700 text-sm font-medium" role="alert"><i className="fas fa-exclamation-circle mr-3" aria-hidden="true"></i>{error}<button onClick={fetchData} className="ml-4 underline">Retry sync</button></div>}

          {section === 'feed' && (
            <>
              {!profile?.phoneNumber && <Link to="/student/profile" className="student-profile-reminder"><i className="fas fa-phone-alt" aria-hidden="true"></i><span>Update your phone number in settings to receive important updates.</span><i className="fas fa-arrow-right" aria-hidden="true"></i></Link>}
              {!profile?.level && <Link to="/student/profile" className="student-profile-reminder"><i className="fas fa-graduation-cap" aria-hidden="true"></i><span>Select your academic level in settings to see examinations for your level.</span><i className="fas fa-arrow-right" aria-hidden="true"></i></Link>}
              {!profile?.program && <Link to="/student/profile" className="student-profile-reminder"><i className="fas fa-microscope" aria-hidden="true"></i><span>Select your academic program in settings to see specialized examinations.</span><i className="fas fa-arrow-right" aria-hidden="true"></i></Link>}

              <section className="student-section-block">
                <div className="student-section-heading"><div><span>Learning feed</span><h2>Recent lessons</h2></div></div>
                {emptySection('fa-circle-play', 'No lesson updates yet', 'New lessons and learning videos will appear here when they are available.')}
              </section>

              {quizzes.length > 0 && (
                <section className="student-section-block">
                  <div className="student-section-heading"><div><span>Your study plan</span><h2>Continue with a quiz</h2></div><button type="button" onClick={() => changeSection('quizzes')}>All quizzes <i className="fas fa-arrow-right" aria-hidden="true"></i></button></div>
                  {renderQuizCards(quizzes.slice(0, 2))}
                </section>
              )}
            </>
          )}

          {section === 'quizzes' && (
            <section className="student-section-block">
              <div className="student-section-heading"><div><span>Assessments</span><h1>Quizzes</h1></div>{quizzesLoaded && <span className="student-count-label">{quizzes.length} available</span>}</div>
              {profile?.membershipStatus !== 'active' && profile?.paid !== true && !profile?.freeQuizId && quizzes.length > 0 && <p className="mb-4 text-sm text-slate-600">Choose one quiz to access for free. Membership unlocks the rest of your level’s published quizzes.</p>}
              {!quizzesLoaded ? <div className="student-loading-state"><i className="fas fa-circle-notch fa-spin" aria-hidden="true"></i>Loading published quizzes</div> : visibleQuizzes.length === 0 ? emptySection('fa-file-circle-question', 'No published quizzes yet', 'Published quizzes for your account will appear here.') : renderQuizCards(visibleQuizzes)}
            </section>
          )}

          {section === 'search' && (
            <section className="student-section-block">
              <div className="student-section-heading"><div><span>Find learning material</span><h1>Search</h1></div></div>
              {searchQuery.trim() && (visibleQuizzes.length ? renderQuizCards(visibleQuizzes) : emptySection('fa-magnifying-glass', 'No matching quizzes', 'Try another title or subject.'))}
              {!searchQuery.trim() && emptySection('fa-magnifying-glass', 'Search quizzes', 'Search currently published quizzes by title or subject.')}
            </section>
          )}

          {section === 'notifications' && (
            <section className="student-section-block">
              <div className="student-section-heading"><div><span>Updates</span><h1>Notifications</h1></div>{unreadQuizIds.length > 0 && <span className="student-count-label">{unreadQuizIds.length} unread</span>}</div>
              {quizzes.length === 0 ? emptySection('fa-bell', 'No quiz notifications', 'Published quiz announcements will appear here.') : (
                <div className="flex flex-col gap-3">
                  {quizzes.map(quiz => {
                    const isUnread = unreadQuizIds.includes(quiz.id);
                    return <Link key={quiz.id} to={quizDestination(quiz)} onClick={() => markQuizNotificationRead(quiz.id)} className={`student-notification-row ${isUnread ? 'is-unread' : ''}`}>
                      <span className="student-notification-row-icon"><i className="fas fa-file-circle-check" aria-hidden="true"></i></span>
                      <span className="student-notification-copy"><strong>New quiz published</strong><span>{quiz.title}</span><small>{quiz.subjectTitle || 'Quiz'}{quiz.createdAt ? ` · ${new Date(quiz.createdAt).toLocaleDateString()}` : ''}</small></span>
                      {isUnread && <span className="student-unread-dot" aria-label="Unread"></span>}
                      <i className="fas fa-arrow-right" aria-hidden="true"></i>
                    </Link>;
                  })}
                </div>
              )}
            </section>
          )}

          {section === 'courses' && emptySection('fa-book-open', 'No courses available yet', 'Courses and their lessons will appear here when course content is connected.')}
          {section === 'live' && emptySection('fa-video', 'No live classes scheduled', 'Scheduled live classes will appear here when class details are available.')}
          {section === 'chat' && emptySection('fa-comment', 'Chat is not available yet', 'Student messaging will appear here once it is connected.')}
          {!['feed', 'quizzes', 'search', 'notifications', 'courses', 'live', 'chat'].includes(section) && emptySection('fa-circle-question', 'Section not found', 'Choose a section from the dashboard menu.')}
        </div>
      </Container>
    </div>
  );
};

export default StudentDashboard;
