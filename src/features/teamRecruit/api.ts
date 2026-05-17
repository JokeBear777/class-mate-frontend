import { api, unwrap } from '../../shared/api/axiosInstance';
import type { TeamRecruit, TeamRecruitRequest, TeamRecruitStatus, TeamRecruitSummary } from './types';
export const teamRecruitApi = {
  list: (lectureId: string | number, status?: TeamRecruitStatus | '') => unwrap<TeamRecruitSummary[]>(api.get(`/api/v1/lectures/${lectureId}/team-recruits`, { params: status ? { status } : {} })),
  detail: (teamRecruitId: string | number) => unwrap<TeamRecruit>(api.get(`/api/v1/team-recruits/${teamRecruitId}`)),
  create: (lectureId: string | number, request: TeamRecruitRequest) => unwrap<TeamRecruit>(api.post(`/api/v1/lectures/${lectureId}/team-recruits`, request)),
  update: (teamRecruitId: string | number, request: TeamRecruitRequest) => unwrap<TeamRecruit>(api.patch(`/api/v1/team-recruits/${teamRecruitId}`, request)),
  close: (teamRecruitId: string | number) => unwrap<TeamRecruit>(api.patch(`/api/v1/team-recruits/${teamRecruitId}/close`)),
  remove: (teamRecruitId: string | number) => unwrap<void>(api.delete(`/api/v1/team-recruits/${teamRecruitId}`)),
};
