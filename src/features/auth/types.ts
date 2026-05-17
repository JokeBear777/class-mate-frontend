export type UserRole = 'ADMIN' | 'PROFESSOR' | 'STUDENT';
export interface User { userId: number; email: string; name: string; role: UserRole; }
export interface AuthResponse extends User { accessToken: string; tokenType: string; }
export interface LoginRequest { email: string; password: string; }
export interface SignupRequest extends LoginRequest { name: string; role: UserRole; }
