import { Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { SessionPage } from './pages/SessionPage';

function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/sessions/:id" element={<SessionPage />} />
      </Routes>
    </Layout>
  );
}

export default App;
