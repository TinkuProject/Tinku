import PanelLayout from '@/components/layout/PanelLayout';
import InfoUser from '@/components/user/InfoUser';
export default function ProfilePage() { return <PanelLayout route="/perfil"><InfoUser /></PanelLayout>; }
ProfilePage.auth = true;
