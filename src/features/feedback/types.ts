export type FeedbackType = 'CONFUSED' | 'FAST_PACE' | 'NEED_EXAMPLE';
export interface FeedbackSummary { sessionId: number; totalCount: number; fastPaceCount: number; confusedCount: number; needExampleCount: number; }
