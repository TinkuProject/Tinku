import PanelLayout from '@/components/layout/PanelLayout';
import ReviewPanel from '@/components/Review/ReviewPanel';
export default function ReviewsPage() { return <PanelLayout route="/revisiones"><ReviewPanel /></PanelLayout>; }
ReviewsPage.auth = true;
