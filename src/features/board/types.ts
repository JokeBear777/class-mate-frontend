export type PostType = 'GENERAL' | 'QUESTION' | 'NOTICE' | 'MATERIAL';
export interface PostSummary { postId: number; lectureId: number; authorId: number; authorName: string; postType: PostType; title: string; createdAt: string; updatedAt: string; }
export interface Post extends PostSummary { content: string; }
export interface PostRequest { postType: PostType; title: string; content: string; }
