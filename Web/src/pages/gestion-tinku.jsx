import PanelLayout from '@/components/layout/PanelLayout';
import TinkuManager from '@/components/Tinku/TinkuManeger';
export default function TinkuManagementPage() { return <PanelLayout route="/gestion-tinku"><TinkuManager /></PanelLayout>; }
TinkuManagementPage.auth = true;
