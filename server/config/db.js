import mongoose from "mongoose";

// Serverless functions can handle a request before the first connect finishes.
// Keep one shared promise so every request waits for the same connection.
let connectionPromise = null;

const connectDB = async () => {
    if (mongoose.connection.readyState === 1) return mongoose.connection;

    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI is not set");
    }

    if (connectionPromise) {
        // Wait for the connect that is already in progress.
        try {
            await connectionPromise;
        } catch {
            // The failing promise clears itself below. Try one new connect.
        }
        if (mongoose.connection.readyState === 1) return mongoose.connection;
        // The cached promise is stale (for example the DB dropped during an idle period).
        // Drop it and start a new connect.
        connectionPromise = null;
    }

    connectionPromise = mongoose
        .connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 })
        .catch((error) => {
            connectionPromise = null;
            throw error;
        });

    return connectionPromise;
};

// When the connection drops, forget the cached promise so the next request reconnects.
mongoose.connection.on("disconnected", () => {
    connectionPromise = null;
});

export default connectDB;
