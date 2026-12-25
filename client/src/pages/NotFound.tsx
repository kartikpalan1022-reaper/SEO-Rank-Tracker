import { Link } from "react-router-dom";
import { Compass } from "lucide-react";

export default function NotFound() {
    return (
        <div className="min-h-screen bg-background flex items-center justify-center px-4">
            <div className="text-center bg-card border border-border rounded-2xl p-10 max-w-md">
                <Compass size={48} className="mx-auto text-primary mb-4" />
                <p className="text-5xl font-bold gradient-text mb-2">404</p>
                <h1 className="text-xl font-semibold text-foreground mb-2">Page not found</h1>
                <p className="text-sm text-muted-foreground mb-6">
                    The page you are looking for does not exist or was moved.
                </p>
                <Link
                    to="/"
                    className="bg-primary px-5 py-2.5 rounded-xl text-sm font-semibold text-primary-foreground inline-block"
                    style={{ color: "var(--background)" }}
                >
                    Go to home
                </Link>
            </div>
        </div>
    );
}
