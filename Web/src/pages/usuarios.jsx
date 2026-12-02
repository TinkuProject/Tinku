import PanelLayout from '@/components/layout/PanelLayout';
import Users from '@/components/Admin/User';
export default function UsersPage() { return <PanelLayout route="/usuarios"><Users /></PanelLayout>; }
UsersPage.auth = true;
