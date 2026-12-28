import { Link } from "@tanstack/react-router";

export function NotFoundPage() {
  return (
    <div className="card not-found">
      <span className="eyebrow">Error 404</span>
      <h1>Page not found</h1>
      <p className="muted">The page you are looking for does not exist.</p>
      <Link to="/" className="btn btn-primary">
        Back to dashboard
      </Link>
    </div>
  );
}
