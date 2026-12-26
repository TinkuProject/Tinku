import PanelLayout from '@/components/layout/PanelLayout';
import BusinessRegistrations from '@/components/Registrars/BusinessRegistrations';
export default function RegistrationsPage(){return <PanelLayout route="/registros"><BusinessRegistrations/></PanelLayout>;}
RegistrationsPage.auth=true;
