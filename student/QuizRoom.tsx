import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Container, Card } from '../ui/Layout';
import { quizService } from '../services/quizService';
import { questionService } from '../services/questionService';
import { submissionService } from '../services/submissionService';
import { Quiz, Question, Submission } from '../core/types';
import { useAuth } from '../auth/AuthProvider';
import { APP_CONFIG } from '../core/config';


// Deterministic shuffling for consistent experience per student
const seededShuffle = (array: any[], seed: string) => {
  let m = array.length, t, i;
  let seedNum = 0;
  for (let j = 0; j < seed.length; j++) {
    seedNum += seed.charCodeAt(j);
  }
  
  // Use a simple seed-based random generator
  const random = () => {
    seedNum = (seedNum * 9301 + 49297) % 233280;
    return seedNum / 233280;
  };

  const newArray = [...array];
  while (m) {
    i = Math.floor(random() * m--);
    t = newArray[m];
    newArray[m] = newArray[i];
    newArray[i] = t;
  }
  return newArray;
};

const QuizRoom: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [examStarted, setExamStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockInput, setLockInput] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [lockError, setLockError] = useState(false);
  const [isTimeUp, setIsTimeUp] = useState(false);
  const [violations, setViolations] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isContentBlurred, setIsContentBlurred] = useState(false);
  const [showScreenshotOverlay, setShowScreenshotOverlay] = useState(false);

  type SecurityStatus = 'none' | 'fullscreen_missing' | 'violation_detected' | 'tab_switch_alert';
  const [securityStatus, setSecurityStatus] = useState<SecurityStatus>('none');
  const isTransitioningRef = useRef(false);
  const transitionTimeoutRef = useRef<any>(null);

  // New layout states
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flags, setFlags] = useState<Set<string>>(new Set());
  const [gridPage, setGridPage] = useState(0);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [showSubmitConfirmation, setShowSubmitConfirmation] = useState(false);
  const [activeAnnouncement, setActiveAnnouncement] = useState<string | null>(null);
  const ITEMS_PER_PAGE = 500;

  const timerRef = useRef<any>(null);

  const [watermarkPos, setWatermarkPos] = useState({ top: '10%', left: '10%' });
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const unsubSubRef = useRef<(() => void) | null>(null);

  // Live monitor states
  const [sessionStartTime, setSessionStartTime] = useState<number>(0);
  const [timeExtension, setTimeExtension] = useState(0);

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent));
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const clearTransition = () => {
    isTransitioningRef.current = false;
    if (transitionTimeoutRef.current) clearTimeout(transitionTimeoutRef.current);
  };

  const startTransitionGrace = () => {
    isTransitioningRef.current = true;
    if (transitionTimeoutRef.current) clearTimeout(transitionTimeoutRef.current);
    transitionTimeoutRef.current = setTimeout(() => {
      isTransitioningRef.current = false;
    }, 2000); // 2s grace for OS/Browser transitions
  };

  // SECURITY ENFORCEMENT
  useEffect(() => {
    if (!examStarted || !quiz) return;

    // Add Print Blocking CSS if either screenshot or question printing is restricted
    const style = document.createElement('style');
    if (quiz.restrictScreenshot || quiz.restrictQuestionPrinting) {
      style.innerHTML = `
        @media print {
          body * { visibility: hidden !important; }
          #secure-exam-container { display: none !important; }
          .printable-content { display: none !important; }
          .no-print { display: none !important; }
        }
        .exam-blur { filter: blur(40px) grayscale(1); transition: filter 0.3s ease; }
      `;
      document.head.appendChild(style);
    }

    // 1. Block Context Menu (Right Click) - Desktop Only
    const handleContextMenu = (e: MouseEvent) => {
      if (quiz.disableRightClick && !isMobile) {
        e.preventDefault();
      }
    };

    // 2. Block Copy, Paste, Cut
    const handleCopyPaste = (e: ClipboardEvent) => {
      if (quiz.restrictCopyPaste) {
        e.preventDefault();
        alert("Security Alert: Copy, Paste, and Cut operations are restricted during this examination.");
      }
    };

    // 3. Tab Switch Detection & Blur
    const handleVisibilityChange = () => {
      if (isTransitioningRef.current || submittingRef.current) return;
      
      if (document.hidden) {
        if (quiz.restrictTabSwitch) {
          const newViolationsCount = violations + 1;
          setViolations(newViolationsCount);
          setSecurityStatus('tab_switch_alert');
          if (submissionId) {
            submissionService.logViolation(submissionId, newViolationsCount).catch(console.error);
          }
        }
        if (quiz.blurOnTabLeave || quiz.restrictScreenshot) {
          setIsContentBlurred(true);
        }
      }
    };

    const handleBlur = () => {
      if (isTransitioningRef.current || submittingRef.current || document.hidden) return;

      if (quiz.restrictTabSwitch) {
        const newViolationsCount = violations + 1;
        setViolations(newViolationsCount);
        setSecurityStatus('tab_switch_alert');
        if (submissionId) {
          submissionService.logViolation(submissionId, newViolationsCount).catch(console.error);
        }
      }
      if (quiz.blurOnTabLeave || quiz.restrictScreenshot) {
        setIsContentBlurred(true);
      }
    };

    const handleFocus = () => {
      setIsContentBlurred(false);
    };

    // 4. Fullscreen Enforcement
    const handleFullscreenChange = () => {
      const isFull = !!(document.fullscreenElement || (document as any).webkitFullscreenElement);
      setIsFullscreen(isFull);
      
      // If we are in fullscreen, we should always clear the fullscreen_missing state
      // regardless of the transition status, so the user isn't stuck behind the overlay.
      if (isFull) {
        setSecurityStatus(prev => (prev === 'fullscreen_missing' ? 'none' : prev));
        return;
      }

      // Only ignore fullscreen EXIT during transition
      if (isTransitioningRef.current) return;

      if (quiz.enforceFullscreen && !isFull && !document.hidden) {
        setSecurityStatus('fullscreen_missing');
      }
    };

    // 4.5 Screenshot Blocker (Desktop Only)
    const handleKeyDown = (e: KeyboardEvent) => {
      // DevTools Protection
      if (e.key === 'F12' || (e.ctrlKey && e.shiftKey && (e.key === 'i' || e.key === 'I'))) {
        e.preventDefault();
        return;
      }
      if (quiz.restrictScreenshot || quiz.restrictQuestionPrinting) {
        if (
          e.key === 'PrintScreen' ||
          (e.ctrlKey && (e.key === 'p' || e.key === 'P' || e.key === 's' || e.key === 'S')) ||
          (e.metaKey && (e.key === 'p' || e.key === 'P')) ||
          (e.metaKey && e.shiftKey && (e.key === 's' || e.key === 'S' || e.key === '3' || e.key === '4' || e.key === '5'))
        ) {
          setIsContentBlurred(true);
          setShowScreenshotOverlay(true);
          setTimeout(() => {
            setIsContentBlurred(false);
            setShowScreenshotOverlay(false);
          }, 3000);
          if (e.key !== 'PrintScreen') e.preventDefault();
        }
      }
    };

    // Add Listeners
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyPaste);
    document.addEventListener('paste', handleCopyPaste);
    document.addEventListener('cut', handleCopyPaste);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    window.addEventListener('keydown', handleKeyDown);

    // Initial check on mount/start
    if (quiz.enforceFullscreen && !document.fullscreenElement && !isTransitioningRef.current) {
      setSecurityStatus('fullscreen_missing');
    }

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyPaste);
      document.removeEventListener('paste', handleCopyPaste);
      document.removeEventListener('cut', handleCopyPaste);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      window.removeEventListener('keydown', handleKeyDown);
      if (style.parentNode) document.head.removeChild(style);
    };
  }, [examStarted, quiz, isMobile, submissionId, violations]);

  // 4.6 Prevent Accidental Page Refresh/Exit
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (examStarted && !submitting) {
        const message = "You have an active examination session in progress. Refreshing or leaving the page may disrupt your session. Your progress is autosaved.";
        e.preventDefault();
        e.returnValue = message; // Standard for most browsers
        return message;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && examStarted && submissionId) {
        // Ensure presence is updated when app goes to background (mobile)
        submissionService.updatePresence(submissionId, currentIndex).catch(console.error);
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [examStarted, submitting, submissionId, currentIndex]);

  // Presence Ping
  useEffect(() => {
    if (examStarted && submissionId && quiz?.status === 'active') {
      // Immediate ping on setup
      submissionService.updatePresence(submissionId, currentIndex).catch(console.error);

      const interval = setInterval(() => {
        submissionService.updatePresence(submissionId, currentIndex).catch(console.error);
      }, 20000); // every 20s
      return () => clearInterval(interval);
    }
  }, [examStarted, submissionId, currentIndex, quiz?.status]);

  const requestFullscreen = async () => {
    const elem = document.getElementById('secure-exam-container') as any;
    if (!elem) {
      // If the element doesn't exist yet (e.g. just started), 
      // we shouldn't start the grace period yet.
      return;
    }
    
    startTransitionGrace();
    try {
      if (elem.requestFullscreen) {
        await elem.requestFullscreen();
      } else if (elem.webkitRequestFullscreen) { /* Safari */
        await elem.webkitRequestFullscreen();
      } else if (elem.msRequestFullscreen) { /* IE11 */
        await elem.msRequestFullscreen();
      }
    } catch (err) {
      console.error("Fullscreen request failed:", err);
      // If it fails, we should clear the transition so the UI can react
      clearTransition();
    }
  };

  useEffect(() => {
    if (id && profile) {
      initialCheck(id, profile.uid);
    }
  }, [id, profile?.uid]);

  useEffect(() => {
    if (examStarted && quiz && sessionStartTime > 0 && !isTimeUp && quiz.status === 'active') {
      timerRef.current = setInterval(() => {
        // Recalculate based on absolute time to prevent drift and easily handle time extensions
        const elapsedSec = Math.floor((Date.now() - sessionStartTime) / 1000);
        const totalSec = (quiz.timeLimit + timeExtension) * 60;
        const newTimeLeft = Math.max(0, totalSec - elapsedSec);

        setTimeLeft(newTimeLeft);

        if (newTimeLeft <= 0) {
          clearInterval(timerRef.current!);
          setIsTimeUp(true);
          setTimeout(() => {
            handleFinalSubmit(true);
          }, 3000);
        }
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [examStarted, sessionStartTime, isTimeUp, quiz?.timeLimit, timeExtension, quiz?.status]);

  const initialCheck = async (quizId: string, userId: string) => {
    try {
      setLoading(true);
      setError(null);

      const hasQuizAccess = await quizService.claimFreeQuiz(userId, quizId);
      if (!hasQuizAccess) {
        navigate('/student/payment-required');
        return;
      }

      // Real-time subscription for quiz updates
      if (unsubscribeRef.current) unsubscribeRef.current();
      unsubscribeRef.current = quizService.subscribeToQuiz(quizId, (qz) => {
        if (!qz || !qz.published) {
          if (examStartedRef.current && !submittingRef.current) {
            // Exam was in progress — force-submit and flag as stopped by admin
            handleFinalSubmit(true, true);
          } else {
            setError("This examination module is not currently available for students.");
            setExamStarted(false);
          }
          return;
        }
        setQuiz(qz);

        // Auto-submit if admin ends the quiz while student is inside
        if (qz.status === 'completed') {
          if (examStartedRef.current && !submittingRef.current) {
            console.log("Admin ended exam. Auto-submitting session...");
            handleFinalSubmit(true, true);
          }
        }

        // Show announcement if present
        if (qz.announcement && qz.announcement !== lastAnnouncementRef.current) {
          lastAnnouncementRef.current = qz.announcement;
          if (qz.announcement.trim()) {
            setActiveAnnouncement(qz.announcement);
          }
        } else if (!qz.announcement) {
          setActiveAnnouncement(null);
        }
      });

      // One-time fetch for questions and submission logic
      let qz = await quizService.getQuiz(quizId);
      if (!qz || !qz.published) {
        setError("This examination module is not currently available for students.");
        return;
      }


      let qs = await questionService.getQuestionsByQuiz(quizId);
      let existingSub = await submissionService.getSubmission(quizId, userId);

      if (existingSub?.status === 'completed') {
        navigate(`/student/results/${existingSub.id}`);
        return;
      }

      if (qz.shuffleQuestions) {
        setQuestions(seededShuffle(qs, userId + quizId));
      } else {
        setQuestions(qs);
      }

      if (existingSub?.status === 'active') {
        setSubmissionId(existingSub.id);
        setAnswers(existingSub.answers || {});
        const startedAt = existingSub.createdAt || existingSub.startedAt || Date.now();
        setSessionStartTime(startedAt);
        setTimeExtension(existingSub.timeExtension || 0);

        const totalSec = (qz.timeLimit + (existingSub.timeExtension || 0)) * 60;
        const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
        const remaining = Math.max(0, totalSec - elapsedSec);

        setTimeLeft(remaining);
        setExamStarted(true);
        setIsUnlocked(true);
        setCurrentIndex(existingSub.currentQuestionIndex || 0);

        // Subscribe to submission for real-time time extensions
        if (unsubSubRef.current) unsubSubRef.current();
        unsubSubRef.current = submissionService.subscribeToSubmission(existingSub.id, (sub) => {
          if (sub) {
            setTimeExtension(sub.timeExtension || 0);
          } else if (examStartedRef.current && !submittingRef.current) {
            // Submission was deleted by admin (Reset Session)
            alert("Administrative Action: Your examination session has been reset by an administrator. You will be redirected to the dashboard.");
            navigate('/student');
          }
        });
      } else {
        setTimeLeft(qz.timeLimit * 60);
        if (!qz.lockCode) setIsUnlocked(true);
      }
    } catch (err: any) {
      console.error("Initial Check Error:", err);
      setError(err.message || "Security Validation Failed: Unable to verify your examination authorization.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      if (unsubscribeRef.current) unsubscribeRef.current();
      if (unsubSubRef.current) unsubSubRef.current();
    };
  }, []);

  // Refs for callbacks
  const examStartedRef = useRef(examStarted);
  const submittingRef = useRef(submitting);
  const answersRef = useRef(answers);
  const questionsRef = useRef(questions);
  const lastAnnouncementRef = useRef('');
  const quizRef = useRef<Quiz | null>(quiz);
  const submissionIdRef = useRef<string | null>(submissionId);
  const profileRef = useRef(profile);

  useEffect(() => {
    examStartedRef.current = examStarted;
    submittingRef.current = submitting;
    answersRef.current = answers;
    questionsRef.current = questions;
    quizRef.current = quiz;
    submissionIdRef.current = submissionId;
    profileRef.current = profile;
  }, [examStarted, submitting, answers, questions, quiz, submissionId, profile]);

  const startExam = async () => {
    if (!quiz || !profile) return;
    const inputCode = lockInput.trim().toUpperCase();
    const targetCode = (quiz.lockCode || '').trim().toUpperCase();

    if (quiz.lockCode && inputCode !== targetCode) {
      setLockError(true);
      return;
    }

    setStarting(true);
    const now = Date.now();
    
    try {
      // Safety Check: Verify if a submission was already created/restored during initialCheck
      // This prevents the "Already started" error if the user clicks "Begin" while initialCheck is finishing
      const existingSub = await submissionService.getSubmission(quiz.id, profile.uid);
      if (existingSub && existingSub.status === 'active') {
        console.log("Existing active submission found, resuming...");
        setSubmissionId(existingSub.id);
        setAnswers(existingSub.answers || {});
        setSessionStartTime(existingSub.createdAt || existingSub.startedAt || now);
        setTimeExtension(existingSub.timeExtension || 0);
        setExamStarted(true);
        if (quiz.enforceFullscreen) requestFullscreen();
        return;
      }

      let totalPossibleMarks = 0;
      questions.forEach(q => {
        totalPossibleMarks += (quiz.defaultMarkPerQuestion || 1);
      });

      const id = await submissionService.createSubmission({
        quizId: quiz.id,
        studentId: profile.uid,
        studentName: profile.displayName,
        studentLevel: profile.level || '',
        studentInstitution: profile.institution || '',
        score: 0,
        totalPossible: totalPossibleMarks,
        startedAt: now,
        completedAt: 0,
        answers: {},
        status: 'active'
      } as any);
      setSubmissionId(id);
      setSessionStartTime(now);

      // Subscribe to submission for real-time time extensions
      if (unsubSubRef.current) unsubSubRef.current();
      unsubSubRef.current = submissionService.subscribeToSubmission(id, (sub) => {
        if (sub) {
          setTimeExtension(sub.timeExtension || 0);
        } else if (examStartedRef.current && !submittingRef.current) {
          // Submission was deleted by admin (Reset Session)
          alert("Administrative Action: Your examination session has been reset by an administrator. You will be redirected to the dashboard.");
          navigate('/student');
        }
      });

      setExamStarted(true);
      if (quiz.enforceFullscreen) {
        requestFullscreen();
      }
    } catch (err: any) {
      setError(err.message || "Failed to initialize examination session.");
    } finally {
      setStarting(false);
    }
  };

  const handleSelect = async (questionId: string, optionIdx: number) => {
    if (!examStarted || submitting || isTimeUp) return;
    setAnswers(prev => ({ ...prev, [questionId]: optionIdx }));
    if (submissionId) {
      submissionService.autosaveAnswer(submissionId, questionId, optionIdx).catch(console.error);
    }
  };

  const handleClearChoice = async (questionId: string) => {
    if (!examStarted || submitting || isTimeUp) return;
    setAnswers(prev => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    if (submissionId) {
      submissionService.clearAnswer(submissionId, questionId).catch(console.error);
    }
  };

  const navigateToNextFlag = () => {
    if (flags.size === 0) return;
    const flaggedIndices = questions
      .map((q, i) => flags.has(q.id) ? i : -1)
      .filter(i => i !== -1);

    if (flaggedIndices.length === 0) return;

    const nextIndex = flaggedIndices.find(i => i > currentIndex);
    if (nextIndex !== undefined) {
      setCurrentIndex(nextIndex);
    } else {
      // Wrap around
      setCurrentIndex(flaggedIndices[0]);
    }
  };

  const toggleFlag = (questionId: string) => {
    setFlags(prev => {
      const next = new Set(prev);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  };

  const handleFinalSubmit = async (isAuto = false, stoppedByAdmin = false) => {
    // For auto-submit or admin-stop, we bypass the review and confirmation
    if (!isAuto && !stoppedByAdmin && !showSubmitConfirmation) {
      setShowSubmitConfirmation(true);
      return;
    }

    const currentQuiz = quiz || quizRef.current;
    const currentProfile = profile || profileRef.current;
    const currentSubmissionId = submissionId || submissionIdRef.current;
    
    if (!currentQuiz || !currentProfile || !currentSubmissionId || submittingRef.current) {
      if (!isAuto && !submittingRef.current && !currentSubmissionId) {
        console.error("Submission failed: Missing Submission ID");
        alert("Session error: Your session ID is missing. Please try refreshing to restore your connection.");
      }
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    
    const currentQuestions = questions || questionsRef.current;
    const currentAnswers = answers || answersRef.current;
    const currentNumAnswered = Object.keys(currentAnswers).length;

    const requiredPercent = currentQuiz.minSubmissionPercentage || 0;
    const percentAnswered = currentQuestions.length > 0 ? (currentNumAnswered / currentQuestions.length) * 100 : 100;
    let isIncompleteAttempt = false;

    if (isAuto && percentAnswered < requiredPercent) {
      isIncompleteAttempt = true;
    }

    if (!isAuto && !stoppedByAdmin && percentAnswered < requiredPercent) {
      alert(`Submission Denied: You have not met the administrative requirement for submission (${requiredPercent}% of questions must be answered). You have currently answered ${Math.round(percentAnswered)}%. Please complete more questions before submitting.`);
      submittingRef.current = false;
      setSubmitting(false);
      setShowSubmitConfirmation(false);
      return;
    }

    let score = 0;
    let correctCount = 0;
    currentQuestions.forEach(q => {
      if (currentAnswers[q.id] === q.correctOptionIndex) {
        correctCount++;
        score += (currentQuiz.defaultMarkPerQuestion || 1);
      }
    });

    try {
      await submissionService.finalSubmit(currentSubmissionId, score, isIncompleteAttempt, correctCount, currentQuestions.length, stoppedByAdmin);
      
      // Cleanup
      localStorage.removeItem(`quiz_draft_${currentQuiz.id}`);
      
      navigate(`/student/results/${currentSubmissionId}`);
    } catch (err: any) {
      console.error("Submission Error:", err);
      alert("Final submission failed. Please check your internet connection and try again.");
      setSubmitting(false);
      submittingRef.current = false;
      setShowSubmitConfirmation(false);
    }
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const rs = s % 60;
    return `${m}:${rs < 10 ? '0' : ''}${rs}`;
  };

  const currentQuestion = questions[currentIndex];
  const numAnswered = Object.keys(answers).length;
  const timerColor = timeLeft < 120 ? 'text-red-600 bg-red-50' : timeLeft < 300 ? 'text-amber-600 bg-amber-50' : 'text-black bg-slate-100';

  // Pagination Logic
  const qPerPage = quiz?.questionsPerPage || 1;
  const effectiveQPerPage = qPerPage === 0 ? questions.length : qPerPage;
  const totalPages = Math.ceil(questions.length / effectiveQPerPage);
  const currentPage = Math.floor(currentIndex / effectiveQPerPage);
  const startIdx = currentPage * effectiveQPerPage;
  const endIdx = Math.min(startIdx + effectiveQPerPage, questions.length);
  const pageQuestions = questions.slice(startIdx, endIdx);

  const scrollMainToTop = (smooth = true) => {
    const mainEl = document.querySelector('main');
    if (mainEl) {
      mainEl.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
    }
    // Backup for different layout structures or if main is not the scroll container
    window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
  };

  // Automatically scroll to top when page changes
  useEffect(() => {
    if (examStarted) {
      // Use immediate scroll (smooth: false) for better reliability during page transitions
      scrollMainToTop(false);
    }
  }, [currentPage, examStarted]);

  const handleNextPage = () => {
    const nextIdx = Math.min((currentPage + 1) * effectiveQPerPage, questions.length - 1);
    setCurrentIndex(nextIdx);
    if (submissionId) {
      submissionService.updatePresence(submissionId, nextIdx).catch(console.error);
    }
  };

  const handlePrevPage = () => {
    const prevIdx = Math.max((currentPage - 1) * effectiveQPerPage, 0);
    setCurrentIndex(prevIdx);
    if (submissionId) {
      submissionService.updatePresence(submissionId, prevIdx).catch(console.error);
    }
  };

  // Grid pagination
  const startIndex = gridPage * ITEMS_PER_PAGE;
  const gridQuestions = questions.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const navigateToQuestion = (actualIdx: number) => {
    setCurrentIndex(actualIdx);
    setIsMobileMenuOpen(false);
    
    // Slight delay to allow React's DOM renderer to mount the new page of items if there is pagination
    setTimeout(() => {
      const el = document.getElementById(`question-${actualIdx}`);
      const mainEl = document.querySelector('main');
      
      if (el) {
        // Option 1: Try smooth manual offset scrolling for main container
        if (mainEl && typeof mainEl.scrollTo === 'function') {
           // Find total offset top relative to main
           let offsetTop = 0;
           let currentEl: HTMLElement | null = el;
           while (currentEl && currentEl !== mainEl) {
               offsetTop += currentEl.offsetTop;
               currentEl = currentEl.offsetParent as HTMLElement;
           }
           
           try {
             mainEl.scrollTo({ top: offsetTop - 40, behavior: 'smooth' });
             return; // Stop if it worked
           } catch(e) { /* fallback */ }
        }
        
        // Option 2: Pure immediate fallback for older WebViews that completely reject modern scroll objects
        el.scrollIntoView();
      }
    }, 150);
  };

  if (loading) return (

    <div className="h-screen flex items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center">
        <div className="w-12 h-12 border-4 border-primary-600 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-black font-bold uppercase tracking-widest text-xs">Synchronizing Module Vault...</p>
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <Card className="max-w-md w-full p-10 text-center shadow-2xl border-none">
        <div className="w-20 h-20 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
          <i className="fas fa-shield-virus text-3xl"></i>
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2">Access Denied</h2>
        <p className="text-slate-600 mb-8 leading-relaxed">{error}</p>
        <Link to="/student" className="block w-full bg-slate-900 text-white py-4 rounded-xl font-bold hover:bg-primary-600 transition">Return to Dashboard</Link>
      </Card>
    </div>
  );




  return (
    <>
      {!examStarted ? (
        <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
          <Card className="max-w-xl w-full p-6 sm:p-12 text-center bg-white shadow-2xl relative overflow-hidden border-none text-black font-sans">
            <div className="absolute top-0 left-0 w-full h-2 bg-primary-600"></div>
            {quiz?.lockCode && !isUnlocked ? (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="w-20 h-20 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-6 border-4 border-amber-100">
                  <i className="fas fa-lock text-3xl"></i>
                </div>
                <h1 className="text-3xl font-bold text-slate-900 mb-2">Examination Locked</h1>
                <p className="text-slate-600 mb-8">This module is protected. Please enter the authorization code.</p>
                <div className="mb-8">
                  <input
                    type="text"
                    value={lockInput}
                    onChange={(e) => { setLockInput(e.target.value); setLockError(false); }}
                    placeholder="Enter Access Code"
                    className={`w-full p-5 text-center text-2xl font-black tracking-[0.5em] uppercase border-2 rounded-2xl outline-none transition-all ${lockError ? 'border-red-500 bg-red-50 text-red-900 animate-shake' : 'border-slate-100 bg-slate-50 focus:border-primary-500'}`}
                  />
                  {lockError && <p className="text-red-500 text-xs font-bold mt-3 uppercase tracking-widest">Invalid Code</p>}
                </div>
                <button
                  onClick={() => {
                    const inputCode = lockInput.trim().toUpperCase();
                    const targetCode = (quiz?.lockCode || '').trim().toUpperCase();
                    if (inputCode === targetCode) {
                      setIsUnlocked(true);
                    } else {
                      setLockError(true);
                    }
                  }}
                  className="w-full bg-slate-900 text-white py-5 rounded-2xl font-black text-lg hover:bg-primary-600 transition-all shadow-xl"
                >
                  Verify Access
                </button>
                <Link to="/student" className="block mt-6 text-slate-500 hover:text-slate-900 font-bold text-sm">Cancel</Link>
              </div>
            ) : (
              <>
                {quiz?.subjectTitle && (
                  <p className="text-xs font-black text-primary-600 uppercase tracking-[0.2em] mb-3">{quiz.subjectTitle}</p>
                )}
                <h1 className="text-3xl font-bold text-slate-900 mb-4">{quiz?.title}</h1>
                <p className="text-slate-600 mb-8 leading-relaxed text-sm lg:text-base">{quiz?.description}</p>
                <div className="bg-slate-50 p-6 rounded-2xl mb-8 grid grid-cols-2 gap-4">
                   <div className="text-center border-r border-slate-200">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Time Limit</p>
                    <p className="text-2xl font-black text-slate-900">{quiz?.timeLimit} Min</p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Questions</p>
                    <p className="text-2xl font-black text-slate-900">{questions.length}</p>
                  </div>
                </div>
                <button onClick={startExam} disabled={starting} className="w-full bg-primary-600 text-white py-4 rounded-xl font-bold text-xl hover:bg-primary-700 transition shadow-xl disabled:opacity-50">
                  {starting ? 'Initializing...' : 'Begin Examination'}
                </button>
              </>
            )}
          </Card>
        </div>
      ) : (
        <div id="secure-exam-container" className={`h-screen h-[100dvh] bg-slate-50 flex flex-col lg:flex-row overflow-hidden relative selection:bg-primary-100 ${quiz?.disableTextSelection ? 'disable-selection' : ''} ${isContentBlurred ? 'exam-blur' : ''}`}>
          
          {/* 1. Admin Broadcast Banner */}
          {activeAnnouncement && (
            <div className="fixed top-0 left-0 right-0 bg-amber-500 text-white py-3 px-6 flex items-center justify-between shadow-lg animate-in slide-in-from-top duration-500 z-[110]">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center animate-pulse">
                  <i className="fas fa-bullhorn text-sm"></i>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-widest opacity-80 leading-none mb-1">Important Announcement</span>
                  <p className="text-sm font-bold leading-tight">{activeAnnouncement}</p>
                </div>
              </div>
              <button 
                onClick={() => setActiveAnnouncement(null)}
                className="w-8 h-8 hover:bg-black/10 rounded-full flex items-center justify-center transition-colors"
              >
                <i className="fas fa-times text-sm"></i>
              </button>
            </div>
          )}


      {/* Unified Security Overlays */}
      {/* EXAM PAUSED OVERLAY */}
      {examStarted && quiz?.status === 'paused' && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/95 backdrop-blur-md">
          <div className="text-center p-8 max-w-lg">
            <div className="w-24 h-24 bg-amber-500/20 text-amber-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <i className="fas fa-pause text-4xl"></i>
            </div>
            <h2 className="text-3xl font-black text-white mb-4">Exam Paused</h2>
            <p className="text-slate-300 text-lg leading-relaxed">
              The administrator has temporarily paused the examination. Your timer is suspended. Please wait for further instructions.
            </p>
          </div>
        </div>
      )}

      {/* MOBILE HEADER */}
      <header className="lg:hidden bg-white border-b border-slate-200 p-2 pt-[calc(0.5rem+env(safe-area-inset-top))] flex flex-col space-y-1.5 sticky top-0 z-30 shadow-sm">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center space-x-2">
            <span className="text-primary-600 font-black text-base tracking-tighter uppercase">{quiz?.subjectTitle || 'Examination'}</span>
            <div className={`px-2 py-0.5 rounded-lg text-xs font-black font-mono ${timerColor}`}>
              {formatTime(timeLeft)}
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <div className="text-right hidden sm:block">
              <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest leading-none">Progress</p>
              <p className="text-[10px] font-bold text-primary-600">{numAnswered}/{questions.length}</p>
            </div>
          </div>
        </div>

        {/* MOBILE PROGRESS BAR */}
        <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-primary-600 transition-all duration-500"
            style={{ width: `${(numAnswered / questions.length) * 100}%` }}
          />
        </div>
      </header>



      {/* LEFT PANEL (Desktop) */}
      <aside className="hidden lg:flex w-64 flex-shrink-0 bg-white border-r border-slate-200 flex-col z-20">
        <div className="p-6 border-b border-slate-100">
          <span className="text-primary-600 font-black text-2xl tracking-tighter uppercase">{quiz?.subjectTitle || 'Examination'}</span>
          <div className="mt-4">
            <h2 className="font-bold text-slate-900 leading-tight truncate">{quiz?.title}</h2>
            <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest mt-1">Active Session</p>
          </div>
        </div>

        <div className="flex-1 p-6 flex flex-col overflow-y-auto">
          {/* Timer Section */}
          <div className={`p-6 rounded-2xl text-center mb-8 border-2 transition-colors ${timerColor} border-transparent`}>
            <p className="text-[10px] font-black uppercase tracking-widest mb-2 opacity-60">Time Remaining</p>
            <p className="text-4xl font-black font-mono">{formatTime(timeLeft)}</p>
          </div>

          {/* Progress Section */}
          <div className="mb-8">
            <div className="flex justify-between items-end mb-2">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Progress</p>
              <p className="text-xs font-bold text-primary-600">{numAnswered}/{questions.length}</p>
            </div>
            <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200">
              <div
                className="h-full bg-primary-600 transition-all duration-500"
                style={{ width: `${(numAnswered / questions.length) * 100}%` }}
              />
            </div>
          </div>

          <div className="mt-auto pt-6 border-t border-slate-50">
          </div>
        </div>
      </aside>

      {/* CENTER ZONE */}
      <main className="flex-1 flex flex-col relative overflow-y-auto w-full">
        <div className="max-w-3xl w-full mx-auto p-4 sm:p-6 lg:p-12 flex-1 flex flex-col pb-32 lg:pb-12">
          {showReview ? (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 flex-1 flex flex-col">
              <div className="mb-10 text-center">
                <h2 className="text-3xl font-black text-slate-900 mb-2">Review Summary</h2>
                <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">Verify your responses before final submission</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-10">
                <Card className="p-6 text-center border-none shadow-xl shadow-slate-200">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Completion Status</p>
                  <p className="text-4xl font-black text-slate-900">{numAnswered} / {questions.length}</p>
                  <p className="text-xs font-bold text-slate-500 mt-2">Questions Answered</p>
                </Card>
                <Card className={`p-6 text-center border-none shadow-xl shadow-slate-200 border-2 ${timeLeft < 300 ? 'border-red-100' : 'border-transparent'}`}>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Time Remaining</p>
                  <p className={`text-4xl font-black font-mono ${timeLeft < 300 ? 'text-red-600' : 'text-slate-900'}`}>{formatTime(timeLeft)}</p>
                  <p className="text-xs font-bold text-slate-500 mt-2">Before Auto-Submit</p>
                </Card>
              </div>



              {/* Flagged Section */}
              {flags.size > 0 && (
                <div className="mb-10">
                  <div className="flex items-center space-x-3 mb-4">
                    <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                      <i className="fas fa-flag text-sm"></i>
                    </div>
                    <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight">Flagged for Review ({flags.size})</h3>
                  </div>
                  <div className="grid grid-cols-5 sm:grid-cols-8 gap-2">
                    {questions.map((q, i) => flags.has(q.id) ? (
                      <button
                        key={q.id}
                        onClick={() => { setShowReview(false); navigateToQuestion(i); }}
                        className="h-10 rounded-xl bg-red-500 border-2 border-red-600 text-white font-black text-xs hover:bg-red-600 transition-all shadow-md flex items-center justify-center"
                      >
                        {i + 1}
                      </button>
                    ) : null)}
                  </div>
                </div>
              )}

              <div className="mt-auto pt-10 flex flex-col sm:flex-row gap-4">
                <button
                  onClick={() => setShowReview(false)}
                  className="flex-1 p-3.5 rounded-2xl bg-white border-2 border-slate-100 text-slate-600 font-black uppercase tracking-widest hover:bg-slate-50 transition-all text-sm"
                >
                  Go Back & Review
                </button>
                <button
                  onClick={() => handleFinalSubmit(false)}
                  className="flex-1 p-3.5 rounded-2xl bg-emerald-600 text-white font-black uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-xl shadow-emerald-200 text-sm"
                >
                  SUBMIT
                </button>
              </div>
            </div>
          ) : pageQuestions.length > 0 ? (
            <div className="animate-in fade-in slide-in-from-right-4 duration-300 flex-1 flex flex-col">
              {pageQuestions.map((q, pIdx) => (
                <Card key={q.id} id={`question-${startIdx + pIdx}`} className="p-4 lg:p-5 border-none shadow-xl shadow-slate-200 relative overflow-hidden mb-6 lg:mb-8">
                  <div className="absolute top-0 left-0 w-full h-1.5 bg-primary-500/20"></div>

                  <button
                    onClick={() => toggleFlag(q.id)}
                    className={`absolute top-3 right-3 lg:top-4 lg:right-4 w-9 h-9 lg:w-10 lg:h-10 rounded-xl flex items-center justify-center transition-all ${flags.has(q.id) ? 'bg-red-500 text-white shadow-lg shadow-red-200' : 'bg-slate-50 text-slate-300 hover:text-red-400'}`}
                    title="Flag for review"
                  >
                    <i className={`fas fa-flag ${flags.has(q.id) ? 'animate-pulse text-sm lg:text-base' : 'text-sm lg:text-base'}`}></i>
                  </button>

                  <div className="mb-6 lg:mb-10 mt-2 lg:mt-0 pr-12 lg:pr-16">
                    <span className="text-primary-600 font-black text-[11px] uppercase tracking-widest mb-1 lg:mb-2 block">Question {startIdx + pIdx + 1}</span>
                    <h3 className="text-base lg:text-xl font-bold text-slate-900 leading-snug break-words">
                      {q.text}
                    </h3>

                  </div>

                  <div className="space-y-2 lg:space-y-2.5">
                    {q.options && (() => {
                      const optionIndices = q.options.map((_, idx) => idx);
                      const displayIndices = (quiz?.shuffleOptions && profile) 
                        ? seededShuffle(optionIndices, profile.uid + q.id) 
                        : optionIndices;

                      return displayIndices.map((originalIdx, i) => {
                        const opt = q.options[originalIdx];
                        const isSelected = answers[q.id] === originalIdx;
                        const label = String.fromCharCode(65 + i);

                        return (
                          <button
                            key={i}
                            onClick={() => handleSelect(q.id, originalIdx)}
                            className={`w-full p-3 lg:p-3.5 text-left rounded-xl lg:rounded-2xl border-2 transition-all flex items-center gap-3 group relative overflow-hidden ${
                              isSelected 
                                ? 'bg-white border-primary-600 text-primary-700 shadow-xl shadow-primary-100 -translate-y-0.5' 
                                : 'bg-white border-slate-100 hover:border-primary-200 text-slate-600 hover:shadow-lg'
                            }`}
                            title={`Select option ${label}: ${opt}`}
                          >
                            <div className={`w-7 h-7 lg:w-8 lg:h-8 rounded-lg lg:rounded-xl flex items-center justify-center shrink-0 font-black text-[13px] border-2 transition-colors ${
                              isSelected ? 'bg-primary-50 border-primary-600 text-primary-600' : 'bg-slate-50 border-slate-100 text-slate-400 group-hover:text-primary-600 group-hover:bg-primary-50'
                            }`}>
                              {label}
                            </div>
                            
                            <div className="flex-1 min-w-0">
                                <p className={`text-sm lg:text-[15px] leading-snug ${isSelected ? 'font-bold' : 'font-medium'}`}>{opt || `Option ${label}`}</p>
                            </div>

                            <div className={`w-4 h-4 lg:w-5 lg:h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                              isSelected ? 'border-primary-600 bg-primary-600 shadow-sm' : 'border-slate-200 group-hover:border-primary-300'
                            }`}>
                              {isSelected && <i className="fas fa-check text-[8px] text-white"></i>}
                            </div>
                          </button>
                        );
                      });
                    })()}
                  </div>

                  {answers[q.id] !== undefined && (
                    <div className="flex justify-start">
                        <button 
                          onClick={() => handleClearChoice(q.id)}
                          className="mt-4 px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all flex items-center group"
                        >
                          <i className="fas fa-eraser mr-2 opacity-50 group-hover:opacity-100"></i>
                          Clear my choice
                        </button>
                    </div>
                  )}
                </Card>
              ))}

              {/* STICKY BOTTOM NAVIGATION */}
              <div className="fixed bottom-0 left-0 lg:left-64 lg:right-72 right-0 bg-white/80 backdrop-blur-md border-t border-slate-200 p-2.5 lg:p-3.5 z-40 flex flex-row justify-between items-center gap-3">
                <button
                  onClick={handlePrevPage}
                  disabled={currentPage === 0}
                  className="flex-1 lg:flex-none lg:w-40 px-4 lg:px-6 py-2.5 lg:py-3.5 rounded-xl lg:rounded-2xl bg-white border-2 border-slate-100 text-slate-600 font-black uppercase tracking-widest hover:bg-slate-50 disabled:opacity-20 transition-all flex items-center justify-center space-x-3 shadow-sm active:scale-95"
                  title="Previous Page"
                >
                  <i className="fas fa-chevron-left text-xs"></i>
                  <span className="text-xs lg:text-sm">Previous</span>
                </button>

                <div className="hidden lg:flex flex-col items-center">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Page</span>
                  <span className="text-sm font-black text-slate-900">{currentPage + 1} / {totalPages}</span>
                </div>

                <div className="lg:hidden text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  {currentPage + 1} / {totalPages}
                </div>

                {currentPage === totalPages - 1 ? (
                  <button
                    onClick={() => {
                      setShowReview(true);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    disabled={submitting}
                    className="flex-1 lg:flex-none lg:w-40 px-4 lg:px-6 py-2.5 lg:py-3.5 rounded-xl lg:rounded-2xl bg-emerald-600 text-white font-black uppercase tracking-widest hover:bg-emerald-700 disabled:opacity-20 transition-all shadow-xl shadow-emerald-200 flex items-center justify-center space-x-3 active:scale-95"
                  >
                    <span className="text-xs lg:text-sm">Finish</span>
                    <i className="fas fa-check-circle text-xs"></i>
                  </button>
                ) : (
                  <button
                    onClick={handleNextPage}
                    className="flex-1 lg:flex-none lg:w-40 px-4 lg:px-6 py-2.5 lg:py-3.5 rounded-xl lg:rounded-2xl bg-primary-600 text-white font-black uppercase tracking-widest hover:bg-primary-700 disabled:opacity-20 transition-all shadow-xl shadow-primary-200 flex items-center justify-center space-x-3 active:scale-95"
                  >
                    <span className="text-xs lg:text-sm">Next</span>
                    <i className="fas fa-chevron-right text-xs"></i>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-black italic">No questions available in this chunk.</div>
          )}
        </div>
      </main>

      {/* RIGHT PANEL (Desktop) */}
      <aside className="hidden lg:flex w-72 flex-shrink-0 bg-white border-l border-slate-200 flex-col z-20">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center">
          <h3 className="font-black text-slate-400 text-xs uppercase tracking-widest">Exam Grid</h3>
          <span className="text-[10px] text-slate-500 font-bold">Page {gridPage + 1} of {Math.ceil(questions.length / ITEMS_PER_PAGE)}</span>
        </div>

        <div className="flex-1 p-4 grid grid-cols-5 gap-2 content-start overflow-y-auto">
          {gridQuestions.map((q, idx) => {
            const actualIdx = startIndex + idx;
            const isCurrent = actualIdx === currentIndex;
            const isAnswered = answers[q.id] !== undefined;
            const isFlagged = flags.has(q.id);

            return (
              <button
                key={q.id}
                onClick={() => navigateToQuestion(actualIdx)}
                className={`
                     relative h-10 rounded-lg text-xs font-black transition-all flex items-center justify-center border-2
                     ${isCurrent ? 'border-primary-600 scale-110 z-10 shadow-md ring-4 ring-primary-50' : 'border-transparent'}
                     ${!isAnswered && !isCurrent ? 'bg-slate-50 text-slate-400 border-slate-100' : ''}
                     ${isAnswered ? 'bg-green-600 text-white shadow-inner border-green-700' : ''}
                   `}
              >
                {actualIdx + 1}
                {isFlagged && (
                  <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white"></div>
                )}
              </button>
            );
          })}
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <button
            onClick={() => setGridPage(p => Math.max(0, p - 1))}
            disabled={gridPage === 0}
            className="p-2 text-black hover:text-primary-600 disabled:opacity-20"
            title="Previous page"
          >
            <i className="fas fa-chevron-left"></i>
          </button>
          <div className="flex space-x-1">
            <div className="w-1.5 h-1.5 rounded-full bg-slate-300"></div>
            <div className="w-1.5 h-1.5 rounded-full bg-primary-600"></div>
            <div className="w-1.5 h-1.5 rounded-full bg-slate-300"></div>
          </div>
          <button
            onClick={() => setGridPage(p => Math.min(Math.ceil(questions.length / ITEMS_PER_PAGE) - 1, p + 1))}
            disabled={gridPage >= Math.ceil(questions.length / ITEMS_PER_PAGE) - 1}
            className="p-2 text-black hover:text-primary-600 disabled:opacity-20"
            title="Next page"
          >
            <i className="fas fa-chevron-right"></i>
          </button>
        </div>
      </aside>

      {/* MOBILE GRID TOGGLE BUTTON */}
      <button
        onClick={() => setIsMobileMenuOpen(true)}
        className="lg:hidden fixed left-0 top-[30%] -translate-y-1/2 z-[40] w-10 h-16 bg-white/90 backdrop-blur-md border border-l-0 border-slate-200 rounded-r-2xl flex items-center justify-center text-primary-600 shadow-xl active:scale-90 transition-all shadow-primary-500/10 group"
        title="Open Question Grid"
      >
        <i className="fas fa-bars text-sm group-hover:translate-x-0.5 transition-transform"></i>
      </button>



      {/* BACKDROP FOR MOBILE MENU */}
      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-[55] bg-slate-900/20 backdrop-blur-sm transition-opacity" onClick={() => setIsMobileMenuOpen(false)}></div>
      )}

      {/* MOBILE MENU / GRID OVERLAY (Side Drawer) */}
      <div className={`lg:hidden fixed inset-y-0 left-0 z-[60] w-[85%] max-w-sm bg-white shadow-2xl flex flex-col transition-transform duration-300 transform ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-4 pt-[calc(1rem+env(safe-area-inset-top))] border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-black text-slate-400 text-xs uppercase tracking-widest">Question Grid</h3>
          <button onClick={() => setIsMobileMenuOpen(false)} className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-900" title="Close navigator">
            <i className="fas fa-chevron-left text-sm"></i>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-5 gap-2 content-start">
            {gridQuestions.map((q, idx) => {
              const actualIdx = startIndex + idx;
              const isCurrent = actualIdx === currentIndex;
              const isAnswered = answers[q.id] !== undefined;
              const isFlagged = flags.has(q.id);

              return (
                <button
                  key={q.id}
                  onClick={() => navigateToQuestion(actualIdx)}
                  className={`
                       relative h-12 rounded-xl text-xs font-black transition-all flex items-center justify-center border-2
                       ${isCurrent ? 'border-primary-600 scale-105 z-10 shadow-md ring-4 ring-primary-50' : 'border-transparent'}
                       ${!isAnswered && !isCurrent ? 'bg-slate-50 text-black border-slate-100' : ''}
                       ${isAnswered ? 'bg-green-600 text-white shadow-inner border-green-700' : ''}
                     `}
                >
                  {actualIdx + 1}
                  {isFlagged && (
                    <div className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-red-500 rounded-full border-2 border-white"></div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <button
            onClick={() => setGridPage(p => Math.max(0, p - 1))}
            disabled={gridPage === 0}
            className="p-3 bg-white border border-slate-200 rounded-xl text-black hover:text-primary-600 hover:border-primary-200 disabled:opacity-30 disabled:hover:border-slate-200 transition-all font-bold flex items-center justify-center shadow-sm"
            title="Previous Page"
          >
            <i className="fas fa-chevron-left"></i>
          </button>
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest flex flex-col items-center">
            <span>Page</span>
            <span className="text-slate-900">{gridPage + 1} / {Math.ceil(questions.length / ITEMS_PER_PAGE)}</span>
          </span>
          <button
            onClick={() => setGridPage(p => Math.min(Math.ceil(questions.length / ITEMS_PER_PAGE) - 1, p + 1))}
            disabled={gridPage >= Math.ceil(questions.length / ITEMS_PER_PAGE) - 1}
            className="p-3 bg-white border border-slate-200 rounded-xl text-black hover:text-primary-600 hover:border-primary-200 disabled:opacity-30 disabled:hover:border-slate-200 transition-all font-bold flex items-center justify-center shadow-sm"
            title="Next Page"
          >
            <i className="fas fa-chevron-right"></i>
          </button>
        </div>
      </div>

      {/* Final Submission Confirmation Modal */}
      {showSubmitConfirmation && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 sm:p-6">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowSubmitConfirmation(false)}></div>
          <Card className="max-w-md w-full p-8 sm:p-10 text-center relative z-10 border-none shadow-3xl animate-in zoom-in-95 duration-300">
            <div className="w-20 h-20 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-6 border-4 border-emerald-100">
              <i className="fas fa-check-double text-3xl"></i>
            </div>
            <h2 className="text-2xl font-black text-slate-900 mb-4">Confirm Submission</h2>
            <p className="text-slate-600 mb-8 leading-relaxed font-medium">
              Are you sure you want to finalize your submission? <br/>
              <span className="text-red-500 font-bold">You cannot change your answers after this action.</span>
            </p>
            <div className="flex flex-col gap-3">
              <button
                onClick={() => handleFinalSubmit()}
                disabled={submitting}
                className="w-full bg-emerald-600 text-white py-3 rounded-xl font-black uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-200 disabled:opacity-50"
              >
                {submitting ? 'Processing...' : 'Yes, Submit Now'}
              </button>
              <button
                onClick={() => setShowSubmitConfirmation(false)}
                disabled={submitting}
                className="w-full bg-slate-100 text-black py-3 rounded-xl font-black uppercase tracking-widest hover:bg-slate-200 transition-all"
              >
                Cancel & Review
              </button>
            </div>
          </Card>
        </div>
      )}

      {/* Unified Security Overlays */}
      {examStarted && !isTimeUp ? (
        <>
          {/* 1. Fullscreen Required Overlay */}
          {securityStatus === 'fullscreen_missing' && (
            <div className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900 backdrop-blur-3xl transition-all duration-500">
              <div className="max-w-md w-full p-8 lg:p-12 text-center text-white animate-in zoom-in-95 duration-300">
                <div className="w-20 h-20 lg:w-24 lg:h-24 bg-primary-600 text-white rounded-[1.5rem] lg:rounded-[2rem] flex items-center justify-center mx-auto mb-8 lg:mb-10 shadow-3xl shadow-primary-500/20 rotate-12">
                  <i className="fas fa-expand-wide text-3xl lg:text-4xl"></i>
                </div>
                <h2 className="text-3xl lg:text-4xl font-black mb-4 lg:mb-6 tracking-tight">Security Focus Required</h2>
                <p className="text-slate-300 text-base lg:text-lg mb-8 lg:mb-10 leading-relaxed font-medium">
                  Examination protocols require a secure, fullscreen environment to protect integrity.
                  {isMobile && <span className="block mt-4 text-primary-400 font-bold">Tapping below will hide the browser address bar.</span>}
                </p>
                <button
                  onClick={requestFullscreen}
                  className="w-full bg-white text-black py-4 lg:py-5 rounded-xl lg:rounded-2xl font-black text-base lg:text-lg hover:bg-slate-100 transition-all shadow-xl active:scale-95 flex items-center justify-center space-x-3"
                >
                  <i className="fas fa-desktop"></i>
                  <span>Enter Secure Mode</span>
                </button>
                <p className="mt-6 text-black text-[10px] uppercase font-bold tracking-widest leading-relaxed">
                  Exit detected on {new Date().toLocaleTimeString()}<br/>
                  Device restricted mode active
                </p>
              </div>
            </div>
          )}

          {/* 2. Tab Switch Violation Alert */}
          {securityStatus === 'tab_switch_alert' && (
            <div className="fixed inset-0 z-[550] flex items-center justify-center bg-red-600/90 backdrop-blur-md animate-in fade-in duration-300">
              <div className="max-w-lg w-full p-8 lg:p-12 text-center text-white">
                <div className="w-20 h-20 lg:w-24 lg:h-24 bg-white text-red-600 rounded-full flex items-center justify-center mx-auto mb-8 shadow-2xl animate-pulse">
                  <i className="fas fa-exclamation-triangle text-3xl lg:text-4xl"></i>
                </div>
                <h2 className="text-3xl lg:text-4xl font-black mb-4 uppercase tracking-tighter">Security Alert</h2>
                <p className="text-red-100 text-base lg:text-lg mb-8 font-medium">Navigation away from the examination window has been detected. This violation has been logged.</p>
                <div className="bg-white/10 p-5 rounded-2xl mb-10 border border-white/20 shadow-inner">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-red-100 mb-1">Violation Count</p>
                  <p className="text-4xl font-black">{violations}</p>
                </div>
                <button
                  onClick={() => setSecurityStatus('none')}
                  className="w-full bg-white text-red-600 py-4 lg:py-5 rounded-xl lg:rounded-2xl font-black text-base lg:text-lg hover:bg-slate-100 transition-all shadow-xl active:scale-95"
                >
                  Acknowledge & Resume
                </button>
              </div>
            </div>
          )}

          {/* 3. Screenshot/Privacy Overlay */}
          {(isContentBlurred || showScreenshotOverlay) && securityStatus === 'none' && (
            <div className="fixed inset-0 z-[400] flex items-center justify-center bg-slate-950/80 backdrop-blur-3xl animate-in fade-in duration-200">
              <div className="max-w-xs w-full p-8 text-center text-white">
                <div className="w-16 h-16 bg-slate-800 text-primary-400 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-2xl border border-slate-700">
                  <i className="fas fa-shield-halved text-2xl"></i>
                </div>
                <h2 className="text-xl font-bold mb-2">
                  {showScreenshotOverlay ? "Capture Blocked" : "Security Guard Active"}
                </h2>
                <p className="text-black text-[10px] leading-relaxed uppercase tracking-widest font-black">
                  {showScreenshotOverlay ? "Screen capturing is prohibited" : "Confidential Exam Content"}
                </p>
                <p className="mt-4 text-[10px] text-black font-bold italic">
                  Focus on the examination window. Session activity is being monitored.
                </p>
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* Watermark */}
      {examStarted && (quiz?.watermarkEnabled || quiz?.restrictScreenshot) && (
        <div className="fixed inset-0 z-[40] pointer-events-none overflow-hidden select-none opacity-[0.03]">
          {quiz?.movingWatermark ? (
            <div
              className="absolute flex flex-col items-center text-center text-3xl font-black text-slate-900 tracking-tighter uppercase italic transition-all duration-1000"
              style={{ transform: `translate(${watermarkPos.left}, ${watermarkPos.top})` }}
            >
              <div className="leading-none mb-1">{profile?.displayName}</div>
              <div className="text-xl leading-none opacity-80">{profile?.email}</div>
            </div>
          ) : (
            <div className="absolute inset-0 grid grid-cols-3 grid-rows-5 gap-y-32 gap-x-20 transform -rotate-45 scale-150">
              {Array.from({ length: 15 }).map((_, i) => (
                <div key={i} className="flex flex-col items-start text-2xl font-black text-slate-900 tracking-tighter uppercase italic">
                  <div className="leading-none text-center w-full">{profile?.displayName}</div>
                  <div className="text-sm leading-none opacity-70 mt-1 text-center w-full">{profile?.email}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Session Paused Overlay */}
      {quiz?.status === 'paused' && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-md z-[120] flex items-center justify-center p-6 text-center animate-in fade-in duration-500">
          <div className="max-w-md w-full bg-white p-10 rounded-[3rem] shadow-2xl">
            <div className="w-20 h-20 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-6 border-4 border-amber-100 animate-pulse">
              <i className="fas fa-pause text-3xl"></i>
            </div>
            <h2 className="text-3xl font-black text-slate-900 mb-2">Session Paused</h2>
            <p className="text-slate-600 font-medium mb-8">The administrator has temporarily paused this examination session. Please wait for the session to be resumed.</p>
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-slate-50 rounded-full text-slate-500 text-[10px] font-black uppercase tracking-widest">
              <div className="w-2 h-2 bg-amber-500 rounded-full animate-ping"></div>
              Waiting for Admin
            </div>
          </div>
        </div>
      )}

      {/* Global Time's Up */}
      {isTimeUp && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/90 backdrop-blur-md">
          <div className="max-w-md w-full p-12 text-center text-white animate-in zoom-in-95 duration-500">
            <div className="w-24 h-24 bg-red-500 text-white rounded-full flex items-center justify-center mx-auto mb-8 shadow-2xl animate-bounce">
              <i className="fas fa-hourglass-end text-4xl"></i>
            </div>
            <h2 className="text-4xl font-black mb-4 tracking-tight">Time's Up</h2>
            <p className="text-slate-300 text-lg mb-8 leading-relaxed">Your examination session has concluded. We are securely synchronizing your final responses...</p>
            <div className="flex items-center justify-center space-x-2">
              <div className="w-2 h-2 bg-primary-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
              <div className="w-2 h-2 bg-primary-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
              <div className="w-2 h-2 bg-primary-500 rounded-full animate-bounce"></div>
            </div>
          </div>
        </div>
      )}
    </div>
    )}
    </>
  );
};

export default QuizRoom;
