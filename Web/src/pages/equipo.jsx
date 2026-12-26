import PanelLayout from '@/components/layout/PanelLayout';
import RegistrarTeam from '@/components/Registrars/RegistrarTeam';
export default function TeamPage(){return <PanelLayout route="/equipo"><RegistrarTeam/></PanelLayout>;}
TeamPage.auth=true;
