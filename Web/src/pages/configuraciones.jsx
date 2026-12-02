import PanelLayout from '@/components/layout/PanelLayout';
import SystemConfigManager from '@/components/SystemConfig/SystemConfigManager';
export default function SettingsPage() { return <PanelLayout route="/configuraciones"><SystemConfigManager /></PanelLayout>; }
SettingsPage.auth = true;
