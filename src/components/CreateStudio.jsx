import { useState } from 'react';
import CreateRoom from './CreateRoom.jsx';
import LoopsRoom from './LoopsRoom.jsx';

// The Create room: Loops (tap squares, GarageBand style) by default, and the step editor for exact notes.
// Both are kept, so nothing the earlier version could do is lost.
export default function CreateStudio({ onBack }) {
  const [view, setView] = useState('loops');
  const [editing, setEditing] = useState(null); // { beat, bpm, keyIndex } sent from the loops to the step editor

  if (view === 'editor') {
    return (
      <>
        <div className="lobby create tabs"><button className="ghost" onClick={() => setView('loops')}>← Back to the loops</button></div>
        <CreateRoom onBack={onBack} initial={editing} />
      </>
    );
  }
  return (
    <div className="lobby create">
      <header className="bar">
        <div><p className="eyebrow">Marianas Grown Productions</p><h1>Create Music</h1></div>
        <button className="ghost" onClick={onBack}>← Back to the lobby</button>
      </header>
      <LoopsRoom onBack={onBack} onOpenEditor={(beat, bpm, keyIndex) => { setEditing({ beat, bpm, keyIndex }); setView('editor'); }} />
    </div>
  );
}
