import Loader from './Loader';

// Preserve existing callers while keeping the animation in one component.
export default function Spinner({ text = 'Cargando...' }) {
  return <Loader overlay={false} text={text} />;
}
