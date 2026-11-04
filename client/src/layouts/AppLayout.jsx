import { useState } from 'react';
import Sidebar from '../components/Sidebar';
import TopNavbar from '../components/TopNavbar';

const AppLayout = ({ children }) => {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  return (
    <div className="app-shell-root">
      {/* Fixed Left Navigation Sidebar */}
      <Sidebar
        isOpen={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
      />

      {/* Main Content Column */}
      <div className="app-main-wrapper">
        <TopNavbar onToggleSidebar={() => setMobileSidebarOpen((prev) => !prev)} />
        <main className="app-page-content">
          {children}
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
