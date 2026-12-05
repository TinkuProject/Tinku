'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/router';
import Sidebar from '@/components/Sidebar';
import Spinner from '@/components/Spinner';
import { useUser } from '@/context/UserContext';
import { getAllowedRoles, getDefaultRoute } from '@/config/panelNavigation';
import { guideScreen } from '@/config/guides';
import { GuideHelpButton } from '@/components/guides/GuidesProvider';

export default function PanelLayout({ route, children }) {
  const { user, loading } = useUser();
  const router = useRouter();
  const role = user?.role || user?.profile?.role || null;
  const allowedRoles = getAllowedRoles(route);
  const allowed = Boolean(role && allowedRoles.includes(role));

  useEffect(() => {
    if (!loading && user && !allowed) {
      router.replace(getDefaultRoute(role));
    }
  }, [allowed, loading, role, router, user]);

  if (loading || !user || !allowed) {
    return <div className="flex min-h-screen items-center justify-center"><Spinner text="Cargando tu panel..." /></div>;
  }

  return (
    <div className="min-h-screen">
      <Sidebar />
      <main data-guide-screen={guideScreen(route)} className="min-h-screen min-w-0 w-full bg-[#F1F5F9] p-4 sm:p-6 transition-all duration-300 md:ml-72 md:w-[calc(100%-18rem)]">
        <div data-guide="header" className="mb-3 flex justify-end"><GuideHelpButton screen={guideScreen(route)} /></div>
        <section data-guide="content">{children}</section>
      </main>
    </div>
  );
}
