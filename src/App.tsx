import { Routes, Route } from 'react-router-dom';

function App() {
  return (
    <Routes>
      <Route path="/" element={<div>Dashboard — coming soon</div>} />
      <Route path="/sessions/:id" element={<div>Session detail — coming soon</div>} />
    </Routes>
  );
}

export default App;
