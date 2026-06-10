import { Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';

export function PrivateRoute({ children }: { children: ReactNode }) {
  return localStorage.getItem('nafToken') ? <>{children}</> : <Navigate to="/login" replace />;
}

export function StaffRoute({ children }: { children: ReactNode }) {
  return localStorage.getItem('nafStaffToken') ? <>{children}</> : <Navigate to="/admin" replace />;
}
