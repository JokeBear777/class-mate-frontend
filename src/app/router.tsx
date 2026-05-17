import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import { PageLayout } from '../shared/components/PageLayout';
import { useAuthStore } from '../shared/auth/useAuthStore';
import { LoginPage } from '../features/auth/LoginPage';
import { SignupPage } from '../features/auth/SignupPage';
import { LectureListPage } from '../features/lecture/LectureListPage';
import { LectureCreatePage } from '../features/lecture/LectureCreatePage';
import { LectureSearchPage } from '../features/lecture/LectureSearchPage';
import { JoinLecturePage } from '../features/lecture/JoinLecturePage';
import { LectureDetailPage } from '../features/lecture/LectureDetailPage';
import { StudentLiveSessionPage } from '../features/live/StudentLiveSessionPage';
import { ProfessorDashboardPage } from '../features/live/ProfessorDashboardPage';
import { PostListPage } from '../features/board/PostListPage';
import { PostDetailPage } from '../features/board/PostDetailPage';
import { PostFormPage } from '../features/board/PostFormPage';
import { TeamRecruitListPage } from '../features/teamRecruit/TeamRecruitListPage';
import { TeamRecruitDetailPage } from '../features/teamRecruit/TeamRecruitDetailPage';
import { TeamRecruitFormPage } from '../features/teamRecruit/TeamRecruitFormPage';

function RequireAuth() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <PageLayout><Outlet /></PageLayout>;
}

function RootRedirect() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  return <Navigate to={isAuthenticated ? '/app/lectures' : '/login'} replace />;
}

export const router = createBrowserRouter([
  { path: '/', element: <RootRedirect /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <SignupPage /> },
  { element: <RequireAuth />, children: [
    { path: '/app/lectures', element: <LectureListPage /> },
    { path: '/app/lectures/create', element: <LectureCreatePage /> },
    { path: '/app/lectures/search', element: <LectureSearchPage /> },
    { path: '/app/lectures/join', element: <JoinLecturePage /> },
    { path: '/app/lectures/:lectureId', element: <LectureDetailPage /> },
    { path: '/professor/lectures/:lectureId/sessions/:sessionId/dashboard', element: <ProfessorDashboardPage /> },
    { path: '/student/lectures/:lectureId/sessions/:sessionId/live', element: <StudentLiveSessionPage /> },
    { path: '/lectures/:lectureId/posts', element: <PostListPage /> },
    { path: '/lectures/:lectureId/posts/new', element: <PostFormPage /> },
    { path: '/posts/:postId', element: <PostDetailPage /> },
    { path: '/posts/:postId/edit', element: <PostFormPage /> },
    { path: '/lectures/:lectureId/team-recruits', element: <TeamRecruitListPage /> },
    { path: '/lectures/:lectureId/team-recruits/new', element: <TeamRecruitFormPage /> },
    { path: '/team-recruits/:teamRecruitId', element: <TeamRecruitDetailPage /> },
    { path: '/team-recruits/:teamRecruitId/edit', element: <TeamRecruitFormPage /> },
  ]},
  { path: '*', element: <Navigate to="/" replace /> },
]);
