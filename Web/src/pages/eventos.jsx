import PanelLayout from '@/components/layout/PanelLayout';
import EventManager from '@/components/Events/EventManager';
export default function EventsPage() { return <PanelLayout route="/eventos"><EventManager /></PanelLayout>; }
EventsPage.auth = true;
