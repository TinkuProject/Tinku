import PanelLayout from '@/components/layout/PanelLayout';
import UpdateReview from '@/components/UpdateReview/UpdateReview';
export default function UpdatesPage() { return <PanelLayout route="/actualizaciones"><UpdateReview /></PanelLayout>; }
UpdatesPage.auth = true;
