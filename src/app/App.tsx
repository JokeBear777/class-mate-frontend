import { RouterProvider } from 'react-router-dom';
import { router } from './router';
import { useAuthStore } from '../shared/auth/useAuthStore';

useAuthStore.getState().loadFromStorage();

export function App() {
  return <RouterProvider router={router} />;
}
