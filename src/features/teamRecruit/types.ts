export type TeamRecruitStatus = 'OPEN' | 'CLOSED';
export interface TeamRecruitSummary { teamRecruitId: number; lectureId: number; authorId: number; authorName: string; title: string; requiredMembers: number; currentMembers: number; status: TeamRecruitStatus; createdAt: string; updatedAt: string; closedAt?: string | null; }
export interface TeamRecruit extends TeamRecruitSummary { content: string; }
export interface TeamRecruitRequest { title: string; content: string; requiredMembers: number; currentMembers: number; }
