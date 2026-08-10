import { Link } from 'react-router-dom';
import PageHeader from '../components/layout/PageHeader.jsx';

export default function NotFoundPage() {
  return (
    <div className="product-page content-narrow">
      <PageHeader
        eyebrow="404 / Out of bounds"
        title="That page isn't on the roster."
        description="The page you requested does not exist in PlayNear."
        action={<Link className="button button--primary" to="/">Return home</Link>}
      />
    </div>
  );
}
