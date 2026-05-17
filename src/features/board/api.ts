import { api, unwrap } from '../../shared/api/axiosInstance';
import type { Post, PostRequest, PostSummary, PostType } from './types';
export const boardApi = {
  list: (lectureId: string | number, postType?: PostType | '') => unwrap<PostSummary[]>(api.get(`/api/v1/lectures/${lectureId}/posts`, { params: postType ? { postType } : {} })),
  detail: (postId: string | number) => unwrap<Post>(api.get(`/api/v1/posts/${postId}`)),
  create: (lectureId: string | number, request: PostRequest) => unwrap<Post>(api.post(`/api/v1/lectures/${lectureId}/posts`, request)),
  update: (postId: string | number, request: PostRequest) => unwrap<Post>(api.patch(`/api/v1/posts/${postId}`, request)),
  remove: (postId: string | number) => unwrap<void>(api.delete(`/api/v1/posts/${postId}`)),
};
