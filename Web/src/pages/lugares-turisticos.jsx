import PanelLayout from '@/components/layout/PanelLayout';
import TouristPlaceManager from '@/components/TouristPlace/TouristPlaceManager';
export default function TouristPlacesPage() { return <PanelLayout route="/lugares-turisticos"><TouristPlaceManager /></PanelLayout>; }
TouristPlacesPage.auth = true;
