import PanelLayout from '@/components/layout/PanelLayout';
import BusinessManager from '@/components/Business/BusinessManager';
export default function BusinessesPage() { return <PanelLayout route="/negocios"><BusinessManager /></PanelLayout>; }
BusinessesPage.auth = true;
