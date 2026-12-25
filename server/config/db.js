import mongoose from "mongoose";

// Serverless functions can handle a request before the first connect finishes.
// Keep one shared promise so every request waits for the same connection.
let connectionPromise = null;

const connectDB = async () => {
    if (mongoose.connection.readyState === 1) return mongoose.connection;
    if (connectionPromise) return connectionPromise;

    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI is not set");
    }

    connectionPromise = mongoose
        .connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 })
        .catch((error) => {
            connectionPromise = null;
            throw error;
        });

    return connectionPromise;
};

export default connectDB;
