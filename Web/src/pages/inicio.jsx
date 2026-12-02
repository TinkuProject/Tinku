'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/router';
import PanelLayout from '@/components/layout/PanelLayout';
import UserPanel from '@/components/UserBasic/UserPanel';
import Spinner from '@/components/Spinner';
import { useUser } from '@/context/UserContext';
import { getDefaultRoute } from '@/config/panelNavigation';

export default function InicioPage() {
  const { user, loading } = useUser();
  const router = useRouter();
  const role = user?.role || user?.profile?.role || null;

  useEffect(() => {
    if (!loading && role && role !== 'user') router.replace(getDefaultRoute(role));
  }, [loading, role, router]);

  if (loading || (role && role !== 'user')) {
    return <div className="flex min-h-screen items-center justify-center"><Spinner text="Abriendo tu panel..." /></div>;
  }

  return <PanelLayout route="/inicio"><UserPanel /></PanelLayout>;
}

InicioPage.auth = true;
