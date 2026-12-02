import PanelLayout from '@/components/layout/PanelLayout';
import Dashboard from '@/components/Dashboard';
export default function DashboardPage() { return <PanelLayout route="/dashboard"><Dashboard /></PanelLayout>; }
DashboardPage.auth = true;
