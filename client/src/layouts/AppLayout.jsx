import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import TopNavbar from '../components/TopNavbar';

const AppLayout = ({ children }) => {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);

  useEffect(() => {
    if (!mobileSidebarOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSidebarOpen]);

  return (
    <div className={`app-shell-root ${desktopCollapsed ? 'so-sidebar-collapsed' : ''}`}>
      <Sidebar
        isOpen={mobileSidebarOpen}
        collapsed={desktopCollapsed}
        onToggleCollapse={() => setDesktopCollapsed((c) => !c)}
        onClose={() => setMobileSidebarOpen(false)}
      />

      <div className="app-main-wrapper">
        <TopNavbar onToggleSidebar={() => setMobileSidebarOpen((prev) => !prev)} />
        <main className="app-page-content">
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
