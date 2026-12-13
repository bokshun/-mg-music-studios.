import { useEffect, useState } from 'react';
import { supabase, hasSupabaseConfig, forceMock } from './lib/supabase.js';
import { mockProjects } from './lib/mock.js';
import SignIn from './components/SignIn.jsx';
import Lobby from './components/Lobby.jsx';
import VocalRoom from './components/VocalRoom.jsx';
import MixingRoom from './components/MixingRoom.jsx';
import CreateRoom from './components/CreateRoom.jsx';

function Studio() {
  const mock = forceMock;
  const [session, setSession] = useState(null);
  const [authError, setAuthError] = useState("");
  const [room, setRoom] = useState('lobby');
  const [ready, setReady] = useState(mock || !hasSupabaseConfig);

  useEffect(() => {
    if (mock) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    }).catch((error) => {
      setAuthError(error.message || "Unable to restore your session.");
    }).finally(() => setReady(true));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [mock]);

  if (!ready) return <div className="center muted">Opening the studio…</div>;
  if (room === 'vocal' && (mock || session)) return <VocalRoom onBack={() => setRoom('lobby')} />;
  if (room === 'mixing' && (mock || session)) return <MixingRoom onBack={() => setRoom('lobby')} />;
  if (room === 'create' && (mock || session)) return <CreateRoom onBack={() => setRoom('lobby')} />;
  if (mock) return <Lobby mock projects={mockProjects} onSignOut={null} email="demo" onOpenVocal={() => setRoom('vocal')} onOpenMixing={() => setRoom('mixing')} onOpenCreate={() => setRoom('create')} />;
  if (!hasSupabaseConfig) return <div className="center"><div className="card signin"><h1>Studio configuration needed</h1><p className="error" role="alert">Supabase URL or public publishable key is missing. Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to access your real projects.</p><p className="muted">Demo mode is available only with ?mock=1.</p></div></div>;
  if (authError) return <div className="center"><p className="error" role="alert">{authError}</p></div>;
  if (!session) return <SignIn />;
  return (
    <Lobby
      email={session.user.email}
      onSignOut={() => supabase.auth.signOut()}
      onOpenVocal={() => setRoom('vocal')}
      onOpenMixing={() => setRoom('mixing')}
      onOpenCreate={() => setRoom('create')}
    />
  );
}

// A friendly line for anyone visiting the site. It sits below every screen and does not cover any controls.
function ImprovingNotice() {
  return (
    <p className="improving muted" role="note">
      Thanks for checking out MG Music Studios. We are continuously improving it, so new features arrive often. Check back soon.
    </p>
  );
}

export default function App() {
  return (
    <>
      <Studio />
      <ImprovingNotice />
    </>
  );
}
