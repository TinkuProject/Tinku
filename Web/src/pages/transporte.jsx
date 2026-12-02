import PanelLayout from '@/components/layout/PanelLayout';
import TransportationLines from '@/components/Transport/TransportationLines';
export default function TransportPage() { return <PanelLayout route="/transporte"><TransportationLines /></PanelLayout>; }
TransportPage.auth = true;
