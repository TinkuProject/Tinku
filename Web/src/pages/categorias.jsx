import PanelLayout from '@/components/layout/PanelLayout';
import Category from '@/components/Category/Category';
export default function CategoriesPage() { return <PanelLayout route="/categorias"><Category /></PanelLayout>; }
CategoriesPage.auth = true;
