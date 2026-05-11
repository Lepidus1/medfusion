import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import { getMe } from './api';

function App() {
  const [authed, setAuthed] = useState<boolean | null>(null); // null = loading

  useEffect(() => {
    const token = localStorage.getItem('mf_token');
    if (!token) {
      setAuthed(false);
      return;
    }
    getMe()
      .then(() => setAuthed(true))
      .catch(() => {
        localStorage.removeItem('mf_token');
        setAuthed(false);
      });
  }, []);

  if (authed === null) {
    return (
      <div className="flex items-center justify-center h-screen bg-brand-50">
        <div className="text-brand-600 text-lg animate-pulse">Loading MedFusion…</div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            authed ? (
              <Navigate to="/" replace />
            ) : (
              <Login onLogin={() => setAuthed(true)} />
            )
          }
        />
        <Route
          path="/*"
          element={
            authed ? (
              <Dashboard onLogout={() => setAuthed(false)} />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
