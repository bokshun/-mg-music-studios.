import { useEffect, useState } from 'react';
import { supabase, hasSupabaseConfig, forceMock } from './lib/supabase.js';
import { mockProjects } from './lib/mock.js';
import SignIn from './components/SignIn.jsx';
import Lobby from './components/Lobby.jsx';
import VocalRoom from './components/VocalRoom.jsx';
import MixingRoom from './components/MixingRoom.jsx';
import CreateRoom from './components/CreateRoom.jsx';
import CreateStudio from './components/CreateStudio.jsx';
import CollabsRoom from './components/CollabsRoom.jsx';
import TuneFile from './components/TuneFile.jsx';
import VoiceChanger from './components/VoiceChanger.jsx';
import MasterRoom from './components/MasterRoom.jsx';
import CoachRoom from './components/CoachRoom.jsx';

function Studio() {
  const mock = forceMock;
  const [session, setSession] = useState(null);
  const [authError, setAuthError] = useState("");
  const [room, setRoom] = useState('lobby');
  const [collabBeat, setCollabBeat] = useState(null); // the beat chosen for the song in the Collabs Room
  const [mixIncoming, setMixIncoming] = useState(null); // tracks sent to the Mixing Room
  const [coachIncoming, setCoachIncoming] = useState(null); // a split song sent to the Sing Coach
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
  if (room === 'mixing' && (mock || session)) return <MixingRoom onBack={() => { setMixIncoming(null); setRoom('lobby'); }} incoming={mixIncoming} onOpenCoach={(stems) => { setCoachIncoming(stems); setRoom('coach'); }} />;
  if (room === 'voices' && (mock || session)) return <VoiceChanger onBack={() => setRoom('lobby')} onSendToMix={(tracks) => { setMixIncoming(tracks); setRoom('mixing'); }} />;
  if (room === 'tunefile' && (mock || session)) return <TuneFile onBack={() => setRoom('lobby')} onSendToMix={(tracks) => { setMixIncoming(tracks); setRoom('mixing'); }} />;
  if (room === 'create' && (mock || session)) return <CreateStudio onBack={() => setRoom('lobby')} />;
  if (room === 'master' && (mock || session)) return <MasterRoom onBack={() => setRoom('lobby')} onSendToMix={(tracks) => { setMixIncoming(tracks); setRoom('mixing'); }} />;
  if (room === 'coach' && (mock || session)) return <CoachRoom onBack={() => { setCoachIncoming(null); setRoom('lobby'); }} incoming={coachIncoming} onSendToMix={(tracks) => { setMixIncoming(tracks); setRoom('mixing'); }} />;
  if (room === 'collab-beat' && (mock || session)) return <CreateRoom onBack={() => setRoom('collabs')} initial={collabBeat} onUseBeat={(b) => { setCollabBeat(b); setRoom('collabs'); }} />;
  if (room === 'collabs' && (mock || session)) return (
    <CollabsRoom
      onBack={() => setRoom('lobby')}
      beat={collabBeat}
      onPickStyle={(b) => setCollabBeat(b)}
      onMakeBeat={() => setRoom('collab-beat')}
      onSendToMix={(tracks) => { setMixIncoming(tracks); setRoom('mixing'); }}
      onOpenVocal={() => setRoom('vocal')}
    />
  );
  if (mock) return <Lobby mock projects={mockProjects} onSignOut={null} email="demo" onOpenVocal={() => setRoom('vocal')} onOpenMixing={() => setRoom('mixing')} onOpenCreate={() => setRoom('create')} onOpenCollabs={() => setRoom('collabs')} onOpenTune={() => setRoom('tunefile')} onOpenVoices={() => setRoom('voices')} onOpenMaster={() => setRoom('master')} onOpenCoach={() => setRoom('coach')} />;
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
      onOpenCollabs={() => setRoom('collabs')}
      onOpenTune={() => setRoom('tunefile')}
      onOpenVoices={() => setRoom('voices')}
      onOpenMaster={() => setRoom('master')}
      onOpenCoach={() => setRoom('coach')}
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
