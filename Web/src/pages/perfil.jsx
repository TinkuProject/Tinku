import PanelLayout from '@/components/layout/PanelLayout';
import InfoUser from '@/components/user/InfoUser';
import ReminderPreferences from '@/components/user/ReminderPreferences';
import {useUser} from '@/context/UserContext';
export default function ProfilePage() { const {user}=useUser(); return <PanelLayout route="/perfil"><InfoUser /><div className="max-w-3xl mx-auto"><ReminderPreferences key={user?.id} /></div></PanelLayout>; }
ProfilePage.auth = true;
