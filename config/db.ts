import { getErrorMessage } from '../types/helpers';
import mongoose from 'mongoose';
import { ensureSinglePropertyGeoIndex } from '../utils/propertyGeoIndex';

const connectDB = async (): Promise<typeof mongoose> => {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI is not defined in environment variables');
  }

  try {
    const conn = await mongoose.connect(uri);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    await ensureSinglePropertyGeoIndex();
    return conn;
  } catch (error: unknown) {
    const message = error instanceof Error ? getErrorMessage(error) : String(error);
    console.error(`MongoDB connection error: ${message}`);
    process.exit(1);
  }
};

export default connectDB;
