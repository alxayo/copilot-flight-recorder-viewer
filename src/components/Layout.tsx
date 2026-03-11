import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Activity } from 'lucide-react';

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-6 py-4">
          <Link to="/" className="flex items-center gap-2 text-lg font-semibold text-foreground hover:text-primary transition-colors">
            <Activity className="h-5 w-5 text-primary" />
            Copilot Audit Viewer
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-6">
        {children}
      </main>
    </div>
  );
}
