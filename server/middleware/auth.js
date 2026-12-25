import jwt from "jsonwebtoken";

export function getToken(req) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
        return authHeader.slice(7).trim();
    }
    if (req.cookies && req.cookies.token) {
        return req.cookies.token;
    }
    return null;
}

const auth = async (req, res, next) => {
    try {
        const token = getToken(req);
        if (!token) {
            return res.status(401).json({ success: false, message: "Not authorized, no token" });
        }
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.userId = decoded.id;
        next();
    } catch (error) {
        console.error("Auth Middleware error:", error.message);
        return res.status(401).json({ success: false, message: "Not authorized, token failed!" });
    }
};

export default auth;
