import { api, unwrap } from '../../shared/api/axiosInstance';
import type { AuthResponse, LoginRequest, SignupRequest, User } from './types';

export const authApi = {
  login: (request: LoginRequest) => unwrap<AuthResponse>(api.post('/api/v1/auth/login', request)),
  signup: (request: SignupRequest) => unwrap<AuthResponse>(api.post('/api/v1/auth/signup', request)),
  me: () => unwrap<User>(api.get('/api/v1/auth/me')),
};
