export function notFound(req, res) {
    res.status(404).json({ success: false, message: "Not found" });
}

// Last error handler. Keeps stack traces out of API responses.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
    console.error("Unhandled error:", err.message);
    if (res.headersSent) return;
    if (err.type === "entity.too.large") {
        return res.status(413).json({ success: false, message: "Request body is too large" });
    }
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ success: false, message: "Invalid JSON body" });
    }
    res.status(500).json({ success: false, message: "Server error" });
}
