import React, { useEffect, useState, useMemo, useRef } from 'react';
import { Link, useParams, Navigate, useNavigate } from 'react-router-dom';
import { Navbar, Container, Card, Modal } from '../ui/Layout';
import { quizService } from '../services/quizService';
import { userService } from '../services/userService';
import { submissionService } from '../services/submissionService';
import { adminService } from '../services/adminService';
import { membershipService } from '../services/membershipService';
import { Quiz, UserProfile, Submission } from '../core/types';
import { useAuth } from '../auth/AuthProvider';
import { institutionService, Institution } from '../services/institutionService';
import { generateStudentInfoPDF } from '../utils/pdfGenerator';

interface LevelManagementProps {
   embedded?: boolean;
   institutionName?: string;
   level?: string;
   onLevelChange?: (level?: string) => void;
}

const LevelManagement: React.FC<LevelManagementProps> = ({
   embedded = false,
   institutionName: embeddedInstitutionName,
   level: embeddedLevel,
   onLevelChange
}) => {
    const routeParams = useParams<{ level?: string, institutionName?: string, view?: string }>();
    const institutionName = embedded ? embeddedInstitutionName : routeParams.institutionName;
    const levelParam = embedded ? embeddedLevel : routeParams.level;
    const navigate = useNavigate();
    const [selectedLevel, setSelectedLevel] = useState<string>(levelParam || ''); // Default to empty to trigger selection view if no levelParam
    const PageWrapper = embedded ? React.Fragment : Container;
   const level = selectedLevel; // Alias for compatibility with existing logic
   const { profile } = useAuth();
   const [quizzes, setQuizzes] = useState<Quiz[]>([]);
   const [students, setStudents] = useState<UserProfile[]>([]);
   const [submissions, setSubmissions] = useState<Submission[]>([]);
   const [institutions, setInstitutions] = useState<Institution[]>([]);
   const [loading, setLoading] = useState(true);
   const [searchQuery, setSearchQuery] = useState('');
   const [programFilter, setProgramFilter] = useState<string>('all');
   const [draftProgramFilter, setDraftProgramFilter] = useState<string>('all');
   const [isRegistryFilterOpen, setIsRegistryFilterOpen] = useState(false);
   const [embeddedView, setEmbeddedView] = useState<'modules' | 'registry'>('modules');
   const registryFilterRef = useRef<HTMLDivElement>(null);
   const promoteAllInProgressRef = useRef(false);
   const [promotingAll, setPromotingAll] = useState(false);
   
   // Quiz Modal State
   const [showModal, setShowModal] = useState(false);
   const [editingQuiz, setEditingQuiz] = useState<Quiz | null>(null);
   
   // Confirmation Modal State
   const [confirmModal, setConfirmModal] = useState<{
      title: string;
      message: string;
      onConfirm: () => void;
      variant?: 'danger' | 'info' | 'success';
      confirmText?: string;
   } | null>(null);
   
   // Form State (Same as QuizManagement)
   const [subjectTitle, setSubjectTitle] = useState('');
   const [title, setTitle] = useState('');
   const [desc, setDesc] = useState('');
   const [time, setTime] = useState(30);
   const [optionsCount, setOptionsCount] = useState(4);
   const [lockCode, setLockCode] = useState('');
   const [restrictScreenshot, setRestrictScreenshot] = useState(false);
   const [restrictCopyPaste, setRestrictCopyPaste] = useState(false);
   const [restrictTabSwitch, setRestrictTabSwitch] = useState(false);
   const [enforceFullscreen, setEnforceFullscreen] = useState(false);
   const [disableTextSelection, setDisableTextSelection] = useState(false);
   const [disableRightClick, setDisableRightClick] = useState(false);
   const [watermarkEnabled, setWatermarkEnabled] = useState(false);
   const [movingWatermark, setMovingWatermark] = useState(false);
   const [blurOnTabLeave, setBlurOnTabLeave] = useState(false);
   const [shuffleQuestions, setShuffleQuestions] = useState(false);
   const [shuffleOptions, setShuffleOptions] = useState(false);
   const [showResults, setShowResults] = useState(true);
   const [availableFrom, setAvailableFrom] = useState('');
   const [availableUntil, setAvailableUntil] = useState('');
   const [selectedInstitution, setSelectedInstitution] = useState('');
   const [allowedUsers, setAllowedUsers] = useState('');
   const [questionsPerPage, setQuestionsPerPage] = useState(1);
   const [minSubmissionPercentage, setMinSubmissionPercentage] = useState<number>(0);
   const [defaultMarkPerQuestion, setDefaultMarkPerQuestion] = useState<number>(1);
   const [allowedPrograms, setAllowedPrograms] = useState<string[]>([]);

   const effectivePerm = adminService.getEffectivePermission(profile);
   const canManage = institutionName 
      ? adminService.canManageInstitution(profile, decodeURIComponent(institutionName))
      : (level ? adminService.canManageLevel(profile, level) : false);
   const canWrite = adminService.canWrite(profile);
   const isSuperAdmin = effectivePerm === 'super_admin';


   useEffect(() => {
      // Sync selectedLevel with levelParam, including resetting to '' if levelParam is missing
      if (levelParam !== selectedLevel) {
         setSelectedLevel(levelParam || '');
      }
   }, [levelParam, selectedLevel]);

   useEffect(() => {
      if (!level && !institutionName) return;

      const unsubQuizzes = quizService.subscribeToQuizzes((data) => {
         setQuizzes(data.filter(q => {
            // Filter by Level
            const quizLevel = q.level || '';
            const targetLevel = level || '';
            
            // If we're on the institution selection page (no specific level), load all for the institution
            // If we're on a specific level page, filter strictly
            const matchesLevel = !targetLevel 
               ? true 
               : targetLevel.toLowerCase() === 'candidate' 
                  ? (quizLevel.toLowerCase() === 'candidate' || quizLevel === '400')
                  : (quizLevel.toLowerCase() === targetLevel.toLowerCase());
            
            if (!matchesLevel) return false;

            // Filter by Institution
            if (institutionName) {
               const decodedInst = decodeURIComponent(institutionName).trim().toLowerCase();
               return (q.institution || '').trim().toLowerCase() === decodedInst;
            }
            return true;
         }));
         setLoading(false);
      });

      const unsubUsers = userService.subscribeToUsers((data) => {
         setStudents(data.filter(u => {
            if (u.role !== 'student') return false;
            
            // Filter by Level
            const userLevel = u.level || '100';
            const targetLevel = level || '';
            
            // If we're on the institution selection page (no specific level), load all for the institution
            // If we're on a specific level page, filter strictly
            const matchesLevel = !targetLevel
               ? true
               : targetLevel.toLowerCase() === 'candidate'
                  ? (userLevel.toLowerCase() === 'candidate' || userLevel === '400')
                  : (userLevel.toLowerCase() === targetLevel.toLowerCase());
            
            if (!matchesLevel) return false;

            // Filter by Institution
            if (institutionName) {
               const decodedInst = decodeURIComponent(institutionName).trim().toLowerCase();
               return (u.institution || '').trim().toLowerCase() === decodedInst;
            }
            return true;
         }));
      });

      const unsubSubs = submissionService.subscribeToAllSubmissions((data) => {
         setSubmissions(data);
      });

      const decodedInstitution = institutionName ? decodeURIComponent(institutionName) : '';

      const unsubInst = institutionService.subscribeToInstitutions(setInstitutions);

      return () => {
         unsubQuizzes();
         unsubUsers();
         unsubSubs();
         unsubInst();
      };
   }, [level, institutionName]);

   useEffect(() => {
      if (!isRegistryFilterOpen) return;

      const handlePointerDown = (event: PointerEvent) => {
         if (event.target instanceof Node && !registryFilterRef.current?.contains(event.target)) {
            setIsRegistryFilterOpen(false);
         }
      };
      const handleKeyDown = (event: KeyboardEvent) => {
         if (event.key === 'Escape') setIsRegistryFilterOpen(false);
      };

      document.addEventListener('pointerdown', handlePointerDown);
      document.addEventListener('keydown', handleKeyDown);
      return () => {
         document.removeEventListener('pointerdown', handlePointerDown);
         document.removeEventListener('keydown', handleKeyDown);
      };
   }, [isRegistryFilterOpen]);

   // Only redirect for old /admin/level/:level routes with invalid levels
   if (!institutionName && (!level || !['100', '200', '300', 'Candidate'].includes(level))) {
      return <Navigate to="/admin" replace />;
   }

   if (!canManage) {
      return (
         <div className={embedded ? '' : 'min-h-screen bg-slate-50'}>
            {!embedded && <Navbar />}
            <PageWrapper>
               <div className="flex flex-col items-center justify-center py-32">
                  
                   <h1 className="text-2xl font-bold text-black mb-2">
                      {institutionName ? decodeURIComponent(institutionName) : (level ? `Level ${level}` : 'Access')} — Access Denied
                   </h1>
                   <p className="text-black">You don't have permission to manage this {institutionName ? 'institution' : 'level'}.</p>
                  {!embedded && (
                     <Link to="/admin" className="mt-6 text-primary-600 font-bold hover:underline">
                        Back to Dashboard
                     </Link>
                  )}
               </div>
            </PageWrapper>
         </div>
      );
   }

   const levelQuizzes = quizzes;
   const publishedCount = levelQuizzes.filter(q => q.published).length;

   // Get submissions for quizzes at this level
   const levelQuizIds = new Set(levelQuizzes.map(q => q.id));
   const levelSubmissions = submissions.filter(s => levelQuizIds.has(s.quizId));
   const completedSubmissions = levelSubmissions.filter(s => s.status === 'completed');
   const avgScore = completedSubmissions.length > 0
      ? Math.round((completedSubmissions.reduce((a, s) => a + ((s.correctCount !== undefined && s.totalQuestions) ? (s.correctCount / s.totalQuestions) : (s.score / s.totalPossible)), 0) / completedSubmissions.length) * 100)
      : 0;


   const handlePromoteStudent = async (student: UserProfile) => {
      if (student.level === 'Candidate') return;
      
      let nextLevel = '';
      if (student.level === '300') {
         nextLevel = 'Candidate';
      } else {
         const currentLevelNum = parseInt(student.level || '100');
         nextLevel = (currentLevelNum + 100).toString();
      }

      const nextLevelLabel = nextLevel === 'Candidate' ? 'Candidate' : `Level ${nextLevel}`;
      
      setConfirmModal({
         title: "Promote Student",
         message: `Are you sure you want to promote ${student.displayName} to ${nextLevelLabel}? They will be marked as UNPAID for the new level and will need to purchase access.`,
         variant: 'info',
         confirmText: "Promote Now",
         onConfirm: async () => {
            try {
               setConfirmModal(null);
               await userService.updateUserProfile(student.uid, { 
                  level: nextLevel,
                  membershipStatus: 'pending',
                  paid: false
               });
               await adminService.logAction(
                  profile!.uid,
                  profile!.displayName,
                  'PROMOTE_STUDENT',
                  `Promoted ${student.displayName} to ${nextLevelLabel} (Reset to Unpaid)`,
                  level
               );
            } catch (err) {
               alert("Failed to promote student.");
            }
         }
      });
   };

   const handleDemoteStudent = async (student: UserProfile) => {
      if (student.level === '100') return;
      
      let prevLevel = '';
      if (student.level === 'Candidate') {
         prevLevel = '300';
      } else {
         const currentLevelNum = parseInt(student.level || '100');
         prevLevel = (currentLevelNum - 100).toString();
      }

      const prevLevelLabel = `Level ${prevLevel}`;
      
      setConfirmModal({
         title: "Demote Student",
         message: `Are you sure you want to demote ${student.displayName} to ${prevLevelLabel}? We will check their payment history to see if they previously paid for this level.`,
         variant: 'danger',
         confirmText: "Demote Now",
         onConfirm: async () => {
            try {
               setConfirmModal(null);
               
               // Check if they previously paid for this level
               const hasPaid = await membershipService.hasPaidForLevel(student.uid, prevLevel);
               
               await userService.updateUserProfile(student.uid, { 
                  level: prevLevel,
                  membershipStatus: hasPaid ? 'active' : 'pending',
                  paid: hasPaid
               });

               await adminService.logAction(
                  profile!.uid,
                  profile!.displayName,
                  'DEMOTE_STUDENT',
                  `Demoted ${student.displayName} to ${prevLevelLabel} (${hasPaid ? 'Access Restored' : 'Remains Unpaid'})`,
                  level
               );
            } catch (err) {
               alert("Failed to demote student.");
            }
         }
      });
   };

    const handlePromoteAll = async () => {
       if (!isSuperAdmin || promotingAll || promoteAllInProgressRef.current || level === 'Candidate' || students.length === 0) return;
       
       let nextLevel = '';
       if (level === '300') {
          nextLevel = 'Candidate';
       } else {
          nextLevel = (parseInt(level) + 100).toString();
       }

       const currentLevelLabel = level === 'Candidate' ? 'Candidate' : `Level ${level}`;
       const nextLevelLabel = nextLevel === 'Candidate' ? 'Candidate' : `Level ${nextLevel}`;
       const studentsToPromote = [...students];
       
       setConfirmModal({
          title: "Bulk Promotion",
          message: `Promote all ${studentsToPromote.length} students from ${currentLevelLabel} to ${nextLevelLabel}? All promoted students will be marked unpaid and need to purchase access for the new level.`,
          variant: 'danger',
          confirmText: `Promote ${studentsToPromote.length} Students`,
          onConfirm: async () => {
             if (promoteAllInProgressRef.current) return;
             promoteAllInProgressRef.current = true;
             setConfirmModal(null);
             setPromotingAll(true);
             try {
                const results = await Promise.all(studentsToPromote.map(u =>
                   userService.updateUserProfile(u.uid, { 
                      level: nextLevel,
                      membershipStatus: 'pending',
                      paid: false
                   })
                ));
                alert(`Success! ${results.length} students promoted and reset to unpaid.`);
             } catch (err) {
                console.error(err);
                alert("Promotion failed for one or more students.");
             } finally {
                promoteAllInProgressRef.current = false;
                setPromotingAll(false);
             }
          }
       });
    };

   const handleActivateStudent = async (student: UserProfile) => {
      setConfirmModal({
         title: "Activate Student",
         message: `Are you sure you want to manually activate ${student.displayName}? This will grant them full access to Level ${level} content.`,
         variant: 'info',
         confirmText: "Activate Now",
         onConfirm: async () => {
            try {
               setConfirmModal(null);
               await userService.updateUserProfile(student.uid, { membershipStatus: 'active' });
               await adminService.logAction(
                  profile!.uid,
                  profile!.displayName,
                  'ACTIVATE_STUDENT',
                  `Manually activated ${student.displayName} in Level ${level}`,
                  level
               );
            } catch (err) {
               alert("Failed to activate student.");
            }
         }
      });
   };

   const handleViewStudentInfo = (student: UserProfile) => {
      generateStudentInfoPDF(student);
   };

   const handleBlockToggle = async (student: UserProfile) => {
      const newStatus = !student.isBlocked;
      const actionLabel = newStatus ? 'Block' : 'Unblock';
      
      setConfirmModal({
         title: `${actionLabel} Student`,
         message: `Are you sure you want to ${actionLabel.toLowerCase()} ${student.displayName}? They will ${newStatus ? 'no longer' : 'once again'} be able to access their dashboard.`,
         variant: newStatus ? 'danger' : 'info',
         confirmText: `Confirm ${actionLabel}`,
         onConfirm: async () => {
            try {
               setConfirmModal(null);
               await userService.updateUserProfile(student.uid, { isBlocked: newStatus });
               await adminService.logAction(
                  profile!.uid,
                  profile!.displayName,
                  `${newStatus ? 'BLOCK' : 'UNBLOCK'}_STUDENT`,
                  `${newStatus ? 'Blocked' : 'Unblocked'} ${student.displayName} in Level ${level}`,
                  level
               );
            } catch (err) {
               alert("Failed to update student status.");
            }
         }
      });
   };

   const handleDeleteUser = async (student: UserProfile) => {
      setConfirmModal({
         title: "Delete Student Profile",
         message: `DANGER: You are about to PERMANENTLY delete ${student.displayName}. This will remove their account and all their examination history. This cannot be undone.`,
         variant: 'danger',
         confirmText: "Delete Permanently",
         onConfirm: async () => {
            try {
               setConfirmModal(null);
               await userService.deleteUserData(student.uid);
               await adminService.logAction(
                  profile!.uid,
                  profile!.displayName,
                  'DELETE_STUDENT',
                  `Permanently deleted student profile: ${student.displayName} (${student.email})`,
                  level
               );
            } catch (err) {
               alert("Failed to delete student.");
            }
         }
      });
   };

   // Quiz Actions
   const handleOpenCreate = () => {
      setEditingQuiz(null);
      resetForm();
      // Auto-set institution when creating from institution page
      if (institutionName) setSelectedInstitution(institutionName);
      setShowModal(true);
   };

   const handleOpenEdit = (quiz: Quiz) => {
      setEditingQuiz(quiz);
      setSubjectTitle(quiz.subjectTitle || '');
      setTitle(quiz.title);
      setDesc(quiz.description);
      setAllowedPrograms(quiz.allowedPrograms || []);
      setTime(quiz.timeLimit);
      setOptionsCount(quiz.defaultOptionsCount || 4);
      setLockCode(quiz.lockCode || '');
      setRestrictScreenshot(!!quiz.restrictScreenshot);
      setRestrictCopyPaste(!!quiz.restrictCopyPaste);
      setRestrictTabSwitch(!!quiz.restrictTabSwitch);
      setEnforceFullscreen(!!quiz.enforceFullscreen);
      setDisableTextSelection(!!quiz.disableTextSelection);
      setDisableRightClick(!!quiz.disableRightClick);
      setWatermarkEnabled(!!quiz.watermarkEnabled);
      setMovingWatermark(!!quiz.movingWatermark);
      setBlurOnTabLeave(!!quiz.blurOnTabLeave);
      setShuffleQuestions(!!quiz.shuffleQuestions);
      setShuffleOptions(!!quiz.shuffleOptions);
      setShowResults(quiz.showResults ?? true);
      setAvailableFrom(quiz.availableFrom ? new Date(quiz.availableFrom).toISOString().slice(0, 16) : '');
      setAvailableUntil(quiz.availableUntil ? new Date(quiz.availableUntil).toISOString().slice(0, 16) : '');
      setSelectedInstitution(quiz.institution || '');
      setAllowedUsers(quiz.allowedUsers ? quiz.allowedUsers.join(', ') : '');
      setQuestionsPerPage(quiz.questionsPerPage || 0);
      setMinSubmissionPercentage(quiz.minSubmissionPercentage || 0);
      setDefaultMarkPerQuestion(quiz.defaultMarkPerQuestion || 1);
      setShowModal(true);
   };

   const handleSubmitQuiz = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!profile || !level) return;
      try {
         const quizData = {
            subjectTitle,
            title,
            description: desc,
            allowedPrograms,
            timeLimit: time,
            defaultOptionsCount: optionsCount,
            lockCode: lockCode.trim() || "",
            restrictScreenshot,
            restrictCopyPaste,
            restrictTabSwitch,
            enforceFullscreen,
            disableTextSelection,
            disableRightClick,
            watermarkEnabled,
            movingWatermark,
            blurOnTabLeave,
            showResults,
            availableFrom: availableFrom ? new Date(availableFrom).getTime() : undefined,
            availableUntil: availableUntil ? new Date(availableUntil).getTime() : undefined,
            institution: institutionName ? decodeURIComponent(institutionName) : (selectedInstitution || ""),
            level: level, // Locked to current level
            allowedUsers: allowedUsers ? allowedUsers.split(',').map(email => email.trim()).filter(Boolean) : [],
            questionsPerPage: Number(questionsPerPage) || 0,
            shuffleQuestions,
            shuffleOptions,
            minSubmissionPercentage: Number(minSubmissionPercentage) || 0,
            defaultMarkPerQuestion: Number(defaultMarkPerQuestion) || 1
         };

         let quizId = editingQuiz?.id;
         if (editingQuiz) {
            await quizService.updateQuiz(editingQuiz.id, quizData);
            await adminService.logAction(profile.uid, profile.displayName, 'Updated Quiz', `Updated quiz "${title}" in Level ${level}`, level);
         } else {
            quizId = await quizService.createQuiz(quizData, profile.uid);
            await adminService.logAction(profile.uid, profile.displayName, 'Created Quiz', `Created new quiz "${title}" in Level ${level}`, level);
         }

         setShowModal(false);
         resetForm();

         if (quizId) {
            navigate(`/admin/questions/${quizId}`);
         }
      } catch (err) {
         alert("Error saving quiz.");
      }
   };

   const resetForm = () => {
      setSubjectTitle('');
      setTitle('');
      setDesc('');
      setTime(30);
      setOptionsCount(4);
      setLockCode('');
      setRestrictScreenshot(false);
      setRestrictCopyPaste(false);
      setRestrictTabSwitch(false);
      setEnforceFullscreen(false);
      setDisableTextSelection(false);
      setDisableRightClick(false);
      setWatermarkEnabled(false);
      setMovingWatermark(false);
      setBlurOnTabLeave(false);
      setShowResults(true);
      setAvailableFrom('');
      setAvailableUntil('');
      setSelectedInstitution(institutionName || '');
      setAllowedUsers('');
      setQuestionsPerPage(1);
      setShuffleQuestions(false);
      setShuffleOptions(false);
      setMinSubmissionPercentage(0);
      setDefaultMarkPerQuestion(1);
      setAllowedPrograms([]);
   };

   const togglePublish = async (quiz: Quiz) => {
      const isPublishing = !quiz.published;
      await quizService.updateQuiz(quiz.id, {
         published: isPublishing,
         status: isPublishing ? 'active' : 'draft'
      });
      await adminService.logAction(profile!.uid, profile!.displayName, isPublishing ? 'Published Quiz' : 'Unpublished Quiz', `${isPublishing ? 'Published' : 'Unpublished'} quiz "${quiz.title}" in Level ${level}`, level!);
   };

   const handleDeleteQuiz = async (quizId: string, quizTitle: string) => {
      setConfirmModal({
         title: "Delete Examination Module",
         message: `PERMANENT DELETION WARNING: This action will remove "${quizTitle}" and all associated questions and student grades. This cannot be undone.`,
         variant: 'danger',
         confirmText: "Delete Module",
         onConfirm: async () => {
            try {
               setConfirmModal(null);
               setLoading(true);
               await quizService.deleteQuiz(quizId);
               await adminService.logAction(
                  profile!.uid,
                  profile!.displayName,
                  'DELETE_QUIZ',
                  `Deleted quiz module: "${quizTitle}" from Level ${level}`,
                  level
               );
            } catch (err) {
               console.error("Deletion failed:", err);
               alert("Failed to delete the module.");
            } finally {
               setLoading(false);
            }
         }
      });
   };



    const displayStudents = useMemo(() => {
        let results = students.filter(s => {
            const search = searchQuery.trim().toLowerCase();
            return (
                (s.displayName || "").toLowerCase().includes(search) ||
                (s.email || "").toLowerCase().includes(search)
            );
        });

        if (programFilter !== 'all') {
            results = results.filter(s => (
                programFilter === 'Unassigned'
                    ? !s.program?.trim()
                    : s.program?.trim() === programFilter
            ));
        }

        return results;
    }, [students, searchQuery, programFilter]);

    const allPrograms = useMemo(() => {
        const programs = new Set<string>();
        students.forEach(student => {
            const program = student.program?.trim();
            if (program) programs.add(program);
            else programs.add('Unassigned');
        });
        return Array.from(programs).sort((a, b) => a.localeCompare(b));
    }, [students]);

    const studentGroups = useMemo(() => {
        const groups = new Map<string, UserProfile[]>();
        displayStudents.forEach(student => {
            const program = student.program?.trim() || 'Unassigned';
            const group = groups.get(program) || [];
            group.push(student);
            groups.set(program, group);
        });
        return Array.from(groups.entries()).sort(([a], [b]) => {
            if (a === 'Unassigned') return 1;
            if (b === 'Unassigned') return -1;
            return a.localeCompare(b);
        });
    }, [displayStudents]);

    const isRegistryView = embedded
        ? embeddedView === 'registry'
        : routeParams.view === 'registry';
    const levelRoute = institutionName
        ? `/admin/institution/${encodeURIComponent(decodeURIComponent(institutionName))}/level/${level}`
        : `/admin/level/${level}`;

    const openRegistry = () => {
        setSearchQuery('');
        setProgramFilter('all');
        setDraftProgramFilter('all');
        if (embedded) {
            setEmbeddedView('registry');
        } else {
            navigate(`${levelRoute}/registry`);
        }
    };

    const backToModules = () => {
        setSearchQuery('');
        setProgramFilter('all');
        setDraftProgramFilter('all');
        if (embedded) {
            setEmbeddedView('modules');
        } else {
            navigate(levelRoute);
        }
    };

    const applyRegistryFilters = () => {
        setProgramFilter(draftProgramFilter);
        setIsRegistryFilterOpen(false);
    };

    const resetRegistryFilters = () => {
        setProgramFilter('all');
        setDraftProgramFilter('all');
        setSearchQuery('');
        setIsRegistryFilterOpen(false);
    };

    const levelOptions = ['100', '200', '300', 'Candidate'];
    const getLevelStudentCount = (levelOption: string) => students.filter(student => {
        const studentLevel = (student.level || '100').toLowerCase();
        const targetLevel = levelOption.toLowerCase();
        if (targetLevel === 'candidate') return studentLevel === 'candidate' || studentLevel === '400';
        return studentLevel === targetLevel || studentLevel.includes(targetLevel);
    }).length;
    const selectLevel = (levelOption: string) => {
        if (embedded) {
            setSelectedLevel(levelOption);
            onLevelChange?.(levelOption);
        } else {
            navigate(`/admin/institution/${institutionName}/level/${levelOption}`);
        }
    };

    // Step 1: Level Selection View
    if (institutionName && !levelParam) {
        return (
            <div className={embedded ? '' : 'min-h-screen bg-slate-50'}>
                {!embedded && <Navbar />}
                <PageWrapper>
                    <div className={embedded ? 'mb-6' : 'mb-4'}>
                        {!embedded && (
                            <Link to="/admin" className="text-primary-600 text-sm font-bold flex items-center mb-4 hover:translate-x-[-4px] transition-all w-fit">
                                <i className="fas fa-arrow-left mr-2"></i>
                                Back to Dashboard
                            </Link>
                        )}
                        {embedded && (
                            <h1 className="text-xl font-black tracking-tight text-slate-900">
                                {decodeURIComponent(institutionName)}
                            </h1>
                        )}
                    </div>

                    <div className="overflow-x-auto rounded-md border border-slate-300 bg-white">
                        <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                            <thead>
                                <tr className="bg-slate-100 text-slate-700">
                                    {['#', 'Academic level', 'Students', 'Action'].map(heading => (
                                        <th key={heading} scope="col" className="border border-slate-300 px-3 py-2.5 text-[10px] font-black uppercase tracking-wide">
                                            {heading}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {levelOptions.map((lvl, index) => (
                                    <tr key={lvl} className="odd:bg-white even:bg-slate-50 hover:bg-sky-50">
                                        <td className="w-12 border border-slate-200 px-3 py-2.5 text-right tabular-nums text-slate-500">{index + 1}</td>
                                        <td className="border border-slate-200 px-3 py-2.5 font-semibold text-slate-900">
                                            {lvl === 'Candidate' ? lvl : `Level ${lvl}`}
                                        </td>
                                        <td className="border border-slate-200 px-3 py-2.5 tabular-nums text-slate-700">{getLevelStudentCount(lvl)}</td>
                                        <td className="border border-slate-200 px-3 py-2.5">
                                            <button type="button" onClick={() => selectLevel(lvl)} className="font-semibold text-primary-700 hover:underline">
                                                Manage
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </PageWrapper>
            </div>
        );
    }

   if (isRegistryView) {
      const registryColumnCount = isSuperAdmin ? 8 : 7;
      return (
         <div className={embedded ? '' : 'min-h-screen bg-slate-50'}>
            {!embedded && <Navbar />}
            <PageWrapper>
               <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                  <button
                     type="button"
                     onClick={backToModules}
                     className="mb-3 flex w-fit items-center text-sm font-bold text-primary-700 hover:underline"
                  >
                     <i className="fas fa-arrow-left mr-2" aria-hidden="true"></i>
                     Back to modules
                  </button>
                  <h1 className="text-xl font-black tracking-tight text-slate-900">Student Registry</h1>
                  <p className="mt-1 text-sm text-slate-600">
                     {institutionName ? `${decodeURIComponent(institutionName)} · ` : ''}{level === 'Candidate' ? 'Candidate' : `Level ${level}`}
                  </p>
                  </div>
                  {isSuperAdmin && level !== 'Candidate' && students.length > 0 && (
                     <button
                        type="button"
                        onClick={handlePromoteAll}
                        disabled={promotingAll}
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2.5 text-xs font-black uppercase tracking-wide text-white shadow-sm transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
                     >
                        <i className={`fas ${promotingAll ? 'fa-spinner fa-spin' : 'fa-arrow-up'}`} aria-hidden="true"></i>
                        {promotingAll ? 'Processing promotion...' : 'Promote all students'}
                     </button>
                  )}
               </div>

               <div ref={registryFilterRef} className="relative mb-3 w-full sm:max-w-xl">
                  <div className="flex items-center rounded-xl border border-slate-300 bg-white shadow-sm transition focus-within:ring-2 focus-within:ring-primary-500">
                     <i className="fas fa-search ml-4 text-xs text-slate-400" aria-hidden="true"></i>
                     <input
                        type="search"
                        value={searchQuery}
                        onChange={event => setSearchQuery(event.target.value)}
                        placeholder="Search student name or email"
                        aria-label="Search students by name or email"
                        className="min-w-0 flex-1 border-0 bg-transparent px-3 py-3 text-sm outline-none focus:ring-0"
                     />
                     <button
                        type="button"
                        onClick={() => {
                           setDraftProgramFilter(programFilter);
                           setIsRegistryFilterOpen(open => !open);
                        }}
                        aria-label={`Program filters${programFilter !== 'all' ? ', active' : ''}`}
                        aria-expanded={isRegistryFilterOpen}
                        className={`relative mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                           isRegistryFilterOpen ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-100'
                        }`}
                     >
                        <i className="fas fa-filter text-sm" aria-hidden="true"></i>
                        {programFilter !== 'all' && (
                           <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary-600" aria-hidden="true"></span>
                        )}
                     </button>
                  </div>

                  {isRegistryFilterOpen && (
                     <div className="absolute left-0 right-0 z-30 mt-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xl animate-in fade-in slide-in-from-top-2 duration-150 sm:left-auto sm:right-0 sm:w-80">
                        <label className="block text-xs font-semibold text-slate-600">
                           Program
                           <select
                              value={draftProgramFilter}
                              onChange={event => setDraftProgramFilter(event.target.value)}
                              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
                           >
                              <option value="all">All programs</option>
                              {allPrograms.map(program => (
                                 <option key={program} value={program}>{program}</option>
                              ))}
                           </select>
                        </label>
                        <div className="mt-4 flex flex-col-reverse gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:justify-between">
                           <button
                              type="button"
                              onClick={resetRegistryFilters}
                              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                           >
                              Reset filters
                           </button>
                           <button
                              type="button"
                              onClick={applyRegistryFilters}
                              className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-primary-700"
                           >
                              Apply filter
                           </button>
                        </div>
                     </div>
                  )}
               </div>

               <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                  <span>Student records</span>
                  <span>{displayStudents.length} of {students.length}</span>
               </div>

               <Card className="overflow-hidden border border-slate-300 shadow-sm">
                  <div className="max-h-[70vh] overflow-auto">
                     <table className="w-full min-w-[1100px] border-collapse text-left text-xs">
                        <thead>
                           <tr className="bg-slate-100 text-slate-700">
                              {['#', 'Student', 'Email', 'Phone', 'Joined', 'Payment', 'Account status', ...(isSuperAdmin ? ['Actions'] : [])].map(heading => (
                                 <th key={heading} scope="col" className="sticky top-0 z-10 border border-slate-300 bg-slate-100 px-3 py-3 text-[10px] font-black uppercase tracking-wide">
                                    {heading}
                                 </th>
                              ))}
                           </tr>
                        </thead>
                        <tbody>
                           {loading ? (
                              <tr>
                                 <td colSpan={registryColumnCount} className="border border-slate-200 px-4 py-10 text-center text-slate-500">Loading student records...</td>
                              </tr>
                           ) : displayStudents.length === 0 ? (
                              <tr>
                                 <td colSpan={registryColumnCount} className="border border-slate-200 px-4 py-10 text-center text-slate-500">
                                    {students.length === 0 ? 'No students found for this institution and level.' : 'No students match your search or filter.'}
                                 </td>
                              </tr>
                           ) : (
                              studentGroups.map(([program, programStudents]) => (
                                 <React.Fragment key={program}>
                                    <tr>
                                       <th colSpan={registryColumnCount} className="border border-slate-300 bg-slate-100 px-3 py-2 text-left text-[10px] font-black uppercase tracking-wide text-slate-700">
                                          {program} <span className="ml-1 font-semibold text-slate-500">({programStudents.length})</span>
                                       </th>
                                    </tr>
                                    {[...programStudents]
                                       .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''))
                                       .map((student, index) => (
                                          <tr key={student.uid} className={`odd:bg-white even:bg-slate-50 hover:bg-sky-50 ${student.isBlocked ? 'text-red-900' : 'text-slate-800'}`}>
                                             <td className="w-12 border border-slate-200 px-3 py-2.5 text-right tabular-nums text-slate-500">{index + 1}</td>
                                             <td className="border border-slate-200 px-3 py-2.5 font-semibold">{student.displayName || 'Unnamed User'}</td>
                                             <td className="border border-slate-200 px-3 py-2.5">{student.email || '—'}</td>
                                             <td className="border border-slate-200 px-3 py-2.5">{student.phoneNumber || '—'}</td>
                                             <td className="whitespace-nowrap border border-slate-200 px-3 py-2.5">{student.createdAt ? new Date(student.createdAt).toLocaleDateString() : 'Legacy'}</td>
                                             <td className="border border-slate-200 px-3 py-2.5">
                                                <span className={`font-semibold ${student.membershipStatus === 'active' || student.paid ? 'text-emerald-700' : 'text-amber-700'}`}>
                                                   {student.membershipStatus === 'active' || student.paid ? 'Paid' : 'Unpaid'}
                                                </span>
                                             </td>
                                             <td className="border border-slate-200 px-3 py-2.5">{student.isBlocked ? 'Blocked' : 'Active'}</td>
                                             {isSuperAdmin && (
                                                <td className="border border-slate-200 px-3 py-2.5">
                                                   <div className="flex items-center gap-1.5">
                                                      <button type="button" onClick={() => handleViewStudentInfo(student)} className="whitespace-nowrap rounded-md border border-slate-300 px-2 py-1.5 font-semibold text-slate-700 hover:bg-slate-100">
                                                         View info
                                                      </button>
                                                      <button
                                                         type="button"
                                                         onClick={() => handlePromoteStudent(student)}
                                                         disabled={student.level === 'Candidate'}
                                                         className="whitespace-nowrap rounded-md border border-primary-200 px-2 py-1.5 font-semibold text-primary-700 hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-40"
                                                      >
                                                         {parseInt(student.level || '100') < 300 ? `To L${parseInt(student.level || '100') + 100}` : student.level === '300' ? 'To Candidate' : 'Max'}
                                                      </button>
                                                      {student.membershipStatus !== 'active' && !student.paid && (
                                                         <button type="button" onClick={() => handleActivateStudent(student)} className="whitespace-nowrap rounded-md border border-emerald-200 px-2 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-50">
                                                            Activate
                                                         </button>
                                                      )}
                                                      {student.level && student.level !== '100' && (
                                                         <button type="button" onClick={() => handleDemoteStudent(student)} className="whitespace-nowrap rounded-md border border-amber-200 px-2 py-1.5 font-semibold text-amber-700 hover:bg-amber-50">
                                                            Demote
                                                         </button>
                                                      )}
                                                      <button type="button" onClick={() => handleBlockToggle(student)} className={`whitespace-nowrap rounded-md border px-2 py-1.5 font-semibold ${student.isBlocked ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50' : 'border-red-200 text-red-600 hover:bg-red-50'}`}>
                                                         {student.isBlocked ? 'Unblock' : 'Block'}
                                                      </button>
                                                      <button type="button" onClick={() => handleDeleteUser(student)} className="whitespace-nowrap rounded-md border border-red-200 px-2 py-1.5 font-semibold text-red-600 hover:bg-red-50">
                                                         Remove
                                                      </button>
                                                   </div>
                                                </td>
                                             )}
                                          </tr>
                                       ))}
                                 </React.Fragment>
                              ))
                           )}
                        </tbody>
                     </table>
                  </div>
               </Card>
            </PageWrapper>
         </div>
      );
   }

   return (
      <div className={embedded ? '' : 'min-h-screen bg-slate-50'}>
         {!embedded && <Navbar />}
         <PageWrapper>
            <section className="animate-in fade-in slide-in-from-bottom-4">
                     <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <h1 className="text-xl font-black tracking-tight text-slate-900">Modules</h1>
                        {canWrite && (
                           <button
                              onClick={handleOpenCreate}
                              className="w-full rounded-lg bg-slate-900 px-5 py-3 text-xs font-black uppercase tracking-wide text-white shadow-sm transition hover:bg-primary-600 sm:w-auto"
                           >
                              New Exam
                           </button>
                        )}
                     </div>
                     <div className="overflow-x-auto rounded-md border border-slate-300 bg-white">
                        <table className="w-full min-w-[1200px] border-collapse text-left text-xs">
                           <thead>
                              <tr className="bg-slate-100 text-slate-700">
                                 {['#', 'Module', 'Subject', 'Questions', 'Duration', 'Shuffle', 'Status', 'Actions'].map(heading => (
                                    <th key={heading} scope="col" className="border border-slate-300 px-3 py-2.5 text-[10px] font-black uppercase tracking-wide">
                                       {heading}
                                    </th>
                                 ))}
                              </tr>
                           </thead>
                           <tbody>
                              {loading ? (
                                 <tr>
                                    <td colSpan={8} className="border border-slate-200 px-4 py-10 text-center font-medium text-slate-500">Accessing modules...</td>
                                 </tr>
                              ) : levelQuizzes.length === 0 ? (
                                 <tr>
                                    <td colSpan={8} className="border border-slate-200 px-4 py-10 text-center text-slate-500">No active modules for this level.</td>
                                 </tr>
                              ) : (
                                 levelQuizzes.map((quiz, index) => (
                                    <tr key={quiz.id} className="odd:bg-white even:bg-slate-50 hover:bg-sky-50">
                                       <td className="w-12 border border-slate-200 px-3 py-2.5 text-right tabular-nums text-slate-500">{index + 1}</td>
                                       <td className="max-w-[240px] border border-slate-200 px-3 py-2.5 font-semibold text-slate-900">{quiz.title}</td>
                                       <td className="max-w-[200px] border border-slate-200 px-3 py-2.5 text-slate-600">{quiz.subjectTitle || 'ANSWER ALL QUESTIONS'}</td>
                                       <td className="border border-slate-200 px-3 py-2.5 text-right tabular-nums">{quiz.totalQuestions}</td>
                                       <td className="whitespace-nowrap border border-slate-200 px-3 py-2.5 text-right tabular-nums">{quiz.timeLimit} min</td>
                                       <td className="border border-slate-200 px-3 py-2.5 text-slate-600">{quiz.shuffleQuestions || quiz.shuffleOptions ? 'Yes' : 'No'}</td>
                                       <td className="border border-slate-200 px-3 py-2.5">
                                          <span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${
                                             quiz.published ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                                          }`}>
                                             {quiz.published ? 'Published' : 'Draft'}
                                          </span>
                                       </td>
                                       <td className="border border-slate-200 px-3 py-2.5">
                                          <div className="flex items-center gap-1.5">
                                             <Link to={`/admin/questions/${quiz.id}`} className="whitespace-nowrap rounded-md border border-slate-300 px-2 py-1.5 font-semibold text-slate-700 hover:bg-slate-100">
                                                Questions
                                             </Link>
                                             <Link to={`/admin/reports?quizId=${quiz.id}`} className="whitespace-nowrap rounded-md border border-slate-300 px-2 py-1.5 font-semibold text-slate-700 hover:bg-slate-100">
                                                Analysis
                                             </Link>
                                             <Link to={`/admin/live-monitor/${quiz.id}`} className="whitespace-nowrap rounded-md border border-emerald-200 px-2 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-50">
                                                Monitor
                                             </Link>
                                             <button
                                                type="button"
                                                onClick={() => handleOpenEdit(quiz)}
                                                className="rounded-md border border-primary-200 px-2 py-1.5 font-semibold text-primary-700 hover:bg-primary-50"
                                             >
                                                Edit
                                             </button>
                                             <button
                                                type="button"
                                                onClick={() => togglePublish(quiz)}
                                                className={`whitespace-nowrap rounded-md border px-2 py-1.5 font-semibold ${
                                                   quiz.published ? 'border-amber-200 text-amber-700 hover:bg-amber-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                                }`}
                                             >
                                                {quiz.published ? 'Stop' : 'Publish'}
                                             </button>
                                             <button
                                                type="button"
                                                onClick={() => handleDeleteQuiz(quiz.id, quiz.title)}
                                                className="rounded-md border border-red-200 px-2 py-1.5 font-semibold text-red-600 hover:bg-red-50"
                                             >
                                                Delete
                                             </button>
                                          </div>
                                       </td>
                                    </tr>
                                 ))
                              )}
                           </tbody>
                        </table>
                     </div>
                     <div className="mt-4 flex justify-end">
                        <button
                           type="button"
                           onClick={openRegistry}
                           className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary-700 px-5 py-3 text-xs font-black uppercase tracking-wide text-white shadow-sm transition hover:bg-primary-800 sm:w-auto"
                        >
                           <span>Go to Student Registry</span>
                           <i className="fas fa-arrow-right" aria-hidden="true"></i>
                        </button>
                     </div>
            </section>

         {/* Quiz Creation / Edit — Full Page Slide-over */}
         {showModal && (
            <div className="fixed inset-0 bg-slate-50 z-[200] overflow-y-auto animate-in slide-in-from-right duration-500 flex flex-col">
               <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border-b border-slate-200 px-6 py-4 flex items-center justify-between">
                  <div>
                     <h2 className="text-xl sm:text-2xl font-black text-black tracking-tight">{editingQuiz ? 'Edit Exam' : 'New Exam'}</h2>
                     <p className="text-[10px] text-black font-bold uppercase tracking-widest mt-0.5">
                        {institutionName ? decodeURIComponent(institutionName) + ' \u2014 ' : ''}{level === 'Candidate' ? 'Candidate' : `Level ${level}`}
                     </p>
                  </div>
                  <button
                     onClick={() => setShowModal(false)}
                     className="px-6 py-2.5 rounded-xl bg-slate-100 text-black hover:bg-slate-200 hover:text-black transition font-black text-[10px] uppercase tracking-widest"
                  >
                     Cancel
                  </button>
               </div>

               <Container className="py-12 max-w-4xl">
                  <form onSubmit={handleSubmitQuiz} className="space-y-10">
                     <div className="bg-white p-6 sm:p-10 rounded-[2rem] shadow-2xl shadow-slate-200/50 border border-slate-100">
                        <div className="space-y-6">
                           <div>
                              <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-2">Exam Title</label>
                              <input type="text" value={title} onChange={e => setTitle(e.target.value)} className="w-full p-4 border rounded-2xl focus:ring-2 focus:ring-primary-500 outline-none transition bg-slate-50 border-slate-200 font-bold" placeholder="e.g. Mid-Semester Exam" required />
                           </div>
                           <div>
                              <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-2">Subject Title</label>
                              <input type="text" value={subjectTitle} onChange={e => setSubjectTitle(e.target.value)} className="w-full p-4 border rounded-2xl focus:ring-2 focus:ring-primary-500 outline-none transition bg-slate-50 border-slate-200 font-bold" placeholder="e.g. Medical Surgical Nursing" required />
                           </div>
                           <div>
                              <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-2">Curriculum Overview</label>
                              <textarea value={desc} onChange={e => setDesc(e.target.value)} className="w-full p-4 border rounded-2xl focus:ring-2 focus:ring-primary-500 outline-none transition bg-slate-50 border-slate-200 font-medium min-h-[100px]" placeholder="Brief description for student dashboard..." required />
                           </div>
                           <div>
                              <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-2">Default Answer Options</label>
                              <div className="flex gap-2 h-[54px]">
                                 {[
                                    { count: 2, label: 'A \u2014 B', desc: '2 Ops' },
                                    { count: 3, label: 'A \u2014 C', desc: '3 Ops' },
                                    { count: 4, label: 'A \u2014 D', desc: '4 Ops' },
                                 ].map(opt => (
                                    <button
                                       key={opt.count}
                                       type="button"
                                       onClick={() => setOptionsCount(opt.count)}
                                       className={`flex-1 rounded-2xl border-2 text-center transition-all ${
                                          optionsCount === opt.count
                                             ? 'bg-primary-600 border-primary-600 text-white shadow-lg shadow-primary-200'
                                             : 'bg-slate-50 border-slate-100 text-black hover:border-slate-300'
                                       }`}
                                    >
                                       <span className="block text-xs font-black">{opt.label}</span>
                                    </button>
                                 ))}
                              </div>
                           </div>
                        </div>

                        <div className="mt-8 space-y-8">
                           <section>
                              <h3 className="text-[10px] font-black text-black uppercase tracking-widest mb-4 flex items-center">
                                 Scheduling & Access
                              </h3>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-6 bg-slate-50 rounded-[2rem]">
                                 <div>
                                    <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-2">Duration (Minutes)</label>
                                    <input type="number" value={time} onChange={e => setTime(Number(e.target.value))} className="w-full p-4 border rounded-xl focus:ring-2 focus:ring-primary-500 outline-none transition bg-white border-slate-200 text-sm font-bold" required min="1" />
                                 </div>
                                 <div>
                                    <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-2">Lock Code (Optional)</label>
                                    <input type="text" value={lockCode} onChange={e => setLockCode(e.target.value)} className="w-full p-4 border rounded-xl focus:ring-2 focus:ring-primary-500 outline-none transition bg-white border-slate-200 text-sm font-bold" placeholder="e.g. SECRET123" />
                                 </div>
                                 <div>
                                    <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-2">Available From</label>
                                    <input type="datetime-local" value={availableFrom} onChange={e => setAvailableFrom(e.target.value)} className="w-full p-4 border rounded-xl focus:ring-2 focus:ring-primary-500 outline-none transition bg-white border-slate-200 text-sm font-bold" />
                                 </div>
                                 <div>
                                    <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-2">Available Until</label>
                                    <input type="datetime-local" value={availableUntil} onChange={e => setAvailableUntil(e.target.value)} className="w-full p-4 border rounded-xl focus:ring-2 focus:ring-primary-500 outline-none transition bg-white border-slate-200 text-sm font-bold" />
                                 </div>
                              </div>
                           </section>

                           <section>
                              <h3 className="text-[10px] font-black text-black uppercase tracking-widest mb-4 flex items-center">
                                 Target Audience
                              </h3>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-6 bg-slate-50 rounded-[2rem]">
                                 <div>
                                    <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-3">Target Programs</label>
                                    <div className="flex flex-wrap gap-2">
                                       {['RCN', 'RGN', 'RMN', 'RPHN'].map(prog => (
                                          <button
                                             key={prog}
                                             type="button"
                                             onClick={() => {
                                                if (allowedPrograms.includes(prog)) {
                                                   setAllowedPrograms(allowedPrograms.filter(p => p !== prog));
                                                } else {
                                                   setAllowedPrograms([...allowedPrograms, prog]);
                                                }
                                             }}
                                             className={`px-4 py-2.5 rounded-xl text-[10px] font-black transition-all border-2 ${allowedPrograms.includes(prog) ? 'bg-primary-600 text-white border-primary-600 shadow-lg shadow-primary-200' : 'bg-white text-black border-white hover:border-slate-200'}`}
                                          >
                                             {prog}
                                          </button>
                                       ))}
                                    </div>
                                 </div>
                                 <div>
                                    <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-3">Direct Assignments</label>
                                    <input type="text" value={allowedUsers} onChange={e => setAllowedUsers(e.target.value)} className="w-full p-4 border rounded-xl focus:ring-2 focus:ring-primary-500 outline-none transition bg-white border-slate-200 text-sm" placeholder="Emails separated by commas..." />
                                 </div>
                              </div>
                           </section>

                           <section>
                               <h3 className="text-[10px] font-black text-black uppercase tracking-widest mb-4 flex items-center">
                                  <i className="fas fa-shield-alt mr-2 text-black"></i> SECURITY ENFORCEMENT
                               </h3>
                               <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-6 bg-slate-50 rounded-[2rem]">
                                  {[
                                     { label: 'SCREENSHOT BLOCK', state: restrictScreenshot, toggle: () => setRestrictScreenshot(!restrictScreenshot), onIcon: 'fa-lock', offIcon: 'fa-unlock-alt' },
                                     { label: 'COPY/PASTE BLOCK', state: restrictCopyPaste, toggle: () => setRestrictCopyPaste(!restrictCopyPaste), onIcon: 'fa-lock', offIcon: 'fa-unlock-alt' },
                                     { label: 'TAB SWITCH ALERTS', state: restrictTabSwitch, toggle: () => setRestrictTabSwitch(!restrictTabSwitch), onIcon: 'fa-eye', offIcon: 'fa-eye-slash' },
                                     { label: 'AUTH FULLSCREEN', state: enforceFullscreen, toggle: () => setEnforceFullscreen(!enforceFullscreen), onIcon: 'fa-expand-arrows-alt', offIcon: 'fa-compress' },
                                     { label: 'DISABLE SELECTION', state: disableTextSelection, toggle: () => setDisableTextSelection(!disableTextSelection), onIcon: 'fa-mouse-pointer', offIcon: 'fa-i-cursor' },
                                     { label: 'DISABLE RIGHT-CLICK', state: disableRightClick, toggle: () => setDisableRightClick(!disableRightClick), onIcon: 'fa-ban', offIcon: 'fa-mouse' },
                                     { label: 'WATERMARK', state: watermarkEnabled, toggle: () => setWatermarkEnabled(!watermarkEnabled), onIcon: 'fa-stamp', offIcon: 'fa-ghost' },
                                     { label: 'MOVING WATERMARK', state: movingWatermark, toggle: () => setMovingWatermark(!movingWatermark), onIcon: 'fa-running', offIcon: 'fa-stop' },
                                     { label: 'BLUR ON TAB LEAVE', state: blurOnTabLeave, toggle: () => setBlurOnTabLeave(!blurOnTabLeave), onIcon: 'fa-mask', offIcon: 'fa-eye' },
                                     { label: 'SHUFFLE QUESTIONS', state: shuffleQuestions, toggle: () => setShuffleQuestions(!shuffleQuestions), onIcon: 'fa-random', offIcon: 'fa-list-ol' },
                                     { label: 'SHUFFLE OPTIONS', state: shuffleOptions, toggle: () => setShuffleOptions(!shuffleOptions), onIcon: 'fa-layer-group', offIcon: 'fa-align-left' },
                                  ].map(({ label, state, toggle, onIcon, offIcon }) => (
                                     <button
                                        key={label}
                                        type="button"
                                        onClick={toggle}
                                        className={`p-4 rounded-2xl border-2 flex items-center justify-between transition ${state ? 'bg-red-50 border-red-200 text-red-700' : 'bg-white border-white text-black hover:border-primary-100'}`}
                                     >
                                        <span className="text-[10px] font-black uppercase tracking-widest">{label}</span>
                                        <i className={`fas ${state ? onIcon : offIcon} text-sm`}></i>
                                     </button>
                                  ))}
                               </div>
                            </section>
 
                            <section>
                               <h3 className="text-[10px] font-black text-black uppercase tracking-widest mb-4 flex items-center">
                                  <i className="fas fa-cog mr-2 text-black"></i> CONFIGURATION
                               </h3>
                               <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 p-6 bg-slate-50 rounded-[2rem]">
                                  <div>
                                     <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-3">Questions Per Page</label>
                                     <div className="flex flex-wrap gap-2">
                                        {[0, 1, 2, 5, 10].map(num => (
                                           <button
                                              key={num}
                                              type="button"
                                              onClick={() => setQuestionsPerPage(num)}
                                              className={`flex-1 min-w-[40px] py-3 rounded-xl border-2 font-black text-[10px] transition ${questionsPerPage === num ? 'bg-primary-600 border-primary-600 text-white shadow-lg shadow-primary-200' : 'bg-white border-white text-black hover:border-slate-200'}`}
                                           >
                                              {num === 0 ? 'ALL' : num}
                                           </button>
                                        ))}
                                     </div>
                                  </div>
                                  <div>
                                     <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-3">Required Answers %</label>
                                     <div className="relative">
                                        <input
                                           type="number"
                                           value={minSubmissionPercentage}
                                           onChange={e => setMinSubmissionPercentage(Number(e.target.value))}
                                           className="w-full p-4 border rounded-xl focus:ring-2 focus:ring-primary-500 outline-none transition bg-white border-slate-200 text-sm font-bold"
                                           min="0"
                                           max="100"
                                           placeholder="e.g. 100"
                                        />
                                        <div className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-black text-black">%</div>
                                     </div>
                                  </div>
                               </div>
                            </section>
                        </div>

                        <button type="submit" className="w-full bg-slate-900 text-white py-5 rounded-2xl font-black text-lg hover:bg-primary-600 shadow-xl transition-all mt-10">
                           {editingQuiz ? 'Update Exam' : 'Deploy Exam'}
                        </button>
                     </div>
                  </form>
               </Container>
            </div>
         )}

         <Modal
            isOpen={!!confirmModal}
            onClose={() => setConfirmModal(null)}
            title={confirmModal?.title || 'Confirm Action'}
            variant={confirmModal?.variant || 'info'}
            footer={
               <>
                  <button 
                     onClick={() => setConfirmModal(null)}
                     className="flex-1 py-4 bg-slate-100 text-black rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-200 transition-all"
                  >
                     Cancel
                  </button>
                  <button 
                     onClick={confirmModal?.onConfirm}
                     className={`flex-1 py-4 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-xl ${confirmModal?.variant === 'danger' ? 'bg-red-600 hover:bg-red-700 shadow-red-200' : 'bg-primary-600 hover:bg-primary-700 shadow-primary-200'}`}
                  >
                     {confirmModal?.confirmText || 'Confirm'}
                  </button>
               </>
            }
         >
            {confirmModal?.message}
         </Modal>


         </PageWrapper>
      </div>
   );
};

export default LevelManagement;
